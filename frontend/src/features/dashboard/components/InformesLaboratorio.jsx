import React, { useMemo, useState } from 'react';

/**
 * Informes qPCR emitidos por el laboratorio (Kea RESULTADO_AGENTE) para la veterinaria activa.
 * Los informes que el usuario aún no ha abierto se marcan como "Nuevo".
 */

const fmtDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fmtNum = (n, digits = 0) => (n == null ? '—' : Number(n).toLocaleString('es-CO', { maximumFractionDigits: digits }));

function ResultadoPill({ resultado }) {
  if (resultado === 'positivo') {
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#6F2BCC]/10 text-[#6F2BCC] dark:text-[#c9b0f5] border border-[#6F2BCC]/30">● Detectado</span>;
  }
  if (resultado === 'negativo') {
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">○ No detectado</span>;
  }
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">◌ Pendiente</span>;
}

function ConclusionText({ informe }) {
  if (informe.positivos > 0) return <span className="text-[#6F2BCC] dark:text-[#c9b0f5] font-bold">{informe.positivos} agente{informe.positivos === 1 ? '' : 's'} detectado{informe.positivos === 1 ? '' : 's'}</span>;
  if (informe.pendientes > 0) return <span className="text-amber-700 dark:text-amber-300 font-bold">{informe.pendientes} pendiente{informe.pendientes === 1 ? '' : 's'}</span>;
  return <span className="text-slate-600 dark:text-slate-300 font-bold">Sin agentes detectados</span>;
}

function ModalInformeLaboratorio({ informe, patient, onClose, onOpenPatient }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" onMouseDown={onClose}>
      <div
        className="bg-white dark:bg-[#140f2d] rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 dark:border-[#2b2052]"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Informe de la muestra ${informe.muestra || ''}`}
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-white/10 flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6F2BCC]">Informe qPCR · Laboratorio</div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {informe.pacienteNombre || informe.pacienteCodigo || 'Paciente sin identificar'}
              {informe.pacienteEspecie && <span className="text-slate-400 font-semibold text-sm"> · {informe.pacienteEspecie}</span>}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{informe.examen || 'Examen qPCR'}</p>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer" aria-label="Cerrar">✕</button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div><div className="text-[10px] font-bold uppercase text-slate-400">Muestra</div><div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">{informe.muestra || '—'}</div></div>
            <div><div className="text-[10px] font-bold uppercase text-slate-400">Solicitud</div><div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 break-all">{informe.solicitud || '—'}</div></div>
            <div><div className="text-[10px] font-bold uppercase text-slate-400">Fecha de solicitud</div><div className="font-semibold text-slate-800 dark:text-slate-100">{fmtDate(informe.fechaSolicitud)}</div></div>
            <div><div className="text-[10px] font-bold uppercase text-slate-400">Médico solicitante</div><div className="font-semibold text-slate-800 dark:text-slate-100">{informe.veterinario || 'Sin asignar'}</div></div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-white/5 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Agente</th>
                  <th className="px-4 py-2.5 font-bold">Resultado</th>
                  <th className="px-4 py-2.5 font-bold text-right">Ct</th>
                  <th className="px-4 py-2.5 font-bold text-right">Copias/µL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {informe.agentes.map((a) => (
                  <React.Fragment key={a.id ?? a.agente}>
                    <tr>
                      <td className="px-4 py-2.5 italic font-semibold text-slate-800 dark:text-slate-100">{a.agente}</td>
                      <td className="px-4 py-2.5"><ResultadoPill resultado={a.resultado} /></td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtNum(a.ct, 2)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtNum(a.copiasUl)}</td>
                    </tr>
                    {a.observaciones && (
                      <tr><td colSpan={4} className="px-4 pb-2.5 -mt-1 text-xs text-slate-500 dark:text-slate-400">Observación: {a.observaciones}</td></tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {informe.versionInforme && (
            <p className="text-xs text-slate-500 dark:text-slate-400">Versión del informe: <b>{informe.versionInforme}</b></p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ct: ciclo de cuantificación (a menor Ct, mayor carga del agente). Los agentes no detectados no reportan Ct ni copias.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 dark:border-white/10 flex justify-end gap-2">
          {patient && (
            <button type="button" onClick={() => onOpenPatient(patient)} className="px-4 py-2 rounded-xl font-bold text-xs text-[#6F2BCC] hover:bg-[#6F2BCC]/10 cursor-pointer">
              Ver ficha del paciente
            </button>
          )}
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl font-bold text-xs bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

export default function InformesLaboratorio({ labResults, patients = [], onSelectPatient }) {
  const [search, setSearch] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);
  const [selected, setSelected] = useState(null);

  const { informes = [], loading, error, reload, newCount = 0, isNew, markSeen, available } = labResults || {};

  const patientOf = (inf) => {
    const codes = [inf.pacienteId, inf.pacienteCodigo, String(inf.pacienteCodigo || '').replace(/^PAC-/i, '')]
      .filter(Boolean)
      .map((c) => String(c).toLowerCase());
    return patients.find((p) => codes.includes(String(p.id || '').toLowerCase())) || null;
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return informes.filter((i) => {
      if (onlyNew && !isNew?.(i)) return false;
      if (!q) return true;
      return [i.pacienteNombre, i.pacienteCodigo, i.muestra, i.solicitud, i.examen, i.veterinario, ...i.agentes.map((a) => a.agente)]
        .some((f) => String(f || '').toLowerCase().includes(q));
    });
  }, [informes, search, onlyNew, isNew]);

  if (!available) return null;

  const open = (inf) => {
    markSeen?.(inf);
    setSelected(inf);
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-[#150f28] border border-slate-200 dark:border-[#2f2257] shadow-sm overflow-hidden" aria-labelledby="informes-lab-titulo">
      <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h2 id="informes-lab-titulo" className="font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            Informes qPCR del laboratorio
            {newCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#e11d48] text-white">{newCount} nuevo{newCount === 1 ? '' : 's'}</span>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Resultados emitidos por On Site Diagnostic, por muestra y agente.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar paciente, muestra o agente…"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs w-56"
            aria-label="Buscar en los informes del laboratorio"
          />
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} className="accent-[#6F2BCC]" />
            Solo nuevos
          </label>
          <button
            type="button"
            onClick={() => reload?.(true)}
            disabled={loading}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Actualizando…' : '↻ Actualizar'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && informes.length === 0 ? (
        <p className="p-6 text-center text-xs text-slate-500">Consultando los resultados del laboratorio…</p>
      ) : rows.length === 0 ? (
        <p className="p-6 text-center text-xs text-slate-500">
          {informes.length === 0 ? 'Todavía no hay resultados emitidos para tu veterinaria.' : 'Ningún informe coincide con la búsqueda.'}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/5 max-h-[520px] overflow-y-auto">
          {rows.map((inf) => {
            const nuevo = isNew?.(inf);
            return (
              <li key={`${inf.solicitud}|${inf.muestra}`}>
                <button
                  type="button"
                  onClick={() => open(inf)}
                  className={`w-full text-left px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer ${nuevo ? 'bg-[#6F2BCC]/[0.04]' : ''}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${nuevo ? 'bg-[#e11d48]' : 'bg-transparent'}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm text-slate-900 dark:text-white ${nuevo ? 'font-extrabold' : 'font-semibold'}`}>
                        {inf.pacienteNombre || inf.pacienteCodigo || 'Paciente sin identificar'}
                      </span>
                      {inf.pacienteEspecie && <span className="text-xs text-slate-400">{inf.pacienteEspecie}</span>}
                      {nuevo && <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#e11d48] text-white">Nuevo</span>}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {inf.examen || 'Examen qPCR'} · <span className="font-mono">{inf.muestra}</span>
                    </div>
                  </div>
                  <div className="text-xs whitespace-nowrap"><ConclusionText informe={inf} /></div>
                  <div className="text-xs text-slate-400 whitespace-nowrap w-24 text-right">{fmtDate(inf.fechaSolicitud)}</div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <ModalInformeLaboratorio
          informe={selected}
          patient={patientOf(selected)}
          onClose={() => setSelected(null)}
          onOpenPatient={(p) => { setSelected(null); onSelectPatient?.(p); }}
        />
      )}
    </section>
  );
}
