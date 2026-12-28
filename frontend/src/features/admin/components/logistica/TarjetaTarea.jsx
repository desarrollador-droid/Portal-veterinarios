import React from 'react';
import { Badge, Button, formatMoney } from '../AdminUI.jsx';
import { FotoImg, ValidacionBadge } from './Fotos.jsx';
import { antiguedad, horaBogota, labelTipoFoto } from './utils.js';

const COLOR_ESTADO = { Programada: 'blue', Recolectada: 'purple' };
const ENLACE = 'px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800';

export default function TarjetaTarea({ t, mostrarMensajero, antiguedadCfg, fija, onReasignar, onQuitar, onFijar, onVerFoto }) {
  const tel = String(t.telefono || '').replace(/\D/g, '');
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([t.direccion, t.ciudad].filter(Boolean).join(', '))}`;
  const ingreso = t.ingreso || t.programada || '';
  const ant = antiguedad(ingreso, t.fecha, antiguedadCfg);
  const fotos = t.estado === 'Recolectada' || t.estado === 'Cerrada' ? (t.fotos || []) : [];

  return (
    <article className={`rounded-2xl border p-3 space-y-1.5 bg-white dark:bg-slate-900 text-sm ${t.atrasada ? 'border-red-300 dark:border-red-800' : 'border-slate-200 dark:border-slate-800'} ${t.estado === 'Cerrada' ? 'opacity-70' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-extrabold min-w-0 break-words">{t.veterinaria || 'Sin veterinaria'}</h4>
        <Badge color={COLOR_ESTADO[t.estado] || 'slate'}>{t.estado}</Badge>
      </div>
      {ingreso && (
        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
          <span>🕒 Ingresó <b>{horaBogota(ingreso)}</b> · {ant.texto}</span>
          {ant.color && <Badge color={ant.color}>{ant.color === 'mint' ? 'Nueva' : ant.texto}</Badge>}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {t.sin_asignar && <Badge color="amber">Sin asignar</Badge>}
        {t.atrasada && <Badge color="red">Atrasada ({t.fecha})</Badge>}
        {t.corte && <Badge>{t.corte}</Badge>}
        {t.cobrar && <Badge color="green">Cobrar {formatMoney(t.valor_cobro)}</Badge>}
      </div>
      {mostrarMensajero && <div>👤 <b>{t.mensajero || 'Sin asignar'}</b></div>}
      <div>📍 {t.direccion || 'Sin dirección'} <span className="text-xs text-slate-500">({[t.zona, t.ciudad].filter(Boolean).join(' · ')})</span></div>
      <div>🐾 {t.paciente || 'Sin paciente'} · <span className="text-xs text-slate-500">{t.sol || t.radicado || t.id} · {t.fecha}</span></div>
      {t.matrices?.length > 0 && <div>🧪 {t.matrices.join(', ')}</div>}

      {fotos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {fotos.map((f) => (
            <button key={f.id} type="button" onClick={() => onVerFoto(f, t)} className="flex items-center gap-2 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-left">
              <FotoImg id={f.id} alt={`Foto de ${labelTipoFoto(f.tipo)}`} className="w-12 h-12 rounded-lg object-cover" />
              <span className="space-y-0.5">
                <span className="block text-xs font-bold">{labelTipoFoto(f.tipo)}</span>
                <ValidacionBadge valor={f.validada} />
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 pt-1">
        {t.direccion && <a className={ENLACE} target="_blank" rel="noopener noreferrer" href={maps}>Maps</a>}
        {tel && (
          <>
            <a className={ENLACE} href={`tel:${tel}`}>Llamar</a>
            <a className={ENLACE} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${tel.length === 10 ? `57${tel}` : tel}`}>WhatsApp</a>
          </>
        )}
        {t.puede_reasignar && (
          <>
            <Button size="sm" onClick={() => onReasignar(t)}>Reasignar</Button>
            {!t.sin_asignar && <Button size="sm" variant="danger" onClick={() => onQuitar(t)}>Quitar</Button>}
            {t.instancia && (
              <Button size="sm" variant="secondary" title="Excluir del optimizador automático" onClick={() => onFijar(t, !fija)}>
                {fija ? '🔒 Fija' : '🔓 Fijar'}
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
