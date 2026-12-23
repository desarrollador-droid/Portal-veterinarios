import React, { useMemo, useState } from 'react';
import { patientApi } from '../services/patientApi.js';
import { can, EXAM_PERMISSIONS } from '../utils/permissions.js';

const isPartial = (order) => String(order?.keaVisibleStatus || '').trim().toLowerCase() === 'parcial';

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Tipos de muestra de la solicitud original, para marcar cuáles faltan. */
function sampleOptionsOf(order) {
  const out = [];
  const add = (s) => {
    const clean = String(s || '').replace(/\s+/g, ' ').trim();
    if (clean && !out.some((x) => x.toLowerCase() === clean.toLowerCase())) out.push(clean);
  };
  (order?.profiles || []).forEach((p) => (p.samples || []).forEach((s) => add(typeof s === 'string' ? s : s?.name)));
  String(order?.sampleType || '').split(/,|\s\/\s|;/).forEach(add);
  return out.filter((s) => !/^hisopado \/ muestra biol/i.test(s));
}

function agentsOf(order) {
  const list = [];
  (order?.profiles || []).forEach((p) => [...(p.agents || []), ...(p.extraAgents || [])].forEach((a) => {
    const name = typeof a === 'string' ? a : a?.name;
    if (name && !list.includes(name)) list.push(name);
  }));
  if (list.length) return list;
  return String(order?.targets || '').split(/[\n;,]/).map((s) => s.trim()).filter(Boolean);
}

const statusTone = (status, cancelled) => {
  const s = String(status || '').toLowerCase();
  if (cancelled || s.includes('cancel')) return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900';
  if (s.includes('resultado')) return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900';
  if (s.includes('solicitud creada')) return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900';
  return 'bg-purple-50 text-[#6F2BCC] border-purple-200 dark:bg-purple-950/40 dark:text-purple-200 dark:border-purple-900';
};

/**
 * Recepción parcial: ofrece pedir la recolección de las muestras que faltan con el mismo examen
 * (la información de la solicitud original va fija) y muestra las recolecciones ya pedidas.
 */
export default function PanelMuestrasFaltantes({ patient, order, currentUser, onChanged }) {
  const [open, setOpen] = useState(false);
  const options = useMemo(() => sampleOptionsOf(order), [order]);
  const [selected, setSelected] = useState([]);
  const [other, setOther] = useState('');
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState(nowHHMM());
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!order || order.isCancelled) return null;
  const requests = Array.isArray(order.missingSampleRequests) ? order.missingSampleRequests : [];
  const partial = isPartial(order);
  if (!partial && requests.length === 0) return null;

  const allowed = can(currentUser, ...EXAM_PERMISSIONS);
  const pending = requests.find((r) => !r.isCancelled && /solicitud creada|orden creada/i.test(String(r.status || '')));
  const requestedBy = currentUser?.isVeterinarioAsociado ? currentUser.vetNombre : (currentUser?.director || currentUser?.nombre || '');
  const agents = agentsOf(order);
  const profileNames = (order.profiles || []).map((p) => p.title).filter(Boolean);

  const toggle = (s) => setSelected((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const openForm = () => {
    setSelected(options.length === 1 ? options : []);
    setOther('');
    setDate(todayIso());
    setTime(nowHHMM());
    setNotes('');
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    const samples = [...selected, ...other.split(',').map((s) => s.trim()).filter(Boolean)];
    if (samples.length === 0) { setError('Marca o escribe las muestras que faltan.'); return; }
    if (!date) { setError('Indica la fecha de toma de la muestra.'); return; }
    setBusy(true);
    setError('');
    try {
      const result = await patientApi.requestMissingSamples(patient.id, {
        orderId: order.solicitudCodigo || order.id,
        samples,
        notes: notes.trim(),
        sampleCollectionDate: date,
        sampleCollectionTime: time,
        requestedBy,
      });
      setOpen(false);
      onChanged?.(result?.patient, `Recolección de muestras faltantes solicitada (${result?.request?.codigo || ''}).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const ReadOnly = ({ label, children }) => (
    <div>
      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-purple-300">{label}</span>
      <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 break-words">{children || '—'}</span>
    </div>
  );

  return (
    <>
      <div className="mt-3 p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 space-y-3 text-xs">
        {partial && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
              <span className="text-base leading-none" aria-hidden="true">½</span>
              <p className="leading-relaxed">
                <strong>Recepción parcial:</strong> el laboratorio recibió solo parte de las muestras.
                {pending
                  ? ` Ya pediste la recolección de las faltantes (${pending.codigo}); logística pasará por ellas.`
                  : ' Puedes pedir que recojan las muestras que faltan para este mismo examen.'}
              </p>
            </div>
            {allowed && !pending && (
              <button
                type="button"
                onClick={openForm}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer sm:whitespace-nowrap max-sm:w-full max-sm:py-2.5"
              >
                🚚 Solicitar recolección<span className="max-sm:hidden"> de muestras faltantes</span>
              </button>
            )}
          </div>
        )}

        {requests.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">Recolecciones de muestras faltantes</p>
            {requests.map((r) => (
              <div key={r.codigo} className="flex flex-wrap items-center gap-2 bg-white/80 dark:bg-slate-900/50 rounded-lg px-3 py-2 border border-amber-100 dark:border-amber-900/60">
                <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{r.codigo}</span>
                <span className="text-slate-500 dark:text-slate-400">· {(r.samples || []).join(', ')}</span>
                <span className="text-slate-400">· {r.requestedAt}</span>
                <span className={`ml-auto px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusTone(r.status, r.isCancelled)}`}>
                  {r.isCancelled ? 'Cancelada' : (r.status || 'Solicitud creada')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" onClick={() => !busy && setOpen(false)}>
          <div
            className="modal-paciente bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full min-w-0 max-h-[92vh] max-sm:max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden shadow-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4 sm:space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Solicitar recolección de muestras faltantes</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Es el mismo examen de la solicitud original: logística recogerá solo las muestras que faltan y el laboratorio
                las une a la muestra que ya recibió. No se cobra un examen nuevo.
              </p>
            </div>

            {/* Información del examen original: fija */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span aria-hidden="true">🔒</span>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Datos de la solicitud original (no se modifican)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ReadOnly label="Paciente">{[patient?.name, patient?.lastName].filter(Boolean).join(' ')}{patient?.species ? ` · ${patient.species}` : ''}</ReadOnly>
                <ReadOnly label="Solicitud original">{order.solicitudCodigo || order.id}{order.keaCodigoMuestra ? ` · muestra ${order.keaCodigoMuestra}` : ''}</ReadOnly>
                <ReadOnly label="Examen">{profileNames.length ? profileNames.join(' + ') : order.testName}</ReadOnly>
                <ReadOnly label="Médico solicitante">{order.requestedBy || order.doctor}</ReadOnly>
                <ReadOnly label="Prioridad">{order.priority}</ReadOnly>
                <ReadOnly label="Fecha de la solicitud">{order.requestedAt}</ReadOnly>
              </div>
              {agents.length > 0 && (
                <ReadOnly label={`Agentes (${agents.length})`}>{agents.join(', ')}</ReadOnly>
              )}
            </div>

            {/* Lo único que se diligencia */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">¿Qué muestras faltan?</p>
              {options.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {options.map((s) => {
                    const on = selected.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggle(s)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          on
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                        }`}
                      >
                        {on ? '✓ ' : ''}{s}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                type="text"
                value={other}
                onChange={(e) => setOther(e.target.value)}
                maxLength={200}
                placeholder={options.length ? 'Otra muestra (opcional)' : 'Escribe las muestras que faltan, separadas por coma'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-amber-300 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Fecha de toma de la muestra
                <input
                  type="date"
                  value={date}
                  max={todayIso()}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-normal dark:bg-slate-800 dark:text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Hora de toma
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-normal dark:bg-slate-800 dark:text-white"
                />
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Observaciones para logística (opcional)
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Ej. La orina se tomará mañana en la mañana"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-normal focus:outline-none focus:ring-2 focus:ring-amber-300 dark:bg-slate-800 dark:text-white"
              />
            </label>

            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}

            <div className="flex justify-end gap-2 max-sm:[&>button]:flex-1">
              <button type="button" onClick={() => setOpen(false)} disabled={busy} className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                Volver
              </button>
              <button type="button" onClick={submit} disabled={busy} className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {busy ? 'Enviando…' : 'Solicitar recolección'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
