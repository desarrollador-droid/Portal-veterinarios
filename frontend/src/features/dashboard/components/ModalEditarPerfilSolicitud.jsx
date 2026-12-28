import React, { useEffect, useMemo, useState } from 'react';
import { qpcrApi } from '../services/qpcrApi.js';
import { patientApi } from '../services/patientApi.js';
import { getOrderEditState, formatRemaining, LOGISTICS_PHONE_DISPLAY } from '../utils/orderEditWindow.js';
import { orderChangeCharges, canMakeAnotherChange, CHANGE_RULE_TEXT, MAX_EXTRAS_PER_PROFILE } from '../utils/agentChangePricing.js';

const profileCounts = (p) => ({
  replacements: p.agents.filter((a, i) => norm(a) !== norm(p.originalAgents[i])).length,
  added: p.extraAgents.length,
});
const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,;:()]/g, '').trim();
const money = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;

/** Arma el estado editable de un perfil a partir del catálogo y, si existe, de lo ya pedido. */
function toEditableProfile(cat, stored) {
  const originalAgents = Array.isArray(cat.agents) ? cat.agents : [];
  const storedCustom = Array.isArray(stored?.customAgents) && stored.customAgents.length === originalAgents.length
    ? stored.customAgents
    : null;
  return {
    id: cat.id,
    title: cat.title,
    originalAgents,
    agents: storedCustom ? [...storedCustom] : [...originalAgents],
    extraAgents: Array.isArray(stored?.extraAgents) ? [...stored.extraAgents] : [],
    samples: Array.isArray(cat.samples) ? cat.samples : [],
    price: Number(cat.basePrice ?? cat.price ?? 0) || 0,
  };
}

/**
 * Cambia el perfil y los agentes de una solicitud qPCR ya enviada, dentro de los primeros 20 minutos.
 * Solo toca perfil y agentes; el resto de la solicitud queda igual.
 */
export default function ModalEditarPerfilSolicitud({ patient, order, currentUser, onClose, onSaved }) {
  const [catalog, setCatalog] = useState([]);
  const [agentCatalog, setAgentCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null); // { profileId, idx, value }
  const [newExtra, setNewExtra] = useState({}); // { [profileId]: texto }
  const [addProfileId, setAddProfileId] = useState('');
  const [samplesConfirmed, setSamplesConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const editState = getOrderEditState(order, now);

  useEffect(() => {
    let active = true;
    Promise.all([
      qpcrApi.getProfiles({ species: patient?.species || 'Canino' }),
      qpcrApi.getAgents().catch(() => []),
    ]).then(([profiles, agents]) => {
      if (!active) return;
      const unique = [];
      (profiles || []).forEach((p) => { if (p?.id && !unique.some((u) => u.id === p.id)) unique.push(p); });
      setCatalog(unique);
      setAgentCatalog([...new Set((agents || []).map((a) => a?.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
      const initial = (order?.profiles || [])
        .map((stored) => {
          const cat = unique.find((c) => c.id === stored.id);
          return cat ? toEditableProfile(cat, stored) : null;
        })
        .filter(Boolean);
      setSelected(initial);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError('No se pudo cargar el catálogo de perfiles. Cierra y vuelve a intentar.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [patient?.species, order?.id]);

  // Al cambiar perfiles o agentes, las muestras pueden cambiar: se pide confirmar de nuevo
  useEffect(() => { setSamplesConfirmed(false); }, [selected]);

  const orderAgentKeys = useMemo(() => {
    const keys = new Set();
    selected.forEach((p) => [...p.agents, ...p.extraAgents].forEach((a) => keys.add(norm(a))));
    return keys;
  }, [selected]);

  const financials = useMemo(() => {
    const base = selected.reduce((s, p) => s + p.price, 0);
    const charges = orderChangeCharges(selected.map(profileCounts));
    return { ...charges, base, total: base + charges.knownCost };
  }, [selected]);

  // Regla por perfil: un cambio gratis y máximo dos adicionales
  const allowChange = (profileId, kind) => {
    const p = selected.find((x) => x.id === profileId);
    if (!p) return false;
    const { replacements, added } = profileCounts(p);
    if (canMakeAnotherChange(replacements, added, kind)) return true;
    setError(`${p.title}: ya usaste el cambio gratis y los ${MAX_EXTRAS_PER_PROFILE} adicionales permitidos para este perfil.`);
    return false;
  };

  const requiredSamples = useMemo(() => {
    const map = new Map();
    selected.forEach((p) => p.samples.forEach((s) => { if (s?.name && !map.has(s.name)) map.set(s.name, s.desc || ''); }));
    return [...map.entries()].map(([name, desc]) => ({ name, desc }));
  }, [selected]);

  const availableToAdd = catalog.filter((c) => !selected.some((s) => s.id === c.id));

  const updateProfile = (profileId, fn) => setSelected((prev) => prev.map((p) => (p.id === profileId ? fn(p) : p)));

  const isDuplicate = (name, ignore = null) => {
    const key = norm(name);
    if (!key) return false;
    return selected.some((p) => [...p.agents.map((a, i) => ({ a, slot: `${p.id}:${i}` })), ...p.extraAgents.map((a, i) => ({ a, slot: `${p.id}:x${i}` }))]
      .some(({ a, slot }) => slot !== ignore && norm(a) === key));
  };

  const confirmReplace = () => {
    if (!editing) return;
    const value = editing.value.replace(/\s+/g, ' ').trim();
    if (!value) { setEditing(null); return; }
    if (isDuplicate(value, `${editing.profileId}:${editing.idx}`)) {
      setError(`${value} ya está en la solicitud.`);
      return;
    }
    // Reemplazar una casilla ya reemplazada no suma otro cambio
    const p = selected.find((x) => x.id === editing.profileId);
    const slotAlreadyChanged = p && norm(p.agents[editing.idx]) !== norm(p.originalAgents[editing.idx]);
    const backToOriginal = p && norm(value) === norm(p.originalAgents[editing.idx]);
    if (!slotAlreadyChanged && !backToOriginal && !allowChange(editing.profileId, 'replace')) return;
    setError('');
    updateProfile(editing.profileId, (p) => ({ ...p, agents: p.agents.map((a, i) => (i === editing.idx ? value : a)) }));
    setEditing(null);
  };

  const undoReplace = (profileId, idx) => updateProfile(profileId, (p) => ({ ...p, agents: p.agents.map((a, i) => (i === idx ? p.originalAgents[i] : a)) }));

  const addExtra = (profileId) => {
    const value = String(newExtra[profileId] || '').replace(/\s+/g, ' ').trim();
    if (!value) return;
    if (isDuplicate(value)) { setError(`${value} ya está en la solicitud.`); return; }
    if (!allowChange(profileId, 'add')) return;
    setError('');
    updateProfile(profileId, (p) => ({ ...p, extraAgents: [...p.extraAgents, value] }));
    setNewExtra((prev) => ({ ...prev, [profileId]: '' }));
  };

  const removeExtra = (profileId, idx) => updateProfile(profileId, (p) => ({ ...p, extraAgents: p.extraAgents.filter((_, i) => i !== idx) }));

  const addProfile = () => {
    const cat = catalog.find((c) => c.id === addProfileId);
    if (!cat) return;
    setSelected((prev) => [...prev, toEditableProfile(cat, null)]);
    setAddProfileId('');
  };

  const removeProfile = (profileId) => setSelected((prev) => prev.filter((p) => p.id !== profileId));

  const handleSave = async () => {
    if (!editState.canEdit) return;
    if (selected.length === 0) { setError('Selecciona al menos un perfil.'); return; }
    if (!samplesConfirmed) { setError('Confirma que cuentas con las muestras que requiere la solicitud.'); return; }
    setSaving(true);
    setError('');
    try {
      const result = await patientApi.editExamOrder(patient.id, {
        orderId: order.id,
        profiles: selected.map((p) => ({ id: p.id, agents: p.agents, extraAgents: p.extraAgents })),
        samplesConfirmed: true,
        requestedBy: currentUser?.isVeterinarioAsociado ? currentUser.vetNombre : (currentUser?.director || currentUser?.nombre || ''),
      });
      onSaved?.(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto" onClick={onClose}>
      <div className="modal-paciente bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full min-w-0 shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden my-4" onClick={(e) => e.stopPropagation()}>
        <div className="bg-[#2B017C] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex flex-nowrap items-start sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold">Cambiar perfil y agentes</h3>
            <p className="text-xs text-purple-200 mt-0.5">{patient?.name} · {order?.examCode || order?.id}</p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {editState.canEdit && (
              <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-bold tabular-nums" title="Tiempo que queda para modificar la solicitud">
                ⏱ {formatRemaining(editState.remainingMs)}
              </span>
            )}
            <button type="button" onClick={onClose} className="text-white/70 hover:text-white text-2xl font-bold cursor-pointer" aria-label="Cerrar">×</button>
          </div>
        </div>

        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 max-h-[75vh] max-sm:max-h-[calc(100dvh-10rem)] overflow-y-auto overflow-x-hidden">
          {!editState.canEdit ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              Pasaron los 20 minutos para modificar esta solicitud. Si necesitas cancelarla, comunícate con logística al <strong>{LOGISTICS_PHONE_DISPLAY}</strong>.
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Cargando perfiles…</div>
          ) : (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Solo se modifican el perfil y los agentes; el resto de la solicitud queda igual. {CHANGE_RULE_TEXT}
              </p>

              {selected.length === 0 && (
                <div className="p-4 rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500">
                  Esta solicitud no tiene un perfil registrado en el portal. Elige el perfil abajo.
                </div>
              )}

              {selected.map((p) => (
                <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">{p.title}</p>
                      <p className="text-[11px] text-slate-500">{p.originalAgents.length} agentes del perfil</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProfile(p.id)}
                      disabled={selected.length === 1}
                      title={selected.length === 1 ? 'La solicitud necesita al menos un perfil' : 'Quitar este perfil'}
                      className="text-xs font-bold text-rose-600 hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
                    >
                      Quitar perfil
                    </button>
                  </div>

                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {p.agents.map((agent, idx) => {
                      const replaced = norm(agent) !== norm(p.originalAgents[idx]);
                      const isEditing = editing?.profileId === p.id && editing?.idx === idx;
                      return (
                        <li key={`${p.id}-${idx}`} className="py-2 flex items-center justify-between gap-2 sm:gap-3 text-xs">
                          {isEditing ? (
                            <div className="flex-1 min-w-0 flex max-sm:flex-wrap items-center gap-2">
                              <input
                                autoFocus
                                list="agentes-catalogo"
                                value={editing.value}
                                onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmReplace(); } if (e.key === 'Escape') setEditing(null); }}
                                placeholder="Escribe o elige el agente"
                                className="flex-1 min-w-0 max-sm:basis-full px-3 py-1.5 rounded-lg border border-[#6F2BCC] text-xs focus:outline-none focus:ring-2 focus:ring-[#6F2BCC]/40 dark:bg-slate-800"
                              />
                              <button type="button" onClick={confirmReplace} className="px-2.5 py-1.5 rounded-lg bg-[#6F2BCC] text-white font-bold cursor-pointer">Aplicar</button>
                              <button type="button" onClick={() => setEditing(null)} className="px-2 py-1.5 text-slate-500 font-semibold cursor-pointer">Cancelar</button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0">
                                <span className={`font-semibold ${replaced ? 'text-[#6F2BCC] dark:text-[#a78bfa]' : 'text-slate-800 dark:text-slate-200'}`}>{agent}</span>
                                {replaced && <span className="block text-[10px] text-slate-400">Reemplaza a {p.originalAgents[idx]}</span>}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {replaced && (
                                  <button type="button" onClick={() => undoReplace(p.id, idx)} className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer">Deshacer</button>
                                )}
                                <button type="button" onClick={() => setEditing({ profileId: p.id, idx, value: '' })} className="text-[11px] font-bold text-[#6F2BCC] dark:text-[#a78bfa] hover:underline cursor-pointer">Cambiar</button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {p.extraAgents.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Agentes agregados</p>
                      {p.extraAgents.map((a, i) => (
                        <div key={`${p.id}-x-${i}`} className="flex items-center justify-between text-xs py-1">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">+ {a}</span>
                          <button type="button" onClick={() => removeExtra(p.id, i)} className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer">Quitar</button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      list="agentes-catalogo"
                      value={newExtra[p.id] || ''}
                      onChange={(e) => setNewExtra((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addExtra(p.id); } }}
                      placeholder="Agregar un agente a este perfil"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#6F2BCC]/40 dark:bg-slate-800"
                    />
                    <button type="button" onClick={() => addExtra(p.id)} className="px-3 py-2 rounded-xl border border-[#6F2BCC] text-[#6F2BCC] dark:text-[#a78bfa] text-xs font-bold cursor-pointer">Agregar</button>
                  </div>
                </div>
              ))}

              <datalist id="agentes-catalogo">
                {agentCatalog.filter((a) => !orderAgentKeys.has(norm(a))).map((a) => <option key={a} value={a} />)}
              </datalist>

              {availableToAdd.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={addProfileId}
                    onChange={(e) => setAddProfileId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs dark:bg-slate-800"
                    aria-label="Perfil para agregar"
                  >
                    <option value="">{selected.length === 0 ? 'Elige el perfil…' : 'Agregar otro perfil…'}</option>
                    {availableToAdd.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <button type="button" onClick={addProfile} disabled={!addProfileId} className="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">Agregar perfil</button>
                </div>
              )}

              {selected.length > 0 && (
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between"><span className="text-slate-500">Perfiles</span><span className="font-semibold tabular-nums">{money(financials.base)}</span></div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">
                      Cambios de agente ({financials.replacements}) y agentes agregados ({financials.added})
                    </span>
                    <span className="font-semibold tabular-nums">{money(financials.knownCost)}</span>
                  </div>
                  {financials.items.map((it, i) => (it.replacements + it.added > 0 ? (
                    <div key={selected[i]?.id || i} className="flex justify-between gap-3 text-[11px] text-slate-500 pl-3">
                      <span>
                        {selected[i]?.title}: {it.free ? '1 cambio gratis' : 'sin cambio gratis usado'}
                        {it.extras > 0 ? ` · ${it.extras} adicional${it.extras > 1 ? 'es' : ''}` : ''}
                      </span>
                      <span className="tabular-nums">{it.netPending ? `${money(it.knownCost)} + valor neto` : money(it.knownCost)}</span>
                    </div>
                  ) : null))}
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 text-sm">
                    <span className="font-bold">Total</span>
                    <span className="font-extrabold tabular-nums">
                      {money(financials.total)}{financials.netPendingCount > 0 ? ' + valor neto' : ''}
                    </span>
                  </div>
                  {financials.netPendingCount > 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      El segundo adicional se cobra al valor neto del agente; el laboratorio confirma ese valor.
                    </p>
                  )}
                </div>
              )}

              {requiredSamples.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/20 dark:border-amber-900 p-4 space-y-2">
                  <p className="text-xs font-extrabold text-amber-900 dark:text-amber-300">Muestras que requiere la solicitud</p>
                  <ul className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5 list-disc pl-4">
                    {requiredSamples.map((s) => <li key={s.name}><strong>{s.name}</strong>{s.desc ? ` — ${s.desc}` : ''}</li>)}
                  </ul>
                  <label className="flex items-start gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200 cursor-pointer pt-1">
                    <input type="checkbox" checked={samplesConfirmed} onChange={(e) => setSamplesConfirmed(e.target.checked)} className="mt-0.5 accent-[#6F2BCC]" />
                    Confirmo que cuento con estas muestras para el nuevo perfil.
                  </label>
                </div>
              )}
            </>
          )}

          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}
        </div>

        <div className="px-3.5 sm:px-6 py-3 sm:py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 max-sm:[&>button]:flex-1">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">Cerrar</button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !editState.canEdit || selected.length === 0}
            className="px-4 py-2.5 rounded-xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  );
}
