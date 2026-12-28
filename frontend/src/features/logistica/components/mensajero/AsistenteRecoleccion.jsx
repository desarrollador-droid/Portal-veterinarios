import React, { useState } from 'react';
import { showAestheticConfirm } from '../../../dashboard/components/ModalEstetico.jsx';
import { Tubos, ChipTubo, BotonGrande, CampoFoto, PantallaFormulario, Aviso, CAMPO, money } from './ui.jsx';

const RESULTADOS = [
  { id: 'completa', titulo: 'Todo recogido', detalle: 'Recogí todas las muestras' },
  { id: 'parcial', titulo: 'Parcial', detalle: 'Faltaron algunas muestras' },
  { id: 'no_recolectada', titulo: 'No se pudo recoger', detalle: 'Con causal y novedad' },
  { id: 'reasignar', titulo: 'Reasignar', detalle: 'Pasar a otro mensajero (con motivo)' },
];
const TITULO_RESULTADO = Object.fromEntries(RESULTADOS.map((r) => [r.id, r.titulo]));

const recoge = (r) => r === 'completa' || r === 'parcial';

export function pasosRecoleccion(b) {
  const pasos = ['resultado', 'que'];
  if (recoge(b.resultado) && (b.it.cobrar || b.cobroExtra)) pasos.push('cobro');
  pasos.push('foto', 'confirmar');
  return pasos;
}

/** Mismas validaciones que la app de mensajeros */
export function validarPaso(b, paso) {
  const r = b.resultado;
  const it = b.it;
  if (paso === 'que') {
    if (r === 'parcial') {
      if (it.matrices.length < 2) return 'Esta solicitud solo tiene una muestra; elige «Todo recogido» o «No se pudo recoger».';
      if (!b.sel.length) return 'Marca al menos una muestra recogida.';
      if (b.sel.length >= it.matrices.length) return 'Si recogiste todo, elige «Todo recogido».';
    }
    if (r === 'no_recolectada' && !b.causal.trim()) return 'Elige o escribe la causal.';
    if (r !== 'completa' && !b.novedad.trim()) return r === 'reasignar' ? 'Escribe el motivo para reasignar.' : 'Escribe la novedad.';
  }
  if (paso === 'cobro' && b.cobro) {
    if (!(Number(b.valor) > 0)) return 'Escribe el valor cobrado.';
    if (!b.recibo.trim()) return 'Escribe el número de recibo.';
  }
  if (paso === 'foto' && recoge(r) && !b.foto) return 'Falta la foto de evidencia.';
  return '';
}

export function armarDatos(b) {
  const r = b.resultado;
  const d = { resultado: r };
  if (r === 'parcial') d.matrices_recolectadas = [...b.sel];
  if (r === 'no_recolectada') d.causal = b.causal.trim();
  if (r !== 'completa') d.novedad = b.novedad.trim();
  if (recoge(r)) {
    d.cobro_efectivo = Boolean((b.it.cobrar || b.cobroExtra) && b.cobro);
    if (d.cobro_efectivo) {
      d.valor_cobrado = Number(b.valor);
      d.numero_recibo = b.recibo.trim();
    }
  }
  return d;
}

export default function AsistenteRecoleccion({ it, causales = [], onEnviar, onCancelar }) {
  const opcionesCausal = causales.filter((c) => !String(c).startsWith('POR LLENAR'));
  const [b, setB] = useState(() => ({
    it,
    paso: 0,
    resultado: 'completa',
    sel: it.matrices.map(String),
    cobroExtra: false,
    cobro: Boolean(it.cobrar),
    valor: it.valor ? String(it.valor) : '',
    recibo: '',
    causal: opcionesCausal[0] || '',
    novedad: '',
    foto: null,
  }));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const cambiar = (c) => setB((x) => ({ ...x, ...c }));

  const pasos = pasosRecoleccion(b);
  const paso = pasos[Math.min(b.paso, pasos.length - 1)];
  const ultimo = b.paso >= pasos.length - 1;
  const r = b.resultado;

  const siguiente = async () => {
    const msg = validarPaso(b, paso);
    if (msg) { setError(msg); return; }
    setError('');
    if (!ultimo) { cambiar({ paso: b.paso + 1 }); window.scrollTo({ top: 0 }); return; }
    setGuardando(true);
    try {
      await onEnviar(armarDatos(b), b.foto);
    } catch (err) {
      setError(err.message || 'No se pudo guardar la recolección.');
      setGuardando(false);
    }
  };

  const cancelar = async () => {
    if (b.paso === 0 || await showAestheticConfirm({
      title: '¿Cancelar la recolección?',
      message: 'Se perderán los datos de este formulario.',
      confirmText: 'Sí, cancelar',
      cancelText: 'Seguir',
    })) onCancelar();
  };

  const extraCobro = recoge(r) && !it.cobrar && (
    <label className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
      <input type="checkbox" className="w-5 h-5" checked={b.cobroExtra} onChange={(e) => cambiar({ cobroExtra: e.target.checked, cobro: e.target.checked || b.cobro })} />
      <span className="text-sm">Cobré en efectivo (no estaba previsto)</span>
    </label>
  );

  const novedad = (etiqueta) => (
    <label className="block space-y-1.5">
      <span className="text-sm font-bold">{etiqueta}</span>
      <textarea rows={3} value={b.novedad} onChange={(e) => cambiar({ novedad: e.target.value })} className={`${CAMPO} py-2`} maxLength={1000} />
    </label>
  );

  let titulo = '';
  let cuerpo = null;
  if (paso === 'resultado') {
    titulo = '¿Cómo salió la recolección?';
    cuerpo = (
      <div className="space-y-2" role="radiogroup">
        {RESULTADOS.map((o) => (
          <label key={o.id} className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer ${r === o.id ? 'border-[#6F2BCC] bg-[#6F2BCC]/5' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'}`}>
            <input type="radio" name="resultado" className="mt-1 w-5 h-5" checked={r === o.id} onChange={() => cambiar({ resultado: o.id, paso: 0 })} />
            <span><b className="block">{o.titulo}</b><span className="text-sm text-slate-500">{o.detalle}</span></span>
          </label>
        ))}
      </div>
    );
  } else if (paso === 'que' && r === 'completa') {
    titulo = 'Qué recogiste';
    cuerpo = (
      <>
        <Tubos matrices={it.matrices} />
        <p className="text-sm text-slate-500">Confirma que recogiste todas estas muestras.</p>
        {extraCobro}
      </>
    );
  } else if (paso === 'que' && r === 'parcial') {
    titulo = 'Qué recogiste';
    cuerpo = (
      <>
        <p className="text-sm text-slate-500">Desmarca lo que NO recogiste.</p>
        {it.matrices.map((m) => (
          <label key={m} className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
            <input
              type="checkbox"
              className="w-5 h-5"
              checked={b.sel.includes(String(m))}
              onChange={(e) => cambiar({ sel: e.target.checked ? [...b.sel, String(m)] : b.sel.filter((x) => x !== String(m)) })}
            />
            <ChipTubo nombre={m} />
          </label>
        ))}
        {extraCobro}
        {novedad('Novedad (qué pasó)')}
      </>
    );
  } else if (paso === 'que') {
    titulo = r === 'reasignar' ? 'Motivo de la reasignación' : 'Novedad';
    cuerpo = (
      <>
        {r === 'no_recolectada' && (
          <label className="block space-y-1.5">
            <span className="text-sm font-bold">Causal</span>
            {opcionesCausal.length ? (
              <select value={b.causal} onChange={(e) => cambiar({ causal: e.target.value })} className={CAMPO}>
                {opcionesCausal.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            ) : (
              <input type="text" value={b.causal} onChange={(e) => cambiar({ causal: e.target.value })} placeholder="Escribe la causal" className={CAMPO} />
            )}
          </label>
        )}
        {novedad(r === 'reasignar' ? 'Motivo' : 'Novedad')}
      </>
    );
  } else if (paso === 'cobro') {
    titulo = 'Cobro en efectivo';
    cuerpo = (
      <>
        <label className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
          <input type="checkbox" className="w-5 h-5" checked={b.cobro} onChange={(e) => cambiar({ cobro: e.target.checked })} />
          <span className="text-sm font-semibold">¿Cobraste en efectivo?</span>
        </label>
        {b.cobro && (
          <>
            <label className="block space-y-1.5">
              <span className="text-sm font-bold">Valor cobrado</span>
              <input type="number" inputMode="numeric" min="0" value={b.valor} onChange={(e) => cambiar({ valor: e.target.value })} className={CAMPO} />
              {it.cobrar && it.valor > 0 && <span className="text-xs text-slate-500">Valor previsto: {money(it.valor)}</span>}
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-bold">N.º de recibo</span>
              <input type="text" value={b.recibo} onChange={(e) => cambiar({ recibo: e.target.value })} className={CAMPO} />
            </label>
          </>
        )}
      </>
    );
  } else if (paso === 'foto') {
    titulo = 'Foto de evidencia';
    cuerpo = <CampoFoto titulo="Foto" opcional={!recoge(r)} foto={b.foto} onFoto={(foto) => cambiar({ foto })} />;
  } else {
    titulo = 'Revisa y confirma';
    const d = armarDatos(b);
    cuerpo = (
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-sm">
        <h3 className="text-lg font-black">{it.veterinaria}</h3>
        <p>🐾 {it.paciente}</p>
        <p className="font-bold">{TITULO_RESULTADO[r]}</p>
        {recoge(r) && <Tubos matrices={r === 'parcial' ? b.sel : it.matrices} />}
        {r !== 'completa' && d.novedad && <p>📝 {d.novedad}</p>}
        {d.causal && <p>Causal: {d.causal}</p>}
        {d.cobro_efectivo && <p>💵 Cobrado {money(d.valor_cobrado)} · Recibo {d.numero_recibo}</p>}
        <p>{b.foto ? `📷 Foto lista (${Math.round(b.foto.size / 1024)} KB)` : 'Sin foto'}</p>
      </div>
    );
  }

  return (
    <PantallaFormulario
      titulo={titulo}
      subtitulo={`Paso ${b.paso + 1} de ${pasos.length}`}
      progreso={Math.round(((b.paso + 1) / pasos.length) * 100)}
      onCancelar={cancelar}
      pie={(
        <>
          {b.paso > 0 && (
            <BotonGrande variante="secundario" className="flex-1" disabled={guardando} onClick={() => { setError(''); cambiar({ paso: b.paso - 1 }); }}>
              ← Atrás
            </BotonGrande>
          )}
          <BotonGrande className="flex-[2]" disabled={guardando} onClick={siguiente}>
            {guardando ? 'Guardando…' : ultimo ? 'Enviar recolección' : 'Siguiente →'}
          </BotonGrande>
        </>
      )}
    >
      <p className="text-sm text-slate-500 -mt-2">{it.veterinaria} · {it.paciente}</p>
      {cuerpo}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </PantallaFormulario>
  );
}
