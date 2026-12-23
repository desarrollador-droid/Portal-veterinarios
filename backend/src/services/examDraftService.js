import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sanitizeRequestSummary } from '../utils/requestDetail.js';

/**
 * Borradores de solicitudes de examen del portal veterinario.
 *
 * Si el médico sale de una solicitud a medio llenar, el portal la guarda aquí para retomarla
 * desde cualquier computador. Hay uno por veterinaria, paciente y tipo de examen
 * (clínicas, qPCR o microbiota). Se guardan en data/exam_drafts.json (fuera de git: tiene
 * datos de pacientes) y se borran solos al enviar la orden o pasados DRAFT_TTL_DAYS días.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DRAFTS_FILE = path.resolve(__dirname, '../data/exam_drafts.json');

export const DRAFT_CATEGORIES = ['clinicas', 'qpcr', 'microbiota'];
const DRAFT_TTL_DAYS = 60;
const MAX_DRAFT_BYTES = 400 * 1024; // un borrador con todos los campos pesa unos pocos KB
const MAX_DRAFTS_PER_CLINIC = 500;

let store = null; // { [clinicId]: { [patientId::category]: draft } }

const httpError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const keyOf = (patientId, category) => `${patientId}::${category}`;
const cleanText = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function load() {
  if (store) return store;
  try {
    store = JSON.parse(fs.readFileSync(DRAFTS_FILE, 'utf-8').replace(/^\uFEFF/, '')) || {};
  } catch (_) {
    store = {};
  }
  return store;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(DRAFTS_FILE), { recursive: true });
    // Escritura atómica: si el proceso se cae a mitad, el archivo anterior queda intacto
    const tmp = `${DRAFTS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmp, DRAFTS_FILE);
  } catch (err) {
    console.warn('[Borradores] No se pudo guardar el archivo de borradores:', err.message);
    throw httpError('No se pudo guardar el borrador en el servidor.', 500);
  }
}

/** Quita los borradores vencidos de una veterinaria. Devuelve true si cambió algo. */
function pruneClinic(clinicId) {
  const drafts = load()[clinicId];
  if (!drafts) return false;
  const limit = Date.now() - DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000;
  let changed = false;
  Object.entries(drafts).forEach(([key, d]) => {
    if (!d?.updatedAt || new Date(d.updatedAt).getTime() < limit) {
      delete drafts[key];
      changed = true;
    }
  });
  return changed;
}

export const examDraftService = {
  list(clinicId, patientId = null) {
    const id = String(clinicId);
    if (pruneClinic(id)) persist();
    return Object.values(load()[id] || {})
      .filter((d) => !patientId || d.patientId === String(patientId))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  },

  /**
   * Crea o reemplaza el borrador de ese paciente y tipo de examen.
   * `author` = quién lo guardó (nombre del médico o de la veterinaria).
   */
  upsert(clinicId, patientId, category, data = {}, author = {}) {
    const id = String(clinicId);
    const pid = cleanText(patientId, 80);
    if (!pid) throw httpError('Falta el paciente del borrador.', 400);
    if (!DRAFT_CATEGORIES.includes(category)) throw httpError('Tipo de examen no válido para el borrador.', 400);
    if (!data.snapshot || typeof data.snapshot !== 'object' || Array.isArray(data.snapshot)) {
      throw httpError('El borrador no trae los datos de la solicitud.', 400);
    }
    const bytes = Buffer.byteLength(JSON.stringify(data.snapshot), 'utf-8');
    if (bytes > MAX_DRAFT_BYTES) throw httpError('El borrador es demasiado grande para guardarlo.', 413);

    const all = load();
    all[id] = all[id] || {};
    const key = keyOf(pid, category);
    const previous = all[id][key];
    if (!previous && Object.keys(all[id]).length >= MAX_DRAFTS_PER_CLINIC) {
      pruneClinic(id);
      if (Object.keys(all[id]).length >= MAX_DRAFTS_PER_CLINIC) {
        throw httpError('Tu veterinaria tiene demasiados borradores. Elimina algunos antes de guardar otro.', 409);
      }
    }

    const nowIso = new Date().toISOString();
    const draft = {
      patientId: pid,
      category,
      patientName: cleanText(data.patientName, 160),
      examType: data.examType === 'control' ? 'control' : 'nuevo',
      progressLabel: cleanText(data.progressLabel, 120),
      summary: sanitizeRequestSummary(data.summary),
      pendingFiles: (Array.isArray(data.pendingFiles) ? data.pendingFiles : []).map((f) => cleanText(f, 80)).filter(Boolean).slice(0, 10),
      snapshot: data.snapshot,
      savedBy: cleanText(author.name || data.savedBy, 160),
      savedByVetId: author.vetId ? String(author.vetId) : '',
      createdAt: previous?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    all[id][key] = draft;
    persist();
    return draft;
  },

  remove(clinicId, patientId, category) {
    const drafts = load()[String(clinicId)];
    const key = keyOf(String(patientId), category);
    if (!drafts?.[key]) return false;
    delete drafts[key];
    persist();
    return true;
  },
};
