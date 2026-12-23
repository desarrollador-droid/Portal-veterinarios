import React, { useState } from 'react';

const formatWhen = (iso) => {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return 'Sin fecha';
  return new Date(t).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
};

const formatDuration = (sec) => {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
};

/**
 * Audios de los dictados por voz del paciente (guardados en Cloudinary; el enlace también queda en Kea,
 * en la columna de adjuntos de PACIENTE). Cada uno se puede escuchar y ver su transcripción.
 */
export default function DictadosVozPaciente({ recordings }) {
  const [openId, setOpenId] = useState(null);
  const list = Array.isArray(recordings) ? recordings.filter((r) => r?.url) : [];

  return (
    <div className="mt-6">
      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-3">
        🎙️ Dictados por voz ({list.length})
      </span>
      {list.length === 0 ? (
        <div className="p-5 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-slate-200">
          Aún no hay audios de dictados por voz para este paciente.
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((rec) => {
            const open = openId === rec.id;
            const duration = formatDuration(rec.durationSec);
            return (
              <div key={rec.id} className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800">{rec.context || 'Dictado por voz'}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatWhen(rec.recordedAt)}
                      {duration ? ` · ${duration}` : ''}
                      {rec.recordedBy ? ` · ${rec.recordedBy}` : ''}
                    </div>
                  </div>
                  {rec.transcript && (
                    <button
                      type="button"
                      onClick={() => setOpenId(open ? null : rec.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#6F2BCC] border border-[#6F2BCC]/30 hover:bg-[#6F2BCC]/[0.06] cursor-pointer"
                    >
                      {open ? 'Ocultar transcripción' : 'Ver transcripción'}
                    </button>
                  )}
                </div>
                <audio controls preload="none" src={rec.url} className="mt-2 w-full h-9">
                  Tu navegador no puede reproducir este audio.
                </audio>
                {open && rec.transcript && (
                  <p className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {rec.transcript}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
