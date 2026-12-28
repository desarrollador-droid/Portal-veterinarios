import React from 'react';
import { antiguedad, horaBogota } from '../../../admin/components/logistica/utils.js';
import { Tubos, BotonGrande, EnlaceGrande, money, urlComoLlegar, telefonoDe, whatsappDe } from './ui.jsx';

const ETIQUETA = 'px-2 py-0.5 rounded-full text-[11px] font-bold';

export default function TarjetaRecogida({ it, nueva = false, antiguedadCfg, onCompletar }) {
  const tel = telefonoDe(it);
  const ingreso = it.ingreso || it.programada || '';
  const ant = antiguedad(ingreso, it.fecha, antiguedadCfg);
  const colorAnt = { mint: 'bg-emerald-100 text-emerald-800', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800' }[ant.color];

  return (
    <article
      data-sol={it.sol}
      className={`rounded-3xl border p-4 space-y-3 bg-white dark:bg-slate-900 ${nueva ? 'ring-4 ring-emerald-400/60 border-emerald-400' : it.atrasada ? 'border-red-300 dark:border-red-800' : 'border-slate-200 dark:border-slate-800'}`}
    >
      <div className="flex flex-wrap gap-1.5">
        {nueva && <span className={`${ETIQUETA} bg-emerald-500 text-white`}>NUEVA</span>}
        {it.ordenParada && <span className={`${ETIQUETA} bg-[#6F2BCC] text-white`}>Parada #{it.ordenParada}</span>}
        {it.corte && <span className={`${ETIQUETA} bg-slate-100 dark:bg-slate-800`}>{it.corte}</span>}
        {it.atrasada && <span className={`${ETIQUETA} bg-red-100 text-red-800`}>Atrasada {it.fecha}</span>}
        {it.cobrar && <span className={`${ETIQUETA} bg-emerald-100 text-emerald-800`}>Cobrar {money(it.valor)}</span>}
      </div>
      <div>
        <h3 className="text-lg font-black leading-tight break-words">{it.veterinaria}</h3>
        <p className="mt-1 text-sm">📍 {it.direccion || 'Sin dirección'}</p>
        <p className="text-xs text-slate-500">{[it.zona, it.ciudad].filter(Boolean).join(' · ')}</p>
      </div>
      {ingreso && (
        <p className="text-sm flex flex-wrap items-center gap-1.5">
          🕒 Ingresó <b>{horaBogota(ingreso)}</b> · {ant.texto}
          {colorAnt && <span className={`${ETIQUETA} ${colorAnt}`}>{ant.color === 'mint' ? 'Nueva' : ant.texto}</span>}
        </p>
      )}
      <p className="text-sm">🐾 Paciente: <b>{it.paciente || '—'}</b> · <span className="text-xs text-slate-500">{it.sol}</span></p>
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/50 space-y-2">
        <p className="text-xs font-black uppercase tracking-wide text-slate-500">Qué recoger</p>
        <Tubos matrices={it.matrices} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <EnlaceGrande target="_blank" rel="noopener noreferrer" href={urlComoLlegar(it)}>🧭 Llegar</EnlaceGrande>
        {tel ? (
          <>
            <EnlaceGrande href={`tel:${tel}`}>📞 Llamar</EnlaceGrande>
            <EnlaceGrande target="_blank" rel="noopener noreferrer" href={whatsappDe(tel)}>💬 WhatsApp</EnlaceGrande>
          </>
        ) : <span className="col-span-2 self-center text-xs text-slate-400">Sin teléfono registrado</span>}
      </div>
      <BotonGrande className="w-full" onClick={() => onCompletar(it)}>Completar recolección</BotonGrande>
    </article>
  );
}
