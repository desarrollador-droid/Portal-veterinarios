import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { estadoAvisos, sincronizarAvisos, activarAvisos, escucharAvisos } from '../../utils/avisosPush.js';
import { showAestheticConfirm } from '../../../dashboard/components/ModalEstetico.jsx';
import { useMensajero } from '../../hooks/useMensajero.js';
import { hoyLocal } from '../../utils/colaEnvios.js';
import TarjetaRecogida from './TarjetaRecogida.jsx';
import AsistenteRecoleccion from './AsistenteRecoleccion.jsx';
import FormEntrega from './FormEntrega.jsx';
import FormConsignacion from './FormConsignacion.jsx';
import { BotonGrande, Tubos, Aviso, money } from './ui.jsx';

const MiRuta = lazy(() => import('./MiRuta.jsx'));

const PESTANAS = [
  { id: 'recoger', label: 'Por recoger', icon: '📦' },
  { id: 'entregar', label: 'Por entregar', icon: '🧪' },
  { id: 'consignar', label: 'Consignar', icon: '💵' },
  { id: 'historial', label: 'Historial', icon: '🕒' },
];
const NOMBRE_TAREA = { recolectar: 'Recogida', entregar: 'Entrega', comprobante: 'Comprobante' };
const ESTADO_ENVIO = {
  cola: ['En cola: se enviará al tener conexión', 'bg-amber-100 text-amber-800'],
  enviando: ['Enviando…', 'bg-sky-100 text-sky-800'],
  enviado: ['Enviado', 'bg-emerald-100 text-emerald-800'],
  error: ['Error', 'bg-red-100 text-red-800'],
};
const ORDEN_KEY = 'vetlab_men_orden';

const Vacio = ({ children }) => <p className="py-16 text-center text-sm text-slate-500">{children}</p>;

export default function VistaMensajero({ usuario, onNotify }) {
  const m = useMensajero(usuario, onNotify);
  const [pestana, setPestana] = useState('recoger');
  const [form, setForm] = useState(null); // { tipo: 'recoger'|'entregar'|'consignar', ... }
  const [exito, setExito] = useState(null); // { titulo, volver }
  const [verRuta, setVerRuta] = useState(false);
  const [marcadas, setMarcadas] = useState([]);
  const [orden, setOrden] = useState(() => { try { return localStorage.getItem(ORDEN_KEY) || 'ruta'; } catch (_) { return 'ruta'; } });

  const data = m.lista?.data;
  const cerrarRuta = useCallback(() => setVerRuta(false), []);

  /* ---------- Avisos al celular ---------- */
  const [avisos, setAvisos] = useState('nosoportado');
  const [activando, setActivando] = useState(false);
  const [nuevas, setNuevas] = useState([]); // códigos SOL recién avisados: se resaltan
  const cargarListaRef = useRef(m.cargarLista);
  cargarListaRef.current = m.cargarLista;
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;

  // Llegó un aviso: recarga la lista con reintentos (Kea puede tardar en escribir la asignación)
  const nuevaTarea = useCallback(async (sol, abrir) => {
    if (sol) setNuevas((x) => (x.includes(sol) ? x : [...x, sol]));
    if (abrir) { setForm(null); setExito(null); setVerRuta(false); setPestana('recoger'); }
    for (const ms of [0, 3000, 8000, 15000]) {
      if (ms) await new Promise((r) => { setTimeout(r, ms); });
      const datos = await cargarListaRef.current({ silencioso: true });
      if (!sol || datos?.items?.some((i) => i.sol === sol && i.tipo === 'recoger')) break;
    }
    if (sol) {
      setTimeout(() => {
        const el = [...document.querySelectorAll('[data-sol]')].find((e) => e.dataset.sol === sol);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    estadoAvisos().then(async (estado) => {
      if (!vigente) return;
      setAvisos(estado);
      // Permiso ya dado: renueva la suscripción para este mensajero (sin preguntar nada)
      if (estado === 'si' || (estado === 'no' && typeof Notification !== 'undefined' && Notification.permission === 'granted')) {
        try { if (await sincronizarAvisos() && vigente) setAvisos('si'); } catch (_) { /* sin señal: se reintenta al volver */ }
      }
    });
    const dejar = escucharAvisos(({ tipo, codigo_sol: sol }) => {
      if (tipo === 'nueva' || tipo === 'abrir') nuevaTarea(sol, tipo === 'abrir');
      else if (tipo === 'retirada') {
        if (sol) setNuevas((x) => x.filter((s) => s !== sol));
        cargarListaRef.current({ silencioso: true });
        notifyRef.current(sol ? `Se te retiró la recogida ${sol}` : 'Se actualizó tu lista de recogidas', 'warning');
      }
    });
    // Abierto desde una notificación: /?t=SOL
    const t = new URLSearchParams(window.location.search).get('t');
    if (t) {
      window.history.replaceState(null, '', window.location.pathname);
      nuevaTarea(t, true);
    }
    return () => { vigente = false; dejar(); };
  }, [nuevaTarea]);

  const pedirAvisos = async () => {
    setActivando(true);
    try {
      await activarAvisos();
      setAvisos('si');
      onNotify('Avisos activados: te sonará el celular cuando te programen una recogida.');
    } catch (err) {
      onNotify(err.message || 'No se pudieron activar los avisos. Revisa la señal e intenta de nuevo.', 'error');
      setAvisos(await estadoAvisos());
    } finally {
      setActivando(false);
    }
  };
  const terminar = (titulo, volver = 'Volver a la lista') => { setForm(null); setExito({ titulo, volver }); window.scrollTo({ top: 0 }); };

  const abrirRecoleccion = (it) => {
    setVerRuta(false);
    setNuevas((x) => x.filter((s) => s !== it.sol));
    setForm({ tipo: 'recoger', it });
  };

  const cambiarOrden = (v) => { setOrden(v); try { localStorage.setItem(ORDEN_KEY, v); } catch (_) { /* sin espacio */ } };
  const recogidas = [...m.porRecoger];
  const marca = (i) => Date.parse(i.ingreso || i.programada || '') || 0;
  if (orden === 'antigua') recogidas.sort((a, b) => marca(a) - marca(b));
  else if (orden === 'nueva') recogidas.sort((a, b) => marca(b) - marca(a));

  const consignar = m.porConsignar.reduce((s, i) => s + (Number(i.valorCobrado || i.valor) || 0), 0);
  const contador = { recoger: m.porRecoger.length, entregar: m.porEntregar.length, consignar: m.porConsignar.length, historial: m.conError };

  /* ---------- Formularios a pantalla completa ---------- */
  if (exito) {
    return (
      <div className="max-w-lg mx-auto py-10 text-center space-y-4">
        <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500 text-white text-4xl flex items-center justify-center" aria-hidden>✓</div>
        <h2 className="text-2xl font-black">{exito.titulo}</h2>
        <p className="text-sm text-slate-500">{m.enLinea ? 'Se envía en segundo plano.' : 'Guardado en el celular. Se enviará al tener conexión.'}</p>
        <BotonGrande className="w-full" onClick={() => setExito(null)}>{exito.volver}</BotonGrande>
      </div>
    );
  }
  if (form?.tipo === 'recoger') {
    const { it } = form;
    return (
      <AsistenteRecoleccion
        key={it.instancia}
        it={it}
        causales={data?.causales || []}
        onCancelar={() => setForm(null)}
        onEnviar={async (datos, foto) => {
          await m.encolar({ tarea: 'recolectar', instancia: it.instancia, datos, foto, etiqueta: `${it.veterinaria} · ${it.paciente}` });
          terminar('Recolección registrada', 'Volver a mis recogidas');
        }}
      />
    );
  }
  if (form?.tipo === 'entregar') {
    return (
      <FormEntrega
        items={form.items}
        onCancelar={() => setForm(null)}
        onEnviar={async (foto) => {
          for (const i of form.items) {
            // eslint-disable-next-line no-await-in-loop
            await m.encolar({ tarea: 'entregar', instancia: i.instancia, datos: {}, foto, etiqueta: `${i.veterinaria} · ${i.paciente}` });
          }
          setMarcadas([]);
          terminar('Entrega registrada');
        }}
      />
    );
  }
  if (form?.tipo === 'consignar') {
    const { it } = form;
    return (
      <FormConsignacion
        it={it}
        bancos={data?.bancos || []}
        onCancelar={() => setForm(null)}
        onEnviar={async (datos, foto) => {
          await m.encolar({ tarea: 'comprobante', instancia: it.instanciaConciliacion || it.instancia, datos, foto, etiqueta: `${it.veterinaria} · ${money(datos.valor)}` });
          terminar('Comprobante registrado');
        }}
      />
    );
  }

  /* ---------- Pestañas ---------- */
  const historial = m.cola.filter((i) => i.dia === hoyLocal() || i.estado !== 'enviado').sort((a, b) => b.ts - a.ts);

  return (
    <div className="max-w-2xl mx-auto pb-24">
      <div className="mb-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
        <b>{m.porRecoger.length}</b> por recoger · <b>{m.porEntregar.length}</b> por entregar · <b>{money(consignar)}</b> por consignar
        {m.lista?.at && <span className="block text-xs text-slate-500 mt-0.5">Actualizado {new Date(m.lista.at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>

      <div className="space-y-2 mb-3">
        {!m.enLinea && <Aviso tipo="alerta">Sin señal. Puedes seguir trabajando: lo que registres queda guardado y se envía al volver la conexión.</Aviso>}
        {m.pendientesEnvio > 0 && <Aviso>⏳ {m.pendientesEnvio} envío{m.pendientesEnvio === 1 ? '' : 's'} pendiente{m.pendientesEnvio === 1 ? '' : 's'}</Aviso>}
        {m.conError > 0 && pestana !== 'historial' && (
          <button type="button" onClick={() => setPestana('historial')} className="w-full text-left cursor-pointer">
            <Aviso tipo="error">{m.conError} envío{m.conError === 1 ? '' : 's'} con error. Toca aquí para revisar.</Aviso>
          </button>
        )}
        {m.error && !data && <Aviso tipo="error">{m.error}</Aviso>}
        {pestana === 'recoger' && avisos === 'no' && (
          <BotonGrande variante="exito" className="w-full" disabled={activando} onClick={pedirAvisos}>
            🔔 {activando ? 'Activando…' : 'Activar avisos de nuevas recogidas'}
          </BotonGrande>
        )}
        {pestana === 'recoger' && avisos === 'ios' && (
          <Aviso>Para recibir avisos en iPhone, instala el portal: toca Compartir → «Añadir a pantalla de inicio» (iOS 16.4 o superior) y ábrelo desde ese ícono.</Aviso>
        )}
        {pestana === 'recoger' && avisos === 'bloqueado' && (
          <Aviso tipo="alerta">Los avisos están bloqueados. Actívalos en los ajustes del navegador → Notificaciones para este sitio.</Aviso>
        )}
      </div>

      {pestana === 'recoger' && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <BotonGrande onClick={() => setVerRuta(true)} disabled={!data}>🗺 Ver mi ruta</BotonGrande>
            <BotonGrande variante="secundario" disabled={m.cargando || !m.enLinea} onClick={() => m.cargarLista()}>
              {m.cargando ? 'Actualizando…' : 'Actualizar'}
            </BotonGrande>
          </div>
          <label className="flex items-center justify-end gap-2 text-sm">
            <span className="text-slate-500">Ordenar:</span>
            <select value={orden} onChange={(e) => cambiarOrden(e.target.value)} className="min-h-10 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="ruta">Ruta</option>
              <option value="antigua">Más antigua primero</option>
              <option value="nueva">Más nueva primero</option>
            </select>
          </label>
          {!data && m.cargando && <Vacio>Cargando tus recogidas…</Vacio>}
          {data && !recogidas.length && <Vacio>No tienes recogidas pendientes 🎉</Vacio>}
          {recogidas.map((it) => (
            <TarjetaRecogida key={it.instancia} it={it} nueva={nuevas.includes(it.sol)} antiguedadCfg={data?.antiguedad_min} onCompletar={abrirRecoleccion} />
          ))}
        </section>
      )}

      {pestana === 'entregar' && (
        <section className="space-y-3">
          {!m.porEntregar.length ? <Vacio>No tienes muestras por entregar.</Vacio> : (
            <>
              <p className="text-sm">Marca las muestras que entregas ahora en el laboratorio:</p>
              {m.porEntregar.map((i) => (
                <label key={i.instancia} className="flex items-start gap-3 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 w-5 h-5"
                    checked={marcadas.includes(i.instancia)}
                    onChange={(e) => setMarcadas((x) => (e.target.checked ? [...x, i.instancia] : x.filter((y) => y !== i.instancia)))}
                  />
                  <span className="space-y-1.5 min-w-0">
                    <b className="block">{i.veterinaria}</b>
                    <span className="block text-sm">{i.paciente}</span>
                    <Tubos matrices={i.matrices} />
                    <small className="block text-xs text-slate-500">{i.sol}</small>
                  </span>
                </label>
              ))}
              <BotonGrande
                className="w-full"
                onClick={() => {
                  const items = m.porEntregar.filter((i) => marcadas.includes(i.instancia));
                  if (!items.length) { onNotify('Marca al menos una muestra.', 'warning'); return; }
                  setForm({ tipo: 'entregar', items });
                }}
              >
                Entregar en el laboratorio{marcadas.length ? ` (${marcadas.length})` : ''}
              </BotonGrande>
            </>
          )}
        </section>
      )}

      {pestana === 'consignar' && (
        <section className="space-y-3">
          {!m.porConsignar.length ? <Vacio>No tienes cobros pendientes de consignar.</Vacio> : m.porConsignar.map((i) => (
            <article key={i.instancia} className="p-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <h3 className="text-lg font-black">{i.veterinaria}</h3>
              <p className="text-sm">Cobrado: <b>{money(i.valorCobrado || i.valor)}</b> · Recibo {i.recibo || '—'}</p>
              <p className="text-xs text-slate-500">{i.sol} · {i.paciente}</p>
              <BotonGrande className="w-full" onClick={() => setForm({ tipo: 'consignar', it: i })}>Subir comprobante</BotonGrande>
            </article>
          ))}
        </section>
      )}

      {pestana === 'historial' && (
        <section className="space-y-3">
          <h2 className="text-lg font-black">Envíos de hoy</h2>
          {!historial.length && <Vacio>Aún no hay envíos hoy.</Vacio>}
          {historial.map((i) => {
            const [texto, color] = ESTADO_ENVIO[i.estado] || ESTADO_ENVIO.cola;
            return (
              <article key={i.id} className="p-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <h3 className="font-bold">{NOMBRE_TAREA[i.tarea]} · {i.etiqueta}</h3>
                <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${color}`}>{texto}</span>
                {i.error && <p className="text-sm text-red-700 dark:text-red-300">{i.error}</p>}
                {i.estado === 'error' && (
                  <div className="grid grid-cols-2 gap-2">
                    <BotonGrande onClick={() => m.reintentar(i.id)}>Reintentar</BotonGrande>
                    <BotonGrande
                      variante="secundario"
                      onClick={async () => {
                        if (await showAestheticConfirm({ title: '¿Descartar este envío?', message: 'Se borrará de este celular y no se enviará.', confirmText: 'Descartar', type: 'danger' })) m.descartar(i.id);
                      }}
                    >
                      Descartar
                    </BotonGrande>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Navegación inferior, al alcance del pulgar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-2xl mx-auto grid grid-cols-4">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setPestana(p.id); window.scrollTo({ top: 0 }); }}
              aria-current={pestana === p.id ? 'page' : undefined}
              className={`relative min-h-16 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${pestana === p.id ? 'text-[#6F2BCC] dark:text-[#01FADA]' : 'text-slate-500'}`}
            >
              <span className="text-xl" aria-hidden>{p.icon}</span>
              {p.label}
              {contador[p.id] > 0 && (
                <span className={`absolute top-1.5 right-[calc(50%-1.75rem)] min-w-5 h-5 px-1 rounded-full text-[10px] text-white flex items-center justify-center ${p.id === 'historial' ? 'bg-red-600' : 'bg-[#6F2BCC]'}`}>
                  {contador[p.id]}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {verRuta && (
        <Suspense fallback={null}>
          <MiRuta
            base={data?.base}
            pendientes={m.porRecoger}
            recogidas={m.yaRecogidas}
            enLinea={m.enLinea}
            onCompletar={abrirRecoleccion}
            onCerrar={cerrarRuta}
          />
        </Suspense>
      )}
    </div>
  );
}
