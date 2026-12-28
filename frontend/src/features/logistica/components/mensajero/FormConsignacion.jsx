import React, { useState } from 'react';
import { hoyLocal } from '../../utils/colaEnvios.js';
import { BotonGrande, CampoFoto, PantallaFormulario, Aviso, CAMPO, money } from './ui.jsx';

/** Comprobante de la consignación del efectivo cobrado */
export default function FormConsignacion({ it, bancos = [], onEnviar, onCancelar }) {
  const hoy = hoyLocal();
  const opcionesBanco = bancos.filter((b) => !String(b).startsWith('POR LLENAR'));
  const [d, setD] = useState({ fecha: hoy, valor: String(it.valorCobrado || it.valor || ''), referencia: '', banco: '' });
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const cambiar = (c) => setD((x) => ({ ...x, ...c }));

  const enviar = async () => {
    const datos = { fecha: d.fecha, valor: Number(d.valor), referencia: d.referencia.trim(), banco: d.banco };
    let msg = '';
    if (!datos.fecha) msg = 'Elige la fecha.';
    else if (datos.fecha > hoy) msg = 'La fecha no puede ser futura.';
    else if (!(datos.valor > 0)) msg = 'Escribe el valor.';
    else if (!datos.referencia) msg = 'Escribe la referencia.';
    else if (!datos.banco) msg = 'Elige el banco.';
    else if (!foto) msg = 'Falta la foto del comprobante.';
    if (msg) { setError(msg); return; }
    setGuardando(true);
    setError('');
    try {
      await onEnviar(datos, foto);
    } catch (err) {
      setError(err.message || 'No se pudo guardar el comprobante.');
      setGuardando(false);
    }
  };

  return (
    <PantallaFormulario
      titulo="Comprobante de consignación"
      subtitulo="Consignación"
      onCancelar={onCancelar}
      pie={<BotonGrande className="flex-1" disabled={guardando} onClick={enviar}>{guardando ? 'Guardando…' : 'Enviar comprobante'}</BotonGrande>}
    >
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm">
        <b>{it.veterinaria}</b>
        <p>Cobrado {money(it.valorCobrado || it.valor)} · Recibo {it.recibo || '—'}</p>
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">Fecha de la consignación</span>
        <input type="date" max={hoy} value={d.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} className={CAMPO} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">Valor consignado</span>
        <input type="number" inputMode="numeric" min="0" value={d.valor} onChange={(e) => cambiar({ valor: e.target.value })} className={CAMPO} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">Referencia</span>
        <input type="text" value={d.referencia} onChange={(e) => cambiar({ referencia: e.target.value })} className={CAMPO} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">Banco</span>
        {opcionesBanco.length ? (
          <select value={d.banco} onChange={(e) => cambiar({ banco: e.target.value })} className={CAMPO}>
            <option value="">Elegir…</option>
            {opcionesBanco.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        ) : (
          <input type="text" value={d.banco} onChange={(e) => cambiar({ banco: e.target.value })} placeholder="Nombre del banco" className={CAMPO} />
        )}
      </label>
      <CampoFoto titulo="Foto del comprobante" foto={foto} onFoto={setFoto} />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </PantallaFormulario>
  );
}
