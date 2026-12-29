import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  PageHeader, Card, Button, Badge, StatCard, SearchInput, Select, Modal, Field, DataTable,
  LoadingState, ErrorState, usePaged, Pagination,
} from './AdminUI.jsx';
import TarjetaTarea from './logistica/TarjetaTarea.jsx';
import { GaleriaFotos, VisorFoto, ValidacionBadge, limpiarCacheFotos } from './logistica/Fotos.jsx';
import { antiguedad, duracion, esMensajeroPrueba, haceCuanto, labelTipoFoto, norm } from './logistica/utils.js';
import { useLogisticaApi } from './logistica/apiContext.js';

const RutasLogistica = lazy(() => import('./logistica/RutasLogistica.jsx'));
const Coherencia = lazy(() => import('./logistica/Coherencia.jsx'));

const REFRESCO_MS = 60000;
const FILTROS = { ciudad: '', mensajero: '', corte: '', estado: 'activos', q: '', mas2h: false };
export const PESTANAS = [
  { id: 'coherencia', label: 'Validar coherencia', icon: '✅', desc: 'Revisar solicitudes nuevas antes de recoger' },
  { id: 'mensajero', label: 'Por mensajero', icon: '🛵', desc: 'Recogidas y entregas de cada mensajero' },
  { id: 'ciudad', label: 'Por ciudad / zona', icon: '📍', desc: 'Solicitudes agrupadas por ciudad y zona' },
  { id: 'urgente', label: 'Sin asignar y atrasadas', icon: '⚠️', desc: 'Lo que necesita atención ya' },
  { id: 'fotos', label: 'Fotos por validar', icon: '📷', desc: 'Aprobar o rechazar evidencias' },
  { id: 'rutas', label: 'Rutas', icon: '🗺️', desc: 'Mapa y orden de paradas' },
  { id: 'historial', label: 'Historial', icon: '🕒', desc: 'Reasignaciones y validaciones' },
];
const GRID = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3';
const Vacio = ({ children }) => <p className="py-12 text-center text-sm text-slate-400">{children}</p>;

/**
 * Tablero de supervisión de logística.
 * Sin `onSeccion` (panel de admin): pestañas arriba.
 * Con `seccion` / `onSeccion` (portal de logística): la barra lateral del padre decide qué se ve.
 * `seccion` null = Resumen (indicadores + accesos); con valor = esa sección a página completa.
 */
export default function VistaLogisticaAdmin({ onNotify, seccion, onSeccion }) {
  const adminApi = useLogisticaApi();
  const [tablero, setTablero] = useState(null);
  const [historial, setHistorial] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const enPortal = typeof onSeccion === 'function';
  const [pestanaBase, setPestanaBase] = useState('mensajero');
  const pestana = enPortal ? (seccion || 'mensajero') : pestanaBase;
  const setPestana = useCallback((id) => {
    if (enPortal) onSeccion(id);
    else setPestanaBase(id);
  }, [enPortal, onSeccion]);
  const enResumen = enPortal && !seccion;
  const seccionVisible = !enResumen;
  const [filtros, setFiltros] = useState(FILTROS);
  const [accion, setAccion] = useState(null); // { tipo: 'reasignar'|'quitar', tarea, nuevo, motivo }
  const [visor, setVisor] = useState(null); // { foto, tarea }
  const [ocupado, setOcupado] = useState(false);
  const [errorAccion, setErrorAccion] = useState('');
  const [conteoCoherencia, setConteoCoherencia] = useState(null);
  const enCurso = useRef(false);
  const pausado = useRef(false);
  pausado.current = Boolean(accion || visor);

  const cargar = useCallback(async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setCargando(true);
    try {
      setTablero(await adminApi.logistica('tablero'));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      enCurso.current = false;
      setCargando(false);
    }
  }, []);

  const cargarHistorial = useCallback(async () => {
    try {
      setHistorial((await adminApi.logistica('historial')).historial || []);
    } catch (err) {
      onNotify(err.message, 'error');
      setHistorial((h) => h || []);
    }
  }, [onNotify]);

  useEffect(() => {
    cargar();
    const refrescar = () => { if (document.visibilityState === 'visible' && !pausado.current) cargar(); };
    const t = setInterval(refrescar, REFRESCO_MS);
    document.addEventListener('visibilitychange', refrescar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', refrescar);
      limpiarCacheFotos();
    };
  }, [cargar]);

  useEffect(() => {
    if (pestana === 'historial' && seccionVisible) cargarHistorial();
  }, [pestana, seccionVisible, cargarHistorial]);

  // Resumen del portal: cuántas solicitudes esperan validación (el backend guarda la lectura 2 min)
  useEffect(() => {
    if (!enResumen || conteoCoherencia != null || !adminApi.coherencia) return;
    adminApi.coherencia().then((d) => setConteoCoherencia(d?.total ?? null)).catch(() => {});
  }, [enResumen, conteoCoherencia, adminApi]);

  const verCoherencia = pestana === 'coherencia' && seccionVisible;
  const seccionCoherencia = (
    <Suspense fallback={<LoadingState />}>
      <Coherencia onConteo={setConteoCoherencia} />
    </Suspense>
  );
  const pestanasAdmin = (fotosPendientes = 0) => (
    <div className="flex gap-1 overflow-x-auto mb-3 border-b border-slate-200 dark:border-slate-800">
      {PESTANAS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => setPestana(p.id)}
          className={`shrink-0 px-3 py-2 text-sm font-bold border-b-2 cursor-pointer ${pestana === p.id ? 'border-[#6F2BCC] text-[#6F2BCC] dark:text-[#01FADA]' : 'border-transparent text-slate-500'}`}
        >
          {p.label}
          {p.id === 'fotos' && fotosPendientes > 0 ? ` (${fotosPendientes})` : ''}
          {p.id === 'coherencia' && conteoCoherencia > 0 ? ` (${conteoCoherencia})` : ''}
        </button>
      ))}
    </div>
  );

  const filtrar = (cambio) => setFiltros((f) => ({ ...f, ...cambio }));
  const fijas = tablero?.rutas_auto?.fijas || [];
  const hayFiltro = Object.keys(FILTROS).some((k) => filtros[k] !== FILTROS[k]);

  const coincide = (t) => {
    const f = filtros;
    if (f.ciudad && t.ciudad !== f.ciudad) return false;
    if (f.mensajero === '__SIN__' && !t.sin_asignar) return false;
    if (f.mensajero && f.mensajero !== '__SIN__' && norm(t.mensajero) !== norm(f.mensajero)) return false;
    if (f.corte && t.corte !== f.corte) return false;
    if (f.estado === 'activos' && t.estado === 'Cerrada') return false;
    if (f.estado && f.estado !== 'activos' && t.estado !== f.estado) return false;
    if (f.mas2h && (t.estado !== 'Programada' || antiguedad(t.ingreso || t.programada, t.fecha).min < 120)) return false;
    return !f.q || norm([t.veterinaria, t.paciente, t.sol, t.radicado, t.direccion, t.zona].join(' ')).includes(norm(f.q));
  };

  const abrirAccion = (tipo, tarea) => { setErrorAccion(''); setAccion({ tipo, tarea, nuevo: '', motivo: '' }); };

  const confirmarAccion = async () => {
    const { tipo, tarea, nuevo, motivo } = accion;
    setOcupado(true);
    setErrorAccion('');
    try {
      await adminApi.logistica(tipo, { id_registro_bd77: tarea.id, motivo: motivo.trim(), ...(tipo === 'reasignar' ? { nuevo_mensajero: nuevo } : {}) });
      onNotify(tipo === 'reasignar' ? `Reasignada a ${nuevo}` : 'Recogida dejada sin asignar');
      setAccion(null);
      cargar();
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const fijar = async (tarea, fija) => {
    try {
      await adminApi.logistica('rutas/fijar', { instancia: tarea.instancia, registro_bd77: tarea.id, fija });
      onNotify(fija ? 'Parada fijada (excluida del automático)' : 'Parada liberada');
      cargar();
    } catch (err) {
      onNotify(err.message, 'error');
    }
  };

  const validar = async (foto, estado, observacion) => {
    setOcupado(true);
    setErrorAccion('');
    try {
      await adminApi.logistica('validar-foto', { id: Number(foto.id), estado, observacion });
      onNotify(estado === 'aprobada' ? 'Foto aprobada' : 'Foto rechazada');
      setVisor(null);
      cargar();
    } catch (err) {
      setErrorAccion(err.message);
      if (!visor) onNotify(err.message, 'error');
    } finally {
      setOcupado(false);
    }
  };

  const verFoto = (foto, tarea) => {
    setErrorAccion('');
    setVisor({ foto, tarea: tarea || tablero.tareas.find((t) => t.fotos?.some((x) => x.id === foto.id)) });
  };

  const tarjeta = (t, mostrarMensajero) => (
    <TarjetaTarea
      key={t.id}
      t={t}
      mostrarMensajero={mostrarMensajero}
      antiguedadCfg={tablero.antiguedad_min}
      fija={Boolean(t.instancia && fijas.includes(t.instancia))}
      onReasignar={(x) => abrirAccion('reasignar', x)}
      onQuitar={(x) => abrirAccion('quitar', x)}
      onFijar={fijar}
      onVerFoto={verFoto}
    />
  );

  const seccionActual = PESTANAS.find((p) => p.id === pestana);
  const encabezado = (
    <PageHeader
      title={enPortal && seccion ? <><span aria-hidden>{seccionActual?.icon}</span> {seccionActual?.label}</> : 'Logística'}
      subtitle={verCoherencia
        ? 'Solicitudes nuevas por validar antes de programar la recogida.'
        : tablero ? `Recogidas en vivo · actualizado ${String(tablero.actualizado || '').slice(11, 16)}` : 'Supervisión de mensajeros y recogidas.'}
      actions={verCoherencia ? null : <Button variant="secondary" disabled={cargando} onClick={() => { cargar(); if (pestana === 'historial' && seccionVisible) cargarHistorial(); }}>{cargando ? 'Actualizando…' : 'Actualizar'}</Button>}
    />
  );

  // Sin tablero (la app de mensajeros no responde todavía): Coherencia igual funciona, porque lee Kea
  if (!tablero) {
    return (
      <div>
        {encabezado}
        {!enPortal && pestanasAdmin()}
        {verCoherencia
          ? seccionCoherencia
          : error ? <ErrorState message={error} onRetry={cargar} /> : <LoadingState text="Cargando tablero…" />}
      </div>
    );
  }

  const r = tablero.resumen;
  const esperas = tablero.tareas
    .filter((t) => t.estado === 'Programada' && (t.ingreso || t.programada))
    .map((t) => antiguedad(t.ingreso || t.programada, t.fecha));
  const masAntigua = esperas.reduce((a, b) => (!a || b.min > a.min ? b : a), null);
  const promedio = esperas.length ? duracion(esperas.reduce((s, a) => s + a.min, 0) / esperas.length) : '—';

  const tareas = tablero.tareas.filter(coincide);
  const sinAsignar = tareas.filter((t) => t.sin_asignar);
  const urgentes = tareas
    .filter((t) => (t.sin_asignar && t.estado !== 'Cerrada') || t.atrasada)
    .sort((a, b) => {
      const peso = (t) => (t.sin_asignar && t.atrasada ? 0 : t.sin_asignar ? 1 : 2);
      return peso(a) - peso(b) || String(a.fecha).localeCompare(String(b.fecha));
    });
  const fotos = (tablero.fotos_pendientes || []).filter((f) => (
    (!filtros.ciudad || !f.ciudad || f.ciudad === filtros.ciudad)
    && (!filtros.mensajero || filtros.mensajero === '__SIN__' || norm(f.mensajero) === norm(filtros.mensajero))
    && (!filtros.corte || !f.corte || f.corte === filtros.corte)
    && (!filtros.q || norm([f.veterinaria, f.paciente, f.sol, f.mensajero, f.registro_bd77].join(' ')).includes(norm(filtros.q)))
  ));

  const porMensajero = () => {
    const columnas = tablero.mensajeros
      .filter((m) => filtros.mensajero !== '__SIN__'
        && (!filtros.ciudad || !m.ciudad || m.ciudad === filtros.ciudad)
        && (!filtros.mensajero || norm(m.nombre) === norm(filtros.mensajero)))
      .map((m) => ({ m, ts: tareas.filter((t) => !t.sin_asignar && norm(t.mensajero) === norm(m.nombre)) }))
      .filter(({ ts }) => ts.length || !(filtros.q || filtros.corte || filtros.mas2h || filtros.estado !== 'activos'));

    if (!columnas.length && !sinAsignar.length) return <Vacio>No hay tareas con los filtros actuales.</Vacio>;
    const columna = 'rounded-2xl bg-slate-200/60 dark:bg-slate-900/60 p-3 space-y-3';
    return (
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3 items-start">
        {sinAsignar.length > 0 && (
          <section className={`${columna} ring-2 ring-amber-400`}>
            <header className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold">Sin asignar</h3>
              <Badge color="amber">{sinAsignar.length} pendiente(s)</Badge>
            </header>
            {sinAsignar.map((t) => tarjeta(t, false))}
          </section>
        )}
        {columnas.map(({ m, ts }) => {
          const alta = m.pendientes > (tablero.umbral_carga_alta || 8);
          return (
            <section key={m.nombre} className={`${columna} ${alta ? 'ring-2 ring-red-400' : ''}`}>
              <header>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-extrabold">{m.nombre}</h3>
                  <span className="flex gap-1">
                    {alta && <Badge color="red">Carga alta</Badge>}
                    <Badge color="purple">{m.pendientes} pend.</Badge>
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {m.ciudad} · Recoger: <b>{m.por_recoger}</b> · Entregar: <b>{m.por_entregar}</b>
                  {m.atrasadas > 0 && <span className="text-red-600"> · Atrasadas: <b>{m.atrasadas}</b></span>}
                </p>
                <p className="text-xs text-slate-500">
                  🕒 {m.ultima_actividad?.fecha ? `${m.ultima_actividad.accion} ${haceCuanto(m.ultima_actividad.fecha)}` : 'Sin actividad reciente'}
                </p>
              </header>
              {ts.length ? ts.map((t) => tarjeta(t, false)) : <p className="text-xs text-slate-400">Sin tareas.</p>}
            </section>
          );
        })}
      </div>
    );
  };

  const porCiudad = () => {
    if (!tareas.length) return <Vacio>No hay tareas con los filtros actuales.</Vacio>;
    const grupos = new Map();
    tareas.forEach((t) => {
      const clave = `${t.ciudad || 'Sin ciudad'} · ${t.zona || 'Sin zona'}`;
      grupos.set(clave, [...(grupos.get(clave) || []), t]);
    });
    return [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([clave, ts]) => (
      <section key={clave} className="mb-6">
        <h3 className="font-extrabold mb-2">{clave} <span className="text-slate-400">({ts.length})</span></h3>
        <div className={GRID}>{ts.map((t) => tarjeta(t, true))}</div>
      </section>
    ));
  };

  // Reasignar: primero los de la misma ciudad, los de prueba al final
  const opcionesReasignar = () => {
    const t = accion.tarea;
    const candidatos = tablero.mensajeros.filter((m) => !t.mensajero || norm(m.nombre) !== norm(t.mensajero));
    const orden = (m) => (esMensajeroPrueba(m) ? 2 : t.ciudad && norm(m.ciudad) === norm(t.ciudad) ? 0 : 1);
    return [{ value: '', label: 'Elegir mensajero…' }, ...[...candidatos].sort((a, b) => orden(a) - orden(b)).map((m) => ({
      value: m.nombre,
      label: `${orden(m) === 0 ? '★ ' : ''}${m.nombre}${esMensajeroPrueba(m) ? ' (prueba)' : ''} (${m.pendientes} pend. · ${m.ciudad || 'Otra'})`,
    }))];
  };

  const enTablero = pestana === 'mensajero' || pestana === 'ciudad' || pestana === 'urgente';
  // Número que muestra cada tarjeta de acceso del Resumen (portal)
  const conteos = {
    mensajero: tablero.mensajeros.length,
    ciudad: (r.por_ciudad || []).length,
    urgente: tablero.tareas.filter((t) => (t.sin_asignar && t.estado !== 'Cerrada') || t.atrasada).length,
    fotos: r.fotos_pendientes || 0,
    coherencia: conteoCoherencia,
  };

  const contenidoSeccion = (
    <>
      {(enTablero || pestana === 'fotos') && (
        <Card className="mb-4 p-3 flex flex-wrap items-center gap-2">
          <SearchInput value={filtros.q} onChange={(q) => filtrar({ q })} placeholder="Veterinaria, paciente o SOL…" />
          <Select value={filtros.ciudad} onChange={(ciudad) => filtrar({ ciudad })} options={[{ value: '', label: 'Todas las ciudades' }, ...tablero.ciudades.map((c) => ({ value: c, label: c }))]} />
          <Select value={filtros.mensajero} onChange={(mensajero) => filtrar({ mensajero })} options={[{ value: '', label: 'Todos los mensajeros' }, { value: '__SIN__', label: 'Sin asignar' }, ...tablero.mensajeros.map((m) => ({ value: m.nombre, label: m.nombre }))]} />
          <Select value={filtros.corte} onChange={(corte) => filtrar({ corte })} options={[{ value: '', label: 'Todos los cortes' }, ...tablero.cortes.map((c) => ({ value: c, label: c }))]} />
          {enTablero && (
            <>
              <Select
                value={filtros.estado}
                onChange={(estado) => filtrar({ estado })}
                options={[
                  { value: 'activos', label: 'Pendientes' },
                  { value: '', label: 'Todos (incl. cerradas hoy)' },
                  { value: 'Programada', label: 'Solo Programada' },
                  { value: 'Recolectada', label: 'Solo Recolectada' },
                  { value: 'Cerrada', label: 'Solo cerradas hoy' },
                ]}
              />
              <label className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
                <input type="checkbox" checked={filtros.mas2h} onChange={(e) => filtrar({ mas2h: e.target.checked })} />
                Más de 2 h sin recoger
              </label>
            </>
          )}
          {hayFiltro && <Button size="sm" variant="ghost" onClick={() => setFiltros(FILTROS)}>Limpiar</Button>}
        </Card>
      )}

      {pestana === 'mensajero' && porMensajero()}
      {pestana === 'ciudad' && porCiudad()}
      {pestana === 'urgente' && (urgentes.length
        ? <div className={GRID}>{urgentes.map((t) => tarjeta(t, true))}</div>
        : <Vacio>No hay tareas sin asignar ni atrasadas.</Vacio>)}
      {pestana === 'fotos' && <GaleriaFotos fotos={fotos} ocupado={ocupado} onVer={(f) => verFoto(f)} onAprobar={(f) => validar(f, 'aprobada', '')} />}
      {pestana === 'rutas' && (
        <Suspense fallback={<LoadingState />}>
          <RutasLogistica tablero={tablero} onNotify={onNotify} onRefrescar={cargar} />
        </Suspense>
      )}
      {pestana === 'historial' && <Historial filas={historial} />}
      {pestana === 'coherencia' && seccionCoherencia}
    </>
  );


  return (
    <div>
      {encabezado}
      {error && <div className="mb-4"><ErrorState message={error} onRetry={cargar} /></div>}

      {/* Indicadores: en el panel de admin siempre; en el portal, solo en el Resumen */}
      {(!enPortal || enResumen) && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <StatCard label="Por recoger" value={r.por_recoger} onClick={() => { filtrar({ estado: 'Programada' }); setPestana('mensajero'); }} />
            <StatCard label="Por entregar" value={r.por_entregar} accent="mint" onClick={() => { filtrar({ estado: 'Recolectada' }); setPestana('mensajero'); }} />
            <StatCard label="Sin asignar" value={r.sin_asignar} accent="amber" onClick={() => { filtrar({ mensajero: '__SIN__', estado: 'activos' }); setPestana('urgente'); }} />
            <StatCard label="Atrasadas" value={r.atrasadas} accent="red" onClick={() => { filtrar({ estado: 'activos' }); setPestana('urgente'); }} />
            <StatCard label="Fotos por validar" value={r.fotos_pendientes || 0} accent="amber" onClick={() => setPestana('fotos')} />
            <StatCard label="Cerradas hoy" value={r.cerradas_hoy} accent="slate" onClick={() => { filtrar({ estado: 'Cerrada' }); setPestana('mensajero'); }} />
            <StatCard label="Espera promedio" value={promedio} accent="slate" />
            <StatCard label="La más antigua" value={masAntigua?.texto || '—'} accent={masAntigua?.min >= 240 ? 'red' : masAntigua?.min >= 120 ? 'amber' : 'slate'} />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
            {(r.por_ciudad || []).map((c) => (
              <button
                key={c.ciudad}
                type="button"
                onClick={() => filtrar({ ciudad: filtros.ciudad === c.ciudad ? '' : c.ciudad })}
                className={`shrink-0 px-3 py-2 rounded-xl border text-left text-xs cursor-pointer ${filtros.ciudad === c.ciudad ? 'border-[#6F2BCC] bg-[#6F2BCC]/10' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}
              >
                <b className="block">{c.ciudad}</b>
                <span className="text-slate-500">{c.por_recoger} rec. · {c.por_entregar} ent. · {c.sin_asignar} sin asig. · {c.atrasadas} atr.</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Portal · Resumen: accesos a cada sección (la barra lateral hace lo mismo) */}
      {enResumen && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {PESTANAS.map((p) => {
            const cuenta = conteos[p.id];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPestana(p.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:shadow-md hover:border-[#6F2BCC]/40 transition cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl" aria-hidden>{p.icon}</span>
                  {cuenta != null && <Badge color={['urgente', 'fotos', 'coherencia'].includes(p.id) ? (cuenta ? 'amber' : 'slate') : 'purple'}>{cuenta}</Badge>}
                </div>
                <div className="font-extrabold mt-2 text-[#2B017C] dark:text-white">{p.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Panel de admin: pestañas */}
      {!enPortal && pestanasAdmin(r.fotos_pendientes)}

      {seccionVisible && contenidoSeccion}

      <Modal
        open={Boolean(accion)}
        size="sm"
        title={accion?.tipo === 'quitar' ? 'Quitar mensajero' : 'Reasignar recogida'}
        subtitle={accion && `${accion.tarea.veterinaria} · ${accion.tarea.sol || accion.tarea.id} · Actual: ${accion.tarea.mensajero || 'Sin asignar'}`}
        onClose={() => setAccion(null)}
        footer={accion && (
          <>
            <Button variant="secondary" onClick={() => setAccion(null)}>Cancelar</Button>
            <Button
              variant={accion.tipo === 'quitar' ? 'danger' : 'primary'}
              disabled={ocupado || accion.motivo.trim().length < 3 || (accion.tipo === 'reasignar' && !accion.nuevo)}
              onClick={confirmarAccion}
            >
              {ocupado ? 'Procesando…' : accion.tipo === 'quitar' ? 'Quitar asignación' : 'Reasignar'}
            </Button>
          </>
        )}
      >
        {accion && (
          <div className="space-y-4">
            {accion.tipo === 'reasignar' ? (
              <Field label="Nuevo mensajero">
                <Select className="w-full" value={accion.nuevo} onChange={(nuevo) => setAccion((a) => ({ ...a, nuevo }))} options={opcionesReasignar()} />
              </Field>
            ) : (
              <p className="text-sm">La recogida quedará <b>sin asignar</b> y se avisará a {accion.tarea.mensajero}.</p>
            )}
            <Field label="Motivo (obligatorio)">
              <textarea
                rows={3}
                value={accion.motivo}
                onChange={(e) => setAccion((a) => ({ ...a, motivo: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-[#6F2BCC]"
              />
            </Field>
            {errorAccion && <p role="alert" className="text-sm font-semibold text-red-600">{errorAccion}</p>}
          </div>
        )}
      </Modal>

      <VisorFoto foto={visor?.foto} tarea={visor?.tarea} ocupado={ocupado} error={errorAccion} onClose={() => setVisor(null)} onValidar={validar} />
    </div>
  );
}

function Historial({ filas }) {
  const { page, setPage, totalPages, pageRows } = usePaged(filas || [], 25);
  if (!filas) return <LoadingState text="Cargando historial…" />;
  return (
    <Card>
      <DataTable
        columns={[
          { key: 'fecha', label: 'Fecha', render: (h) => <span className="whitespace-nowrap">{h.fecha}</span> },
          {
            key: 'tipo',
            label: 'Tipo',
            render: (h) => (h.tipo_evento === 'foto' ? <ValidacionBadge valor={h.estado_foto} /> : <Badge color="blue">{h.a ? 'Reasignación' : 'Retiro'}</Badge>),
          },
          { key: 'supervisor', label: 'Supervisor', render: (h) => h.supervisor || 'N/D' },
          {
            key: 'caso',
            label: 'Caso',
            render: (h) => (h.tipo_evento === 'foto'
              ? `Foto de ${labelTipoFoto(h.tipo_foto)} · ${h.registro} · ${h.mensajero}`
              : `${h.codigo_sol || h.registro} · ${h.veterinaria || ''}`),
          },
          { key: 'cambio', label: 'Cambio', render: (h) => (h.tipo_evento === 'foto' ? '—' : `${h.de || 'Sin asignar'} → ${h.a || 'Sin asignar'}`) },
          { key: 'motivo', label: 'Motivo', render: (h) => h.motivo || '—' },
        ]}
        rows={pageRows.map((h) => ({ ...h, _k: `${h.tipo_evento}-${h.id}` }))}
        rowKey={(h) => h._k}
        emptyText="Aún no hay movimientos registrados."
      />
      <Pagination page={page} totalPages={totalPages} setPage={setPage} total={filas.length} />
    </Card>
  );
}
