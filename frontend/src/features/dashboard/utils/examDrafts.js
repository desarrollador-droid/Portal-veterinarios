// Borradores de solicitudes de examen: se guardan en el servidor, por veterinaria, paciente y
// tipo de examen (clínicas, qPCR o microbiota). Si el médico sale de la solicitud a medio llenar,
// puede retomarla después, desde cualquier computador, sin volver a llenar todo.
import { useEffect, useRef, useState } from 'react';
import axios from 'axios';

// ============================================================================
// REGISTRO DE CAMPOS DEL FORMULARIO
// Cada campo que debe ir al borrador se declara con useDraftState (igual que useState).
// El registro guarda su valor y su setter para poder tomar una "foto" del formulario
// y restaurarla al volver. Restaura en dos tiempos: al crear el estado y, después de los
// efectos de precarga del paciente, otra vez (useDraftRestoreEffect al final del componente).
// ============================================================================
export const createDraftRegistry = (initial = null) => ({ initial: initial || null, values: {}, setters: {} });

/** Sesión de borrador del componente. `registry` puede venir del padre para conservar los datos entre montajes. */
export function useDraftSession(registry = null, initial = null) {
  const localRef = useRef(null);
  if (!registry && !localRef.current) localRef.current = createDraftRegistry(initial);
  const reg = registry || localRef.current;
  const restoreRef = useRef(undefined);
  if (restoreRef.current === undefined) {
    const prior = { ...(reg.initial || {}), ...reg.values };
    restoreRef.current = Object.keys(prior).length ? prior : null;
  }
  return { reg, restore: restoreRef.current };
}

const hasOwn = (obj, key) => Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key);

/** Igual que useState, pero el campo queda registrado para el borrador. */
export function useDraftState(session, key, init) {
  const [value, setValue] = useState(() => {
    if (hasOwn(session.restore, key)) return session.restore[key];
    return typeof init === 'function' ? init() : init;
  });
  session.reg.values[key] = value;
  session.reg.setters[key] = setValue;
  return [value, setValue];
}

/** Va al final del componente: reaplica el borrador después de las precargas que corren al montar. */
export function useDraftRestoreEffect(session, afterRestore) {
  useEffect(() => {
    if (!session.restore) return;
    Object.entries(session.restore).forEach(([key, value]) => session.reg.setters[key]?.(value));
    afterRestore?.(session.restore);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

const STORAGE_PREFIX = 'vetlab.examDrafts.v1:';
export const EXAM_DRAFTS_EVENT = 'vetlab:exam-drafts-changed';

export const EXAM_DRAFT_CATEGORY_LABELS = {
  clinicas: 'Clínicas (laboratorio clínico)',
  qpcr: 'Biología molecular qPCR',
  microbiota: 'Microbiota gastrointestinal',
};

export const examDraftScope = (user, clinic) =>
  String(clinic?.id || user?.clinicId || user?.nit || 'general');

const draftKey = (patientId, category) => `${patientId}::${category}`;

// ============================================================================
// ALMACENAMIENTO: backend (/api/exam-drafts), para verlos desde cualquier computador.
// Si no hay conexión, el borrador queda pendiente en este navegador y se sube solo
// la próxima vez que se consulten los borradores.
// ============================================================================
const isLocalhost = typeof window !== 'undefined'
  && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const API_ROOT = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? import.meta.env.VITE_API_URL
  : (isLocalhost ? 'http://localhost:5000' : '');
const DRAFTS_URL = API_ROOT ? `${API_ROOT}/api/exam-drafts` : '';
const draftUrl = (patientId, category) => `${DRAFTS_URL}/${encodeURIComponent(patientId)}/${encodeURIComponent(category)}`;

// Pendientes de subir, en este navegador (misma llave que usaban los borradores locales: se migran solos)
const readPending = (scope) => {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + scope);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};
const writePending = (scope, data) => {
  try {
    if (Object.keys(data).length) window.localStorage.setItem(STORAGE_PREFIX + scope, JSON.stringify(data));
    else window.localStorage.removeItem(STORAGE_PREFIX + scope);
    return true;
  } catch {
    return false;
  }
};
const setPending = (scope, draft) => {
  const all = readPending(scope);
  all[draftKey(draft.patientId, draft.category)] = draft;
  return writePending(scope, all);
};
const dropPending = (scope, patientId, category) => {
  const all = readPending(scope);
  const key = draftKey(patientId, category);
  if (!all[key]) return;
  delete all[key];
  writePending(scope, all);
};

const notifyDraftsChanged = (scope) => {
  try {
    window.dispatchEvent(new CustomEvent(EXAM_DRAFTS_EVENT, { detail: { scope } }));
  } catch {
    /* sin eventos: la lista se actualiza al volver a abrir la ficha */
  }
};

const sortDrafts = (list) =>
  [...list].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

const draftBody = (draft) => ({
  patientName: draft.patientName || '',
  examType: draft.examType || 'nuevo',
  progressLabel: draft.progressLabel || '',
  summary: draft.summary || [],
  pendingFiles: draft.pendingFiles || [],
  snapshot: draft.snapshot || {},
  savedBy: draft.savedBy || '',
});

const putDraft = async (draft) => {
  const res = await axios.put(draftUrl(draft.patientId, draft.category), draftBody(draft));
  return res.data?.data || null;
};

/** Sube los borradores que quedaron pendientes en este navegador (si el servidor no tiene uno más nuevo). */
async function flushPending(scope, serverDrafts) {
  const pending = Object.values(readPending(scope));
  if (!pending.length || !DRAFTS_URL) return false;
  const serverByKey = new Map(serverDrafts.map((d) => [draftKey(d.patientId, d.category), d]));
  let changed = false;
  for (const draft of pending) {
    const server = serverByKey.get(draftKey(draft.patientId, draft.category));
    if (server && String(server.updatedAt || '') >= String(draft.updatedAt || '')) {
      dropPending(scope, draft.patientId, draft.category);
      continue;
    }
    try {
      await putDraft(draft);
      dropPending(scope, draft.patientId, draft.category);
      changed = true;
    } catch (err) {
      const status = err?.response?.status;
      // El servidor lo rechazó (paciente de otra veterinaria, borrador inválido): no se reintenta
      if (status && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
        dropPending(scope, draft.patientId, draft.category);
      }
    }
  }
  return changed;
}

/** Borradores de la veterinaria (o de un paciente). Incluye los pendientes de subir de este navegador. */
export async function fetchExamDrafts(scope, patientId = null) {
  const localOnly = () => sortDrafts(
    Object.values(readPending(scope)).filter((d) => d?.patientId && (!patientId || d.patientId === patientId))
  );
  if (!DRAFTS_URL) return localOnly();
  try {
    const params = patientId ? { patientId } : {};
    let list = (await axios.get(DRAFTS_URL, { params })).data?.data || [];
    if (await flushPending(scope, list)) {
      list = (await axios.get(DRAFTS_URL, { params })).data?.data || [];
    }
    // Lo que no se pudo subir todavía también se muestra
    const keys = new Set(list.map((d) => draftKey(d.patientId, d.category)));
    const stillPending = localOnly().filter((d) => !keys.has(draftKey(d.patientId, d.category)));
    return sortDrafts([...list, ...stillPending]);
  } catch {
    return localOnly();
  }
}

/**
 * Guarda (o reemplaza) el borrador del paciente para ese tipo de examen.
 * Devuelve 'server' si quedó en el servidor, 'local' si quedó pendiente en este navegador, o false.
 */
export async function saveExamDraft(scope, draft) {
  if (!draft?.patientId || !draft?.category) return false;
  const stamped = { ...draft, updatedAt: new Date().toISOString() };
  try {
    if (!DRAFTS_URL) throw new Error('sin servidor');
    await putDraft(stamped);
    dropPending(scope, draft.patientId, draft.category);
    notifyDraftsChanged(scope);
    return 'server';
  } catch (err) {
    const status = err?.response?.status;
    // Rechazo del servidor por el contenido: no tiene sentido guardarlo para reintentar
    if (status && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) return false;
    const ok = setPending(scope, stamped);
    notifyDraftsChanged(scope);
    return ok ? 'local' : false;
  }
}

/**
 * Al cerrar o recargar la pestaña no se puede esperar la respuesta: queda pendiente en este
 * navegador y además se intenta subir con keepalive (el navegador la termina de enviar).
 */
export function saveExamDraftOnUnload(scope, draft, token = '') {
  if (!draft?.patientId || !draft?.category) return;
  const stamped = { ...draft, updatedAt: new Date().toISOString() };
  setPending(scope, stamped);
  if (!DRAFTS_URL || !token) return;
  try {
    const body = JSON.stringify(draftBody(stamped));
    if (body.length > 60000) return; // keepalive admite ~64 KB; lo pendiente se sube en la próxima visita
    fetch(draftUrl(draft.patientId, draft.category), {
      method: 'PUT',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body,
    }).catch(() => {});
  } catch {
    /* queda pendiente en el navegador */
  }
}

export async function deleteExamDraft(scope, patientId, category) {
  dropPending(scope, patientId, category);
  try {
    if (DRAFTS_URL) await axios.delete(draftUrl(patientId, category));
  } catch {
    /* si falla, el servidor lo borra igual al enviar la orden o cuando vence */
  }
  notifyDraftsChanged(scope);
}

/** Lista de borradores que se actualiza sola al guardar o borrar uno y al volver a la pestaña. */
export function useExamDrafts(scope, patientId = null) {
  const [drafts, setDrafts] = useState([]);
  useEffect(() => {
    let alive = true;
    let seq = 0;
    const refresh = async () => {
      const mine = ++seq;
      const list = await fetchExamDrafts(scope, patientId);
      if (alive && mine === seq) setDrafts(list);
    };
    refresh();
    // Otro computador pudo guardar o enviar mientras tanto
    const onFocus = () => refresh();
    window.addEventListener(EXAM_DRAFTS_EVENT, refresh);
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.removeEventListener(EXAM_DRAFTS_EVENT, refresh);
      window.removeEventListener('focus', onFocus);
    };
  }, [scope, patientId]);
  return drafts;
}
export const formatDraftDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};
