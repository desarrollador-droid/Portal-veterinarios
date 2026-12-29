import { patientsStore, PATIENT_STATUSES, calculateAgeFromBirthDate, savePatientsToDisk } from '../models/patientModel.js';
import { keaService } from './keaService.js';
import { clinicService } from './clinicService.js';
import { qpcrService } from './qpcrService.js';
import { realVetName } from '../utils/vetNames.js';
import { sanitizeRequestDetail } from '../utils/requestDetail.js';
import { profileChangeCharges } from '../utils/agentChangePricing.js';

export const PAUSE_DATABASE_CONNECTION = false;

let hasInitialKeaSyncCompleted = false;
let initialSyncPromise = null;
let lastPatientsKeaSyncTs = 0;
let patientsKeaSyncPromise = null;
const PATIENTS_KEA_SYNC_TTL_MS = 25 * 1000;
let lastSampleStatusSyncTs = 0;
let sampleStatusSyncPromise = null;
const SAMPLE_STATUS_SYNC_TTL_MS = 8 * 1000;

/**
 * Lista (una línea por archivo) de todos los adjuntos del paciente guardados en el servidor:
 * cuadro hemático, historia clínica, documentos clínicos y los adjuntos de cada orden.
 */
function buildPatientAttachmentsText(patient = {}) {
  const seen = new Set();
  const lines = [];
  const add = (label, ref) => {
    const url = ref?.url;
    if (!url || seen.has(url)) return;
    seen.add(url);
    lines.push(`${label}: ${ref.fileName || 'archivo'} — ${url}`);
  };
  const addExamAttachments = (source) => {
    add('Cuadro hemático', source?.cuadroHematico?.fileRef);
    add('Historia clínica', source?.historiaClinica?.fileRef);
  };
  addExamAttachments(patient);
  addExamAttachments(patient.medicalAdmission);
  for (const doc of patient.clinicalDocuments || []) {
    add(doc.documentTypeLabel || doc.title || 'Documento', doc.fileRef);
  }
  for (const exam of [...(patient.qpcrExams || []), ...(patient.clinicalExams || []), ...(patient.microbiotaExams || [])]) {
    addExamAttachments(exam);
  }
  for (const rec of patient.voiceRecordings || []) {
    const when = rec.recordedAt
      ? new Date(rec.recordedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' })
      : '';
    add(`Audio dictado por voz${when ? ` (${when})` : ''}${rec.context ? ` · ${rec.context}` : ''}`, rec);
  }
  return lines.join('\n');
}

/** Escribe en Kea (PACIENTE) la lista de adjuntos, sin bloquear la respuesta al usuario. */
function syncPatientAttachmentsToKea(patient) {
  if (!patient?.keaRecordId) return;
  const text = buildPatientAttachmentsText(patient);
  if (!text && !patient.keaAttachmentsSynced) return;
  if (text === patient.keaAttachmentsSynced) return;
  keaService
    .updatePatientAttachmentsInKea(patient.keaRecordId, text)
    .then((ok) => {
      if (ok) {
        patient.keaAttachmentsSynced = text;
        savePatientsToDisk();
      }
    })
    .catch((err) => console.warn(`[Kea Adjuntos] No se pudieron registrar los archivos del paciente ${patient.id}:`, err.message));
}

function formatKeaIsoDate(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr).split('T')[0];
    return `${d.toLocaleDateString('es-ES')} - ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  } catch (_) {
    return String(isoStr).split('T')[0];
  }
}

// ============================================================================
// VENTANA DE EDICIÓN / CANCELACIÓN DE SOLICITUDES qPCR
// Durante los primeros 20 minutos el médico puede cambiar el perfil y los agentes o cancelar la
// solicitud. Después (o si logística ya la movió de "Orden creada") solo logística puede cancelarla.
// ============================================================================
export const ORDER_EDIT_WINDOW_MS = 20 * 60 * 1000;
export const LOGISTICS_PHONE = String(process.env.LOGISTICA_TELEFONO || '3005143877').trim();

/** Sí / No / sin responder: true, false o null (acepta booleanos y "si"/"no") */
const triState = (v) => {
  if (typeof v === 'boolean') return v;
  const s = String(v ?? '').trim().toLowerCase();
  if (['si', 'sí', 'true', '1', 'yes'].includes(s)) return true;
  if (['no', 'false', '0'].includes(s)) return false;
  return null;
};

const normText = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const isOrderCreatedStatus = (estado) => !estado || normText(estado) === 'orden creada';

function logisticsLockedMessage() {
  return `Esta solicitud ya no se puede modificar. Si necesitas cancelarla, comunícate con logística al ${LOGISTICS_PHONE}.`;
}

function orderCreatedMs(order) {
  const t = Date.parse(order?.createdAtIso || '');
  return Number.isFinite(t) ? t : null;
}

/**
 * Estado de la ventana de edición de una orden: si se puede editar (perfil/agentes) o cancelar,
 * cuándo vence y, si no se puede, por qué. Solo aplica a solicitudes qPCR.
 */
export function getOrderEditState(order, now = Date.now()) {
  const base = { canEdit: false, canCancel: false, expiresAt: null, remainingMs: 0, reason: '', logisticsPhone: LOGISTICS_PHONE };
  if (!order || order.requestCategory !== 'qpcr') return { ...base, reason: 'not_qpcr' };
  if (order.isCancelled) return { ...base, reason: 'cancelled' };
  const created = orderCreatedMs(order);
  if (created === null) return { ...base, reason: 'expired' };
  const expiresAt = created + ORDER_EDIT_WINDOW_MS;
  if (now >= expiresAt) return { ...base, expiresAt: new Date(expiresAt).toISOString(), reason: 'expired' };
  if ((order.currentStep || 0) > 0 || !isOrderCreatedStatus(order.keaEstado)) {
    return { ...base, expiresAt: new Date(expiresAt).toISOString(), reason: 'in_logistics' };
  }
  return {
    ...base,
    canCancel: true,
    // Las órdenes de control no tienen perfil: se pueden cancelar, pero no cambiar de perfil
    canEdit: order.examType !== 'control',
    expiresAt: new Date(expiresAt).toISOString(),
    remainingMs: expiresAt - now,
  };
}

function httpError(message, statusCode, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

const bogotaStamp = () => new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
const appendNote = (prev, note) => [String(prev || '').trim(), note].filter(Boolean).join(' | ');
const cleanAgent = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 140);

/**
 * Signos vitales guardados en SOLICITUD_MUESTRA (Kea), tomados al solicitar el examen.
 * Columnas esperadas (con alias por si el flujo de Kea las nombra distinto).
 */
const KEA_VITAL_COLUMNS = {
  temperature: ['TEMPERATURA'],
  heartRate: ['FRECUENCIA_CARDIACA', 'FREC_CARDIACA'],
  respiratoryRate: ['FRECUENCIA_RESPIRATORIA', 'FREC_RESPIRATORIA'],
  mucosa: ['MUCOSAS', 'ESTADO_MUCOSAS', 'COLOR_MUCOSAS'],
  capillaryRefillTime: ['TLLC', 'TLLC_SEGUNDOS'],
};
const KEA_VITAL_UNITS = { temperature: '°C', heartRate: 'bpm', respiratoryRate: 'rpm' };

const realVitalValue = (v) => {
  const s = String(v ?? '').trim();
  return s && !/^no registrad/i.test(s) && s.toUpperCase() !== 'N/A' ? s : '';
};

/** { temperature, heartRate, ... } con unidades, o null si la solicitud no trae signos vitales */
function vitalSignsFromKeaSolicitud(sol) {
  if (!sol) return null;
  const out = {};
  for (const [key, cols] of Object.entries(KEA_VITAL_COLUMNS)) {
    const raw = cols.map((c) => realVitalValue(sol[c])).find(Boolean) || '';
    if (!raw) continue;
    const unit = KEA_VITAL_UNITS[key];
    // Solo número → se agrega la unidad; si Kea ya la trae, se respeta
    out[key] = unit && /^\d+([.,]\d+)?$/.test(raw) ? `${raw.replace(',', '.')} ${unit}` : raw;
  }
  return Object.keys(out).length ? out : null;
}

/** Marca de tiempo (ms) de la última actualización local de signos vitales */
const localVitalsUpdatedMs = (patient) => {
  const t = Date.parse(patient?.healthMetrics?.vitalSignsUpdatedAt || '');
  return Number.isFinite(t) ? t : 0;
};

/** Códigos con los que se puede identificar una orden (incluye el provisional que tuvo antes del de Kea). */
const orderCodes = (o) => [o?.id, o?.examCode, o?.solicitudCodigo, o?.orderId, o?.portalCode]
  .map((c) => String(c || '').trim())
  .filter(Boolean);
const orderHasCode = (o, code) => Boolean(o && code && orderCodes(o).includes(String(code).trim()));

const isQpcrOrder = (o) => {
  const cat = String(o?.requestCategory || '').toLowerCase();
  if (cat) return cat === 'qpcr';
  return !/^(CLN|MIC)-/i.test(String(o?.examCode || o?.id || ''));
};

/**
 * Orden qPCR cuyo código no está en Kea (provisional, o el flujo de Kea asignó otro CODIGO):
 * busca la solicitud del mismo paciente creada en Kea alrededor de la hora de la orden y que no
 * pertenezca ya a otra orden del paciente. Sin hora de creación confiable no se adivina.
 */
function findKeaSolicitudForOrder(patient, order, solicitudesByPatient, byCode) {
  if (!patient?.id || !isQpcrOrder(order)) return null;
  // Si Kea nunca recibió la solicitud no hay registro que buscar (evita tomar otra solicitud del paciente)
  if (!order.workflowStarted && !order.keaRecordId) return null;
  const created = orderCreatedMs(order);
  if (created === null) return null;
  const candidates = solicitudesByPatient.get(String(patient.id).trim()) || [];
  if (!candidates.length) return null;

  const own = new Set(orderCodes(order));
  const claimed = new Set();
  const holders = [patient.activeExamOrder, ...(Array.isArray(patient.qpcrExams) ? patient.qpcrExams : [])];
  for (const h of holders) {
    if (!h) continue;
    const codes = orderCodes(h);
    const isSameOrder = codes.some((c) => own.has(c));
    if (!isSameOrder) codes.forEach((c) => claimed.add(c));
    for (const req of h.missingSampleRequests || []) if (req?.codigo) claimed.add(String(req.codigo).trim());
  }

  let best = null;
  for (const sol of candidates) {
    const code = String(sol.CODIGO || '').trim();
    if (!code || claimed.has(code) || !byCode.has(code)) continue;
    const t = Date.parse(sol.FECHA_CREACION || '');
    if (!Number.isFinite(t) || t < created - 2 * 60 * 1000 || t > created + 15 * 60 * 1000) continue;
    const diff = Math.abs(t - created);
    if (!best || diff < best.diff) best = { sol, diff };
  }
  return best?.sol || null;
}

/**
 * Deja el CODIGO de Kea como código visible de la orden (id, examCode, solicitudCodigo) y actualiza las
 * referencias del paciente que usaban el código anterior. Devuelve true si cambió algo.
 */
function adoptKeaSolicitudCode(patient, order, keaCode) {
  const code = String(keaCode || '').trim();
  if (!order || !code) return false;
  if (order.id === code && order.examCode === code && order.solicitudCodigo === code && !order.keaCodigoPendiente) return false;

  const oldCodes = new Set(orderCodes(order).filter((c) => c !== code));
  if (!order.portalCode) {
    const previous = [order.examCode, order.id].map((c) => String(c || '').trim()).find((c) => c && c !== code);
    if (previous) order.portalCode = previous;
  }
  order.id = code;
  order.examCode = code;
  order.solicitudCodigo = code;
  order.keaCodigoPendiente = false;

  if (oldCodes.size) {
    for (const ex of Array.isArray(patient.qpcrExams) ? patient.qpcrExams : []) {
      if (ex === order || !orderCodes(ex).some((c) => oldCodes.has(c))) continue;
      if (!ex.portalCode) {
        const previous = [ex.examCode, ex.id].map((c) => String(c || '').trim()).find((c) => c && c !== code);
        if (previous) ex.portalCode = previous;
      }
      ex.id = code;
      ex.examCode = code;
      ex.solicitudCodigo = code;
      if (ex.orderId && oldCodes.has(String(ex.orderId).trim())) ex.orderId = code;
      ex.keaCodigoPendiente = false;
    }
    for (const h of patient.healthMetrics?.vitalSignsHistory || []) {
      if (h?.examCode && oldCodes.has(String(h.examCode).trim())) h.examCode = code;
    }
  }
  console.log(`[Kea Status Sync] ${patient.id}: código de la orden ${[...oldCodes].join(' / ') || '(sin código)'} → ${code} (CODIGO en Kea).`);
  return true;
}

export const orderCodeSync = { findKeaSolicitudForOrder, adoptKeaSolicitudCode, orderHasCode };
export const attachmentsInternals = { buildPatientAttachmentsText };

/** Busca en Kea (SOLICITUD_MUESTRA) el registro de la orden por su código. */
async function findKeaSolicitudRecord(order) {
  const codigo = order?.solicitudCodigo;
  if (!codigo) return null;
  const records = await keaService.fetchSolicitudesMuestraFromKea();
  return (records || []).find((r) => r.CODIGO === codigo) || null;
}

/**
 * Ubica la orden activa del paciente y verifica que todavía esté dentro de la ventana de edición,
 * también contra el estado actual en Kea (logística pudo haberla movido).
 * Devuelve { patient, order, keaRecord }.
 */
async function loadEditableOrder(patientId, orderId, action) {
  const patient = patientsStore.find((p) => p.id === patientId);
  if (!patient) throw httpError('Paciente no encontrado', 404);
  const order = patient.activeExamOrder;
  // Se acepta también el código provisional que la orden tuvo antes de recibir el CODIGO de Kea
  if (!order || (orderId && !orderHasCode(order, orderId))) {
    throw httpError('La solicitud ya no es la orden activa de este paciente. Actualiza la ficha.', 409);
  }

  const state = getOrderEditState(order);
  const allowed = action === 'edit' ? state.canEdit : state.canCancel;
  if (!allowed) {
    if (state.reason === 'cancelled') throw httpError('La solicitud ya está cancelada.', 409);
    if (state.reason === 'not_qpcr') throw httpError('Solo las solicitudes qPCR se pueden editar o cancelar desde el portal.', 400);
    if (action === 'edit' && order.examType === 'control' && state.canCancel) {
      throw httpError('Las órdenes de control no tienen perfil para cambiar; solo se pueden cancelar.', 400);
    }
    throw httpError(logisticsLockedMessage(), 403, { code: 'EDIT_WINDOW_CLOSED' });
  }

  // Solo se busca en Kea si la solicitud llegó a registrarse allí (flujo iniciado o registro creado).
  // Si Kea la rechazó al crearla, existe solo en el portal y se modifica solo aquí.
  const reachedKea = Boolean(order.solicitudCodigo && (order.workflowStarted || order.keaRecordId));
  let keaRecord = null;
  if (reachedKea) {
    keaRecord = await findKeaSolicitudRecord(order);
    if (!keaRecord) {
      throw httpError('La solicitud todavía no aparece en la base de datos del laboratorio. Intenta de nuevo en un minuto.', 409);
    }
    if (!isOrderCreatedStatus(keaRecord.ESTADO)) {
      throw httpError(logisticsLockedMessage(), 403, { code: 'EDIT_WINDOW_CLOSED' });
    }
  }
  return { patient, order, keaRecord };
}

/**
 * Fecha de llegada de la muestra al laboratorio: FECHA_INGRESO_LAB trae solo el día (a las 00:00)
 * y la hora va aparte en HORA_LLEGADA_LAB. Se toma el día del texto para no correrlo por zona horaria.
 * Devuelve null mientras Kea no tenga la fecha.
 */
function formatIngresoLab(solRec) {
  const raw = String(solRec?.FECHA_INGRESO_LAB || '').trim();
  if (!raw) return null;
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const day = m ? `${Number(m[3])}/${Number(m[2])}/${m[1]}` : formatKeaIsoDate(raw).split(' - ')[0];
  const hora = String(solRec?.HORA_LLEGADA_LAB || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return hora ? `${day} - ${hora[1].padStart(2, '0')}:${hora[2]}` : day;
}

/**
 * Línea de tiempo de 4 pasos. "Parcial" (recepción incompleta: llegó solo parte de las muestras)
 * no es un paso propio: es una variante de "Muestra recibida". Se marca en ese paso con
 * partial = 'current' mientras dure y 'past' cuando la muestra se completó y siguió avanzando.
 */
function buildOrderStepsFromStatus(existingSteps, currentStep, solRec, isCancelled = false, visibleLabel = '', hadPartialReception = false) {
  const createdDate = solRec?.FECHA_CREACION ? formatKeaIsoDate(solRec.FECHA_CREACION) : (existingSteps?.[0]?.date || 'Reciente');
  const receivedDate = formatIngresoLab(solRec);
  const existingFour = Array.isArray(existingSteps) && existingSteps.length === 4 ? existingSteps : null;
  const baseSteps = [
    { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: existingFour?.[0]?.date || existingSteps?.[0]?.date || createdDate },
    { label: 'Muestra recibida', desc: 'Recepción y código de barras en laboratorio', date: existingFour?.[1]?.date || existingSteps?.[1]?.date || 'Pendiente' },
    { label: 'En análisis qPCR', desc: 'Extracción de ácidos nucleicos y amplificación en termociclador', date: existingFour?.[2]?.date || existingSteps?.[2]?.date || 'Pendiente' },
    { label: 'Resultado enviado', desc: 'Informe emitido y disponible para descarga', date: existingFour?.[3]?.date || existingSteps?.[4]?.date || 'Pendiente' },
  ];

  const isPartial = String(visibleLabel || '').toLowerCase() === 'parcial';
  const partialMark = isPartial ? 'current' : (hadPartialReception && currentStep >= 1 ? 'past' : null);

  return baseSteps.map((st, idx) => {
    const completed = !isCancelled && idx <= currentStep;
    let stepDate = st.date;
    if (idx === 0) {
      stepDate = st.date && st.date !== 'Pendiente' ? st.date : createdDate;
    } else if (idx === 1 && completed) {
      stepDate = receivedDate || (st.date && st.date !== 'Pendiente' ? st.date : 'Confirmado');
    } else if (completed) {
      stepDate = st.date && st.date !== 'Pendiente' ? st.date : 'Completado';
    } else {
      stepDate = 'Pendiente';
    }
    const step = { ...st, date: stepDate, completed };
    delete step.partial;
    if (idx === 1 && partialMark) {
      step.partial = partialMark;
      step.desc = partialMark === 'current'
        ? 'Llegó parte de la muestra; el laboratorio espera el resto'
        : 'Recepción parcial: la muestra se completó después';
    } else if (idx === 1) {
      step.desc = 'Recepción y código de barras en laboratorio';
    }
    return step;
  });
}

/**
 * Un pre-registro "pendiente por atención" al que ya se le solicitó un examen (no cancelado)
 * ya fue atendido: pasa a "activo". requestNewExam lo hace al crear la solicitud; esto cubre
 * a los que la tenían desde antes de esa regla o la recibieron por otra vía (p. ej. Kea).
 * Devuelve cuántos pacientes cambió.
 */
function promoteAttendedIntakes() {
  let changed = 0;
  for (const p of patientsStore) {
    if (String(p.status || '').toLowerCase() !== 'pendiente por atención') continue;
    const order = p.activeExamOrder && !p.activeExamOrder.isCancelled ? p.activeExamOrder : null;
    const exam = [...(p.qpcrExams || []), ...(p.clinicalExams || []), ...(p.microbiotaExams || [])]
      .find((e) => !/cancel/i.test(String(e?.status || '')));
    if (!order && !exam) continue;
    p.status = 'activo';
    if (p.intake) {
      p.intake = {
        ...p.intake,
        attendedAt: p.intake.attendedAt || order?.createdAtIso || new Date().toISOString(),
        attendedBy: p.intake.attendedBy || order?.requestedBy || exam?.requestedBy || null,
        attendedVia: p.intake.attendedVia || 'solicitud_examen',
      };
    }
    changed++;
  }
  return changed;
}

function cleanNumber(val) {
  if (!val) return '';
  return String(val).replace(/[^0-9]/g, '').trim();
}

/**
 * Determina con precisión si un paciente pertenece a la clínica o médico actual
 */
export function isPatientAssociatedWithClinic(patient, targetNit, targetClinicId) {
  if (!targetNit && !targetClinicId) return true;

  // Soporte para clínica Animal Health IPS (clínica principal por defecto)
  // que utiliza el conjunto de pacientes de demostración y pruebas (NIT 900000001 o ID cli-001)
  const isDefaultClinic = targetNit === '900845129' || targetClinicId === 'clinica-animal-health';
  const isDemoPatient = cleanNumber(patient.clinicNit) === '900000001' || cleanNumber(patient.nit) === '900000001' || patient.clinicId === 'cli-001';

  if (isDefaultClinic && isDemoPatient) return true;

  // 1. Coincidencia por NIT o código de sede / consecutivo NIT
  if (targetNit) {
    const pClinicNit = cleanNumber(patient.clinicNit);
    if (pClinicNit && pClinicNit === targetNit) return true;

    const pNit = cleanNumber(patient.nit);
    if (pNit && pNit === targetNit) return true;

    if (patient.codigoSedeNit) {
      const pSedeNit = cleanNumber(patient.codigoSedeNit);
      if (pSedeNit && pSedeNit === targetNit) return true;
    }

    if (patient.veterinaria) {
      const pVet = cleanNumber(patient.veterinaria);
      if (pVet && pVet === targetNit) return true;
    }
  }

  // 2. Coincidencia por ID de la clínica
  if (targetClinicId) {
    const pClinicId = patient.clinicId ? String(patient.clinicId).toLowerCase().trim() : '';
    if (pClinicId && pClinicId === targetClinicId) return true;

    if (patient.keaClinicId && String(patient.keaClinicId).toLowerCase().trim() === targetClinicId) return true;
  }

  return false;
}

export const patientService = {
  async getDashboardStats({ sedeId, clinicId, nit, clinicNit } = {}) {
    if (!hasInitialKeaSyncCompleted) {
      if (!initialSyncPromise) {
        initialSyncPromise = this.syncPatientsWithKea().catch((err) => {
          console.warn('[Kea DB] Error en sync inicial de pacientes:', err.message);
        }).finally(() => {
          hasInitialKeaSyncCompleted = true;
        });
      }
      await initialSyncPromise;
    } else if (!PAUSE_DATABASE_CONNECTION) {
      await Promise.all([
        this.syncPatientsWithKeaIfStale(),
        this.syncSampleStatusesWithKea(),
      ]);
    }

    // Pre-registros que ya tienen examen solicitado: ya fueron atendidos
    if (promoteAttendedIntakes() > 0) savePatientsToDisk();

    let list = patientsStore;

    let targetNit = cleanNumber(nit || clinicNit);
    let targetClinicId = clinicId ? String(clinicId).trim().toLowerCase() : '';

    if (!targetNit && !targetClinicId) {
      try {
        const active = clinicService.getActiveClinic();
        if (active) {
          targetNit = cleanNumber(active.nit || active.cedula);
          targetClinicId = active.id ? String(active.id).trim().toLowerCase() : '';
        }
      } catch (_) {}
    }

    if (!PAUSE_DATABASE_CONNECTION && (targetNit || targetClinicId)) {
      list = list.filter((p) => isPatientAssociatedWithClinic(p, targetNit, targetClinicId));
    }

    if (sedeId && sedeId !== 'all' && sedeId !== 'Todas') {
      list = list.filter((p) => p.sedeId === sedeId);
    }

    const activePatients = list.filter((p) => p.status === 'activo').length;
    const isOrderCompleted = (order) => {
      if (!order || order.isCancelled) return false;
      const lastIdx = Array.isArray(order.steps) && order.steps.length > 0 ? order.steps.length - 1 : 3;
      const vis = String(order.keaVisibleStatus || '').toLowerCase();
      return order.currentStep >= lastIdx || vis === 'resultado enviado';
    };
    const ordersInProgress = list.filter(
      (p) => p.activeExamOrder && !p.activeExamOrder.isCancelled && !isOrderCompleted(p.activeExamOrder)
    ).length;
    const resultsReady = list.filter((p) =>
      isOrderCompleted(p.activeExamOrder) ||
      (p.qpcrExams && p.qpcrExams.some((ex) => {
        const s = String(ex.status || '').toLowerCase();
        return s.includes('emitido') || s.includes('enviado') || s.includes('complet');
      })) ||
      (p.clinicalExams && p.clinicalExams.length > 0)
    ).length;
    const hospitalized = list.filter((p) => p.status === 'internado' || p.status === 'critico').length;

    return {
      activePatients,
      ordersInProgress,
      resultsReady,
      hospitalized,
    };
  },

  async getPatients(filters = {}) {
    if (!hasInitialKeaSyncCompleted) {
      if (!initialSyncPromise) {
        initialSyncPromise = this.syncPatientsWithKea().catch((err) => {
          console.warn('[Kea DB] Error en sync inicial de pacientes:', err.message);
        }).finally(() => {
          hasInitialKeaSyncCompleted = true;
        });
      }
      await initialSyncPromise;
    } else if (!PAUSE_DATABASE_CONNECTION) {
      await Promise.all([
        this.syncPatientsWithKeaIfStale(),
        this.syncSampleStatusesWithKea(),
      ]);
    }

    // Pre-registros que ya tienen examen solicitado: ya fueron atendidos
    if (promoteAttendedIntakes() > 0) savePatientsToDisk();

    const { search, species, breed, sampleStatus, sedeId, clinicId, nit, clinicNit } = filters;

    let targetNit = cleanNumber(nit || clinicNit);
    let targetClinicId = clinicId ? String(clinicId).trim().toLowerCase() : '';

    if (!targetNit && !targetClinicId) {
      try {
        const active = clinicService.getActiveClinic();
        if (active) {
          targetNit = cleanNumber(active.nit || active.cedula);
          targetClinicId = active.id ? String(active.id).trim().toLowerCase() : '';
        }
      } catch (_) {}
    }

    let result = patientsStore.map((p) => ({
      ...p,
      age: calculateAgeFromBirthDate(p.birthDate),
    }));

    if (!PAUSE_DATABASE_CONNECTION && (targetNit || targetClinicId)) {
      result = result.filter((p) => isPatientAssociatedWithClinic(p, targetNit, targetClinicId));
    }

    if (sedeId && sedeId !== 'all' && sedeId !== 'Todas') {
      result = result.filter((p) => p.sedeId === sedeId);
    }

    if (search && search.trim() !== '') {
      const term = search.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          (p.lastName && p.lastName.toLowerCase().includes(term)) ||
          p.id.toLowerCase().includes(term) ||
          (p.owner && p.owner.name.toLowerCase().includes(term))
      );
    }

    if (species && species !== 'all' && species !== 'Todas') {
      result = result.filter((p) => p.species.toLowerCase() === species.toLowerCase());
    }

    if (breed && breed !== 'all' && breed !== 'Todas') {
      result = result.filter((p) => p.breed.toLowerCase() === breed.toLowerCase());
    }

    if (sampleStatus && sampleStatus !== 'all' && sampleStatus !== 'Todos') {
      result = result.filter((p) => {
        if (!p.activeExamOrder) return sampleStatus.toLowerCase() === 'sin examen activo';
        const currentStepObj = p.activeExamOrder.steps[p.activeExamOrder.currentStep];
        const effectiveLabel = p.activeExamOrder.keaVisibleStatus || currentStepObj?.label || '';
        return effectiveLabel.toLowerCase() === sampleStatus.toLowerCase();
      });
    }

    return result;
  },

  /** true si el paciente existe y pertenece a la veterinaria indicada (NIT o id) */
  patientBelongsTo(id, nit, clinicId) {
    const p = patientsStore.find((pat) => pat.id === id);
    if (!p) return null;
    const targetNit = cleanNumber(nit);
    const targetClinicId = clinicId ? String(clinicId).trim().toLowerCase() : '';
    if (!targetNit && !targetClinicId) return false;
    return isPatientAssociatedWithClinic(p, targetNit, targetClinicId);
  },

  /**
   * Registra el audio de un dictado por voz (ya subido a Cloudinary) en el paciente y deja su enlace
   * en Kea (columna de adjuntos de PACIENTE). Devuelve el registro guardado.
   */
  addVoiceRecording(patientId, recording) {
    const patient = patientsStore.find((p) => p.id === patientId);
    if (!patient) throw httpError('Paciente no encontrado', 404);
    const entry = {
      id: `VOZ-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      url: recording.url,
      token: recording.token,
      fileName: recording.fileName,
      mimeType: recording.mimeType,
      bytes: recording.bytes || null,
      durationSec: Number.isFinite(recording.durationSec) ? Math.round(recording.durationSec) : null,
      transcript: String(recording.transcript || '').slice(0, 20000),
      context: String(recording.context || '').slice(0, 120),
      recordedBy: String(recording.recordedBy || '').slice(0, 120),
      recordedAt: recording.recordedAt || new Date().toISOString(),
    };
    patient.voiceRecordings = [entry, ...(Array.isArray(patient.voiceRecordings) ? patient.voiceRecordings : [])];
    savePatientsToDisk();
    syncPatientAttachmentsToKea(patient);
    return entry;
  },

  getPatientById(id) {
    const p = patientsStore.find((pat) => pat.id === id);
    if (!p) return null;
    return {
      ...p,
      age: calculateAgeFromBirthDate(p.birthDate),
    };
  },

  getFilterOptions() {
    const species = [...new Set(patientsStore.map((p) => p.species))];
    const breeds = [...new Set(patientsStore.map((p) => p.breed))];
    const sampleStatuses = [
      'Resultado enviado',
      'En análisis qPCR',
      'Parcial',
      'Muestra recibida',
      'Solicitud creada',
      'Cancelada',
    ];

    return {
      species,
      breeds,
      sampleStatuses,
      availableStatuses: PATIENT_STATUSES,
    };
  },

  async updatePatient(id, updateData) {
    const index = patientsStore.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new Error('Paciente no encontrado');
    }

    const currentPatient = patientsStore[index];

    if (currentPatient.status === 'fallecido') {
      const err = new Error('Acceso denegado: La ficha de un paciente fallecido está bloqueada y no admite modificaciones.');
      err.statusCode = 403;
      throw err;
    }

    if (updateData.status && !PATIENT_STATUSES.includes(updateData.status.toLowerCase())) {
      throw new Error(`Estado no válido. Los estados permitidos son: ${PATIENT_STATUSES.join(', ')}`);
    }

    // Sincronizar actualización con Kea Tools
    let syncedKeaRecord = null;
    if (currentPatient.keaRecordId) {
      try {
        syncedKeaRecord = await keaService.updatePatientInKea(currentPatient.keaRecordId, updateData);
      } catch (err) {
        console.warn('Advertencia al sincronizar actualización con Kea:', err.message);
      }
    }

    // Campos inmutables protegidos: name, lastName, sex, birthDate
    // voiceRecordings lo administra solo el servidor (POST /api/voice/recordings): una ficha con datos viejos no lo pisa
    const { name, lastName, sex, birthDate, age, id: ignoredId, editedBy, voiceRecordings: ignoredRecordings, ...allowedUpdates } = updateData;
    const editorName = realVetName(editedBy) || 'Sin registrar';

    const now = new Date();
    const dateStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });
    const dateOnlyStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });

    // Calcular historial de auditoría y registros evolutivos
    const auditChanges = [];

    // 1. Historial Evolutivo de Peso
    let updatedWeightHistory = Array.isArray(currentPatient.healthMetrics?.weightHistory)
      ? [...currentPatient.healthMetrics.weightHistory]
      : [];
    if (updateData.weight && updateData.weight !== currentPatient.weight) {
      auditChanges.push({
        campo: 'Peso Corporal',
        categoria: 'Medidas e Histórico',
        anterior: currentPatient.weight || 'N/A',
        nuevo: updateData.weight,
      });
      updatedWeightHistory = [{ date: dateOnlyStr, weight: updateData.weight }, ...updatedWeightHistory];
    }

    if (updateData.status && updateData.status !== currentPatient.status) {
      auditChanges.push({ campo: 'Estado Clínico', categoria: 'Clínica', anterior: currentPatient.status, nuevo: updateData.status });
    }
    if (updateData.isSterilized !== undefined && Boolean(updateData.isSterilized) !== Boolean(currentPatient.isSterilized)) {
      auditChanges.push({ campo: 'Esterilización', categoria: 'Reproducción', anterior: currentPatient.isSterilized ? 'Esterilizado' : 'Entero', nuevo: updateData.isSterilized ? 'Esterilizado' : 'Entero' });
    }
    if (updateData.allergies !== undefined && updateData.allergies !== currentPatient.allergies) {
      auditChanges.push({ campo: 'Alergias Conocidas', categoria: 'Clínica', anterior: currentPatient.allergies || 'Ninguna', nuevo: updateData.allergies || 'Ninguna' });
    }
    if (updateData.notes !== undefined && updateData.notes !== currentPatient.notes) {
      auditChanges.push({ campo: 'Notas Médicas', categoria: 'Observaciones', anterior: currentPatient.notes || 'Sin notas', nuevo: updateData.notes || 'Sin notas' });
    }
    if (updateData.riskFactors) {
      const rf = updateData.riskFactors;
      const crf = currentPatient.riskFactors || {};
      if (rf.habitat !== undefined && rf.habitat !== crf.habitat) {
        auditChanges.push({ campo: 'Hábitat', categoria: 'Factores de Riesgo', anterior: crf.habitat || 'No especificado', nuevo: rf.habitat });
      }
      if (rf.housingArea !== undefined && rf.housingArea !== crf.housingArea) {
        auditChanges.push({ campo: 'Zona de Residencia', categoria: 'Factores de Riesgo', anterior: crf.housingArea || 'No especificada', nuevo: rf.housingArea || 'No especificada' });
      }
      if (rf.housingType !== undefined && rf.housingType !== crf.housingType) {
        auditChanges.push({ campo: 'Tipo de Vivienda', categoria: 'Factores de Riesgo', anterior: crf.housingType || 'No especificado', nuevo: rf.housingType || 'No especificado' });
      }
      if (rf.coastalRescue !== undefined && rf.coastalRescue !== crf.coastalRescue) {
        auditChanges.push({ campo: 'Rescate Zona Costera', categoria: 'Factores de Riesgo', anterior: crf.coastalRescue ? 'Sí' : 'No', nuevo: rf.coastalRescue ? 'Sí' : 'No' });
      }
      if (rf.recentTravel !== undefined && rf.recentTravel !== crf.recentTravel) {
        auditChanges.push({ campo: 'Viaje Reciente', categoria: 'Factores de Riesgo', anterior: crf.recentTravel ? 'Sí' : 'No', nuevo: rf.recentTravel ? 'Sí' : 'No' });
      }
      if (rf.parasiteExposure !== undefined && rf.parasiteExposure !== crf.parasiteExposure) {
        auditChanges.push({ campo: 'Exposición a Parásitos', categoria: 'Factores de Riesgo', anterior: crf.parasiteExposure ? 'Sí' : 'No', nuevo: rf.parasiteExposure ? 'Sí' : 'No' });
      }
    }

    // 2. Historial de Constantes Vitales
    let updatedVitalSignsHistory = Array.isArray(currentPatient.healthMetrics?.vitalSignsHistory)
      ? [...currentPatient.healthMetrics.vitalSignsHistory]
      : [];
    let hasVitalSignsChange = false;
    if (updateData.vitalSigns || updateData.healthMetrics?.vitalSigns) {
      const vs = updateData.vitalSigns || updateData.healthMetrics?.vitalSigns;
      const cvs = currentPatient.healthMetrics?.vitalSigns || {};
      if (vs.temperature && vs.temperature !== cvs.temperature) {
        hasVitalSignsChange = true;
        auditChanges.push({ campo: 'Temperatura', categoria: 'Constantes Vitales', anterior: cvs.temperature || 'N/A', nuevo: vs.temperature });
      }
      if (vs.heartRate && vs.heartRate !== cvs.heartRate) {
        hasVitalSignsChange = true;
        auditChanges.push({ campo: 'Frecuencia Cardíaca', categoria: 'Constantes Vitales', anterior: cvs.heartRate || 'N/A', nuevo: vs.heartRate });
      }
      if (vs.respiratoryRate && vs.respiratoryRate !== cvs.respiratoryRate) {
        hasVitalSignsChange = true;
        auditChanges.push({ campo: 'Frecuencia Respiratoria', categoria: 'Constantes Vitales', anterior: cvs.respiratoryRate || 'N/A', nuevo: vs.respiratoryRate });
      }
      if (vs.mucosa && vs.mucosa !== cvs.mucosa) {
        hasVitalSignsChange = true;
        auditChanges.push({ campo: 'Color de Mucosas', categoria: 'Constantes Vitales', anterior: cvs.mucosa || 'N/A', nuevo: vs.mucosa });
      }
      if (vs.capillaryRefillTime && vs.capillaryRefillTime !== cvs.capillaryRefillTime) {
        hasVitalSignsChange = true;
        auditChanges.push({ campo: 'TLLC (Llenado Capilar)', categoria: 'Constantes Vitales', anterior: cvs.capillaryRefillTime ? `${cvs.capillaryRefillTime} seg` : 'N/A', nuevo: `${vs.capillaryRefillTime} seg` });
      }
      if (hasVitalSignsChange) {
        updatedVitalSignsHistory = [
          {
            id: `VS-${Date.now()}`,
            date: dateStr,
            temperature: vs.temperature || cvs.temperature || 'N/A',
            heartRate: vs.heartRate || cvs.heartRate || 'N/A',
            respiratoryRate: vs.respiratoryRate || cvs.respiratoryRate || 'N/A',
            mucosa: vs.mucosa || cvs.mucosa || 'N/A',
            capillaryRefillTime: vs.capillaryRefillTime || cvs.capillaryRefillTime || 'N/A',
          },
          ...updatedVitalSignsHistory,
        ];
      }
    }

    // 3. Historial de Estado Preventivo (Vacunación y Desparasitación)
    let updatedPreventiveHistory = Array.isArray(currentPatient.medicalAdmission?.preventiveHistory)
      ? [...currentPatient.medicalAdmission.preventiveHistory]
      : [];
    let hasPreventiveChange = false;
    if (updateData.medicalAdmission) {
      const ma = updateData.medicalAdmission;
      const cma = currentPatient.medicalAdmission || {};
      if (ma.consultationType && ma.consultationType !== cma.consultationType) {
        auditChanges.push({ campo: 'Tipo de Consulta', categoria: 'Admisión Clínica', anterior: cma.consultationType || 'N/A', nuevo: ma.consultationType });
      }
      if (ma.generalCondition && ma.generalCondition !== cma.generalCondition) {
        auditChanges.push({ campo: 'Estado General de Ingreso', categoria: 'Admisión Clínica', anterior: cma.generalCondition || 'N/A', nuevo: ma.generalCondition });
      }
      if (ma.vaccinationStatus && ma.vaccinationStatus !== cma.vaccinationStatus) {
        hasPreventiveChange = true;
        auditChanges.push({ campo: 'Estado de Vacunación', categoria: 'Estado Preventivo', anterior: cma.vaccinationStatus || 'N/A', nuevo: ma.vaccinationStatus });
      }
      if (ma.lastVaccinationDate && ma.lastVaccinationDate !== cma.lastVaccinationDate) {
        hasPreventiveChange = true;
        auditChanges.push({ campo: 'Fecha Última Vacunación', categoria: 'Estado Preventivo', anterior: cma.lastVaccinationDate || 'N/A', nuevo: ma.lastVaccinationDate });
      }
      if (ma.dewormingStatus && ma.dewormingStatus !== cma.dewormingStatus) {
        hasPreventiveChange = true;
        auditChanges.push({ campo: 'Estado de Desparasitación', categoria: 'Estado Preventivo', anterior: cma.dewormingStatus || 'N/A', nuevo: ma.dewormingStatus });
      }
      if (ma.lastDewormingDate && ma.lastDewormingDate !== cma.lastDewormingDate) {
        hasPreventiveChange = true;
        auditChanges.push({ campo: 'Fecha Última Desparasitación', categoria: 'Estado Preventivo', anterior: cma.lastDewormingDate || 'N/A', nuevo: ma.lastDewormingDate });
      }
      if (hasPreventiveChange) {
        updatedPreventiveHistory = [
          {
            id: `PREV-${Date.now()}`,
            date: dateStr,
            vaccinationStatus: ma.vaccinationStatus || cma.vaccinationStatus || 'Al día',
            lastVaccinationDate: ma.lastVaccinationDate || cma.lastVaccinationDate || '',
            dewormingStatus: ma.dewormingStatus || cma.dewormingStatus || 'Al día',
            lastDewormingDate: ma.lastDewormingDate || cma.lastDewormingDate || '',
          },
          ...updatedPreventiveHistory,
        ];
      }
    }

    if (updateData.owner) {
      const ow = updateData.owner;
      const cow = currentPatient.owner || {};
      if (ow.phone && ow.phone !== cow.phone) {
        auditChanges.push({ campo: 'Teléfono Tutor', categoria: 'Tutor', anterior: cow.phone || 'N/A', nuevo: ow.phone });
      }
      if (ow.address && ow.address !== cow.address) {
        auditChanges.push({ campo: 'Dirección Tutor', categoria: 'Tutor', anterior: cow.address || 'N/A', nuevo: ow.address });
      }
    }

    const auditEntry = {
      id: `AUD-${Date.now()}`,
      fecha: dateStr,
      timestamp: now.toISOString(),
      veterinario: editorName,
      rol: 'Médico veterinario',
      accion: auditChanges.length > 0 ? `Modificación de ${auditChanges.length} campo(s)` : 'Edición y verificación de ficha',
      cambios: auditChanges.length > 0 ? auditChanges : [{ campo: 'Expediente', categoria: 'General', anterior: 'Revisión médica', nuevo: 'Guardado actualizado' }],
    };

    const currentAuditHistory = Array.isArray(currentPatient.auditHistory) && currentPatient.auditHistory.length > 0
      ? currentPatient.auditHistory
      : [
          {
            id: 'AUD-0',
            fecha: currentPatient.lastVisit || '10/01/2026',
            timestamp: new Date(Date.now() - 86400000 * 30).toISOString(),
            veterinario: realVetName(currentPatient.attendingVet) || 'Sin registrar',
            rol: 'Médico veterinario',
            accion: 'Registro y admisión inicial de paciente',
            cambios: [
              { campo: 'Expediente Inicial', categoria: 'General', anterior: 'No existía', nuevo: 'Ficha médica creada' },
              { campo: 'Hábitat Inicial', categoria: 'Factores de Riesgo', anterior: '-', nuevo: currentPatient.riskFactors?.habitat || 'Casa urbana' },
            ],
          },
        ];

    const updated = {
      ...currentPatient,
      ...allowedUpdates,
      lastKeaStatus: syncedKeaRecord?.status || currentPatient.lastKeaStatus,
      name: currentPatient.name,
      lastName: currentPatient.lastName,
      sex: currentPatient.sex,
      birthDate: currentPatient.birthDate,
      auditHistory: [auditEntry, ...currentAuditHistory],
      owner: {
        ...currentPatient.owner,
        ...(allowedUpdates.owner || {}),
      },
      riskFactors: {
        ...currentPatient.riskFactors,
        ...(allowedUpdates.riskFactors || {}),
      },
      medicalAdmission: {
        ...currentPatient.medicalAdmission,
        ...(allowedUpdates.medicalAdmission || {}),
        preventiveHistory: updatedPreventiveHistory,
      },
      healthMetrics: {
        ...currentPatient.healthMetrics,
        ...(allowedUpdates.healthMetrics || {}),
        weightHistory: updatedWeightHistory,
        vitalSignsHistory: updatedVitalSignsHistory,
        vitalSigns: {
          ...currentPatient.healthMetrics?.vitalSigns,
          ...(allowedUpdates.vitalSigns || allowedUpdates.healthMetrics?.vitalSigns || {}),
        },
        // Edición manual de constantes: más reciente que lo que traiga Kea de solicitudes anteriores
        vitalSignsUpdatedAt: hasVitalSignsChange
          ? new Date().toISOString()
          : (currentPatient.healthMetrics?.vitalSignsUpdatedAt || null),
      },
      updatedAt: new Date().toISOString(),
    };

    patientsStore[index] = updated;
    savePatientsToDisk();

    if (updateData.clinicalDocuments !== undefined) {
      syncPatientAttachmentsToKea(updated);
    }

    return {
      ...updated,
      age: calculateAgeFromBirthDate(updated.birthDate),
    };
  },

  addConsultation(id, data) {
    const patient = patientsStore.find((p) => p.id === id);
    if (!patient) throw new Error('Paciente no encontrado');

    if (patient.status === 'fallecido') {
      const err = new Error('No se pueden registrar consultas médicas para un paciente fallecido.');
      err.statusCode = 403;
      throw err;
    }

    const now = new Date();
    const formattedDate = data.date || now.toLocaleDateString('es-ES');
    const formattedTime = data.time || now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    // Las consultas no tienen código, solo fecha, hora, nombre del doctor y datos clínicos
    const newConsultation = {
      date: formattedDate,
      time: formattedTime,
      vet: realVetName(data.vet) || realVetName(data.doctorName) || realVetName(patient.attendingVet),
      weight: data.weight || patient.weight || '',
      clinicalStatus: data.clinicalStatus || 'Bueno',
      vitalSigns: {
        heartRate: data.vitalSigns?.heartRate || data.vitalSignsHeartRate || 'No registrada',
        temperature: data.vitalSigns?.temperature || data.vitalSignsTemp || 'No registrada',
        respiratoryRate: data.vitalSigns?.respiratoryRate || data.vitalSignsResp || 'No registrada',
        mucosa: data.vitalSigns?.mucosa || data.vitalSignsMucosa || 'No registrada',
        capillaryRefillTime: data.vitalSigns?.capillaryRefillTime || data.vitalSignsCapillaryRefillTime || 'No registrado',
      },
      reason: data.reason || '',
      medication: data.medication || '',
      relevantBackground: data.relevantBackground || '',
      observationsAndFollowUp: data.observationsAndFollowUp || '',
    };

    if (!patient.consultations) patient.consultations = [];
    patient.consultations.unshift(newConsultation);

    // Actualizar peso actual y su historial evolutivo
    if (data.weight) {
      patient.weight = data.weight;
      if (!patient.healthMetrics) patient.healthMetrics = {};
      if (!patient.healthMetrics.weightHistory) patient.healthMetrics.weightHistory = [];
      patient.healthMetrics.weightHistory.unshift({ date: formattedDate, weight: data.weight });
    }

    // Actualizar signos vitales si fueron ingresados
    if (data.vitalSigns || data.vitalSignsHeartRate || data.vitalSignsTemp || data.vitalSignsResp || data.vitalSignsMucosa) {
      if (!patient.healthMetrics) patient.healthMetrics = {};
      patient.healthMetrics.vitalSigns = {
        ...patient.healthMetrics.vitalSigns,
        ...newConsultation.vitalSigns,
      };
      patient.healthMetrics.vitalSignsUpdatedAt = new Date().toISOString();
    }

    // Actualizar última visita
    patient.lastVisit = formattedDate;
    savePatientsToDisk();

    return {
      consultation: newConsultation,
      patient: {
        ...patient,
        age: calculateAgeFromBirthDate(patient.birthDate),
      },
    };
  },

  async requestNewExam(id, examData) {
    const findPatient = (targetId) => patientsStore.find(
      (p) => p.id === targetId || (targetId && p.id === `PAC-${targetId}`) || (`PAC-${p.id}` === targetId)
    );
    let patient = findPatient(id);
    if (!patient) {
      await this.syncPatientsWithKea();
      patient = findPatient(id);
    }
    if (!patient) throw new Error('Paciente no encontrado');

    if (patient.status === 'fallecido') {
      const err = new Error('No se pueden solicitar exámenes para un paciente fallecido.');
      err.statusCode = 403;
      throw err;
    }

    const now = new Date();
    const formattedDate = `${now.toLocaleDateString('es-ES')} - ${now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;

    // Resolver responsable médico respetando sesión autenticada y descartando 'Dr. Asignado'
    const resolvedDoctor = realVetName(examData.requestedBy) || realVetName(patient.attendingVet);

    if ((!patient.attendingVet || ['Dr. Asignado', 'Por asignar'].includes(patient.attendingVet)) && resolvedDoctor && resolvedDoctor !== 'Dr. Asignado') {
      patient.attendingVet = resolvedDoctor;
    }

    // Solicitarle un examen ya es atenderlo: un pre-registro pendiente pasa a activo
    // (en Kea ya estaba "activo", así que no hay nada que sincronizar).
    if (String(patient.status || '').toLowerCase() === 'pendiente por atención') {
      patient.status = 'activo';
      if (patient.intake) {
        patient.intake = { ...patient.intake, attendedAt: now.toISOString(), attendedBy: resolvedDoctor || null, attendedVia: 'solicitud_examen' };
      }
    }

    // Determinar categoría exacta del examen
    let reqCat = (examData.requestCategory || '').toLowerCase().trim();
    if (!reqCat) {
      if (examData.selectedClinicalExams && examData.selectedClinicalExams.length > 0) {
        reqCat = 'clinicas';
      } else if (examData.microbiotaSubtype || (examData.category && examData.category.toLowerCase().includes('microbiota'))) {
        reqCat = 'microbiota';
      } else if (examData.category && (examData.category.toLowerCase().includes('portafolio') || examData.category.toLowerCase() === 'clinicas')) {
        reqCat = 'clinicas';
      } else {
        reqCat = 'qpcr';
      }
    }
    const isClinicas = reqCat === 'clinicas';
    const isMicrobiota = reqCat === 'microbiota';

    const orderCategory = isClinicas
      ? 'Portafolio Clínico de Laboratorio'
      : isMicrobiota
      ? 'Microbiota Gastrointestinal (16S rRNA NGS)'
      : (examData.category || 'Biología Molecular Cuantitativa (qPCR)');

    const randomNum = Math.floor(100 + Math.random() * 900);
    const orderPrefix = isClinicas ? 'CLN' : isMicrobiota ? 'MIC' : 'ORD';

    let keaSolicitud = null;
    if (reqCat === 'qpcr') {
      try {
        keaSolicitud = await keaService.createSolicitudMuestraInKea(patient, examData);
      } catch (err) {
        console.warn('Advertencia al registrar solicitud qPCR en Kea Tools:', err.message);
      }
    }

    // El código del examen es el de la columna CODIGO de SOLICITUD_MUESTRA en Kea. Si Kea no registró
    // la solicitud, el código queda provisional y la sincronización lo reemplaza cuando aparezca en Kea.
    const keaCodigo = keaSolicitud && !keaSolicitud.notRegistered ? keaSolicitud.CODIGO || null : null;
    const orderId = keaCodigo || examData.id || `${orderPrefix}-2026-${randomNum}`;
    const examCode = keaCodigo || (isClinicas ? `CLN-2026-${randomNum}` : isMicrobiota ? `MIC-2026-${randomNum}` : `QPCR-2026-${randomNum}`);

    const newOrder = {
      id: orderId,
      examCode,
      solicitudCodigo: keaCodigo,
      keaCodigoPendiente: reqCat === 'qpcr' && !keaCodigo,
      keaCodigoConfirmado: Boolean(keaCodigo && keaSolicitud?.codigoConfirmado),
      keaRecordId: keaSolicitud?.id || null,
      keaInstanceId: keaSolicitud?.instanceId || keaSolicitud?.instance_id || null,
      workflowStarted: Boolean(keaSolicitud?.workflowStarted),
      // Si Kea no inició el proceso, por qué (para revisarlo y relanzarlo)
      keaWorkflowError: keaSolicitud && !keaSolicitud.workflowStarted ? (keaSolicitud.workflowError || null) : null,
      testName: examData.testName || (isClinicas ? 'Pruebas Diagnósticas Clínicas' : isMicrobiota ? 'Microbiota Gastrointestinal' : 'qPCR Panel Diagnóstico Molecular'),
      category: orderCategory,
      requestCategory: reqCat,
      sampleType: examData.sampleType || (isClinicas ? 'Muestra biológica de laboratorio clínico' : isMicrobiota ? 'Muestra fecal en tubo estabilizador' : 'Hisopado / Muestra biológica'),
      priority: examData.urgency || 'Normal (24-48h)',
      requestedBy: resolvedDoctor,
      doctor: resolvedDoctor,
      laboratory: isClinicas ? 'VetLab Central - Laboratorio Clínico y Hematología' : isMicrobiota ? 'VetLab Central - Plataforma Metagenómica' : 'VetLab Central - Unidad de Genómica',
      targets: examData.targets || (isClinicas ? 'Parámetros de laboratorio clínico' : isMicrobiota ? 'Perfil taxonómico bacteriano' : 'Patógenos moleculares específicos del panel'),
      syndromes: examData.syndromes || [],
      findings: examData.findings || [],
      totalPrice: examData.totalPrice || (isClinicas ? '$45.000' : '$145.000'),
      examType: examData.examType || 'nuevo',
      previousExamCode: examData.previousExamCode || null,
      replacementCount: examData.replacementCount || 0,
      additionalCost: examData.additionalCost || 0,
      netValuePendingProfiles: Array.isArray(examData.netValuePendingProfiles)
        ? examData.netValuePendingProfiles.map((t) => String(t).slice(0, 200)).slice(0, 20)
        : [],
      cuadroHematico: examData.cuadroHematico || null,
      historiaClinica: examData.historiaClinica || null,
      sampleCollectionDate: examData.sampleCollectionDate || null,
      sampleCollectionTime: examData.sampleCollectionTime || null,
      consultationType: examData.consultationType || examData.medicalAdmission?.consultationType || patient.medicalAdmission?.consultationType || 'Consulta',
      generalCondition: examData.generalCondition || examData.medicalAdmission?.generalCondition || patient.medicalAdmission?.generalCondition || 'Estable',
      keaEstado: 'Orden creada',
      keaVisibleStatus: 'Solicitud creada',
      isCancelled: false,
      requestedAt: formattedDate,
      // Hora exacta de creación: abre la ventana de 20 minutos para editar o cancelar
      createdAtIso: now.toISOString(),
      // Perfiles y agentes tal como se pidieron (base para editar perfil/agentes)
      profiles: Array.isArray(examData.profiles)
        ? examData.profiles.map((p) => ({
            id: p.id,
            title: p.title,
            type: p.type,
            price: p.price,
            agents: Array.isArray(p.agents) ? p.agents : [],
            customAgents: Array.isArray(p.customAgents) ? p.customAgents : [],
            extraAgents: Array.isArray(p.extraAgents) ? p.extraAgents : [],
            originalAgents: Array.isArray(p.originalAgents) ? p.originalAgents : [],
            samples: Array.isArray(p.samples) ? p.samples : [],
          }))
        : [],
      editCount: 0,
      // Todo lo que el médico escogió al solicitar ("Ver detalle" de la orden)
      requestDetail: sanitizeRequestDetail(examData.requestDetail),
      currentStep: 0,
      steps: isClinicas ? [
        { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
        { label: 'Muestra recibida', desc: 'Ingreso al laboratorio clínico y código de barras', date: 'Pendiente', completed: false },
        { label: 'En análisis clínico', desc: 'Procesamiento en analizador hematológico / químico / coagulación', date: 'Pendiente', completed: false },
        { label: 'Validación médica', desc: 'Resultados validados por bacteriólogo y patólogo clínico', date: 'Pendiente', completed: false },
        { label: 'Resultado enviado', desc: 'Informe clínico emitido y disponible para descarga', date: 'Pendiente', completed: false },
      ] : isMicrobiota ? [
        { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
        { label: 'Muestra recibida', desc: 'Recepción del tubo estabilizador en laboratorio', date: 'Pendiente', completed: false },
        { label: 'En secuenciación NGS', desc: 'Extracción metagenómica y secuenciación masiva 16S rRNA', date: 'Pendiente', completed: false },
        { label: 'Bioinformática médica', desc: 'Perfil taxonómico y cálculo del índice de disbiosis', date: 'Pendiente', completed: false },
        { label: 'Resultado enviado', desc: 'Informe metagenómico emitido', date: 'Pendiente', completed: false },
      ] : [
        { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
        { label: 'Muestra recibida', desc: 'Recepción y código de barras en laboratorio', date: 'Pendiente', completed: false },
        { label: 'En análisis qPCR', desc: 'Extracción de ácidos nucleicos y amplificación en termociclador', date: 'Pendiente', completed: false },
        { label: 'Resultado enviado', desc: 'Informe emitido y disponible para descarga', date: 'Pendiente', completed: false },
      ],
    };

    // Actualizar estado de esterilización en la ficha del paciente si fue respondido
    if (examData.isSterilized !== undefined && examData.isSterilized !== null) {
      patient.isSterilized = Boolean(examData.isSterilized);
    }

    // Actualizar o agregar nuevas alergias en la ficha del paciente
    if (examData.allergies !== undefined) {
      patient.allergies = examData.allergies;
      patient.hasAllergies = Boolean(examData.allergies && examData.allergies.trim().length > 0);
    }

    // Actualizar factores de riesgo en el paciente
    if (examData.riskFactors) {
      patient.riskFactors = {
        ...(patient.riskFactors || {}),
        ...examData.riskFactors,
      };
    }

    // Almacenar cuadro hemático e historia clínica en el paciente
    if (examData.cuadroHematico) {
      patient.cuadroHematico = examData.cuadroHematico;
      if (!patient.medicalAdmission) patient.medicalAdmission = {};
      patient.medicalAdmission.cuadroHematico = examData.cuadroHematico;
    }
    if (examData.historiaClinica) {
      patient.historiaClinica = examData.historiaClinica;
      if (!patient.medicalAdmission) patient.medicalAdmission = {};
      patient.medicalAdmission.historiaClinica = examData.historiaClinica;
    }
    if (examData.consultationType || examData.generalCondition || examData.medicalAdmission) {
      if (!patient.medicalAdmission) patient.medicalAdmission = {};
      if (examData.consultationType || examData.medicalAdmission?.consultationType) {
        patient.medicalAdmission.consultationType = examData.consultationType || examData.medicalAdmission.consultationType;
      }
      if (examData.generalCondition || examData.medicalAdmission?.generalCondition) {
        patient.medicalAdmission.generalCondition = examData.generalCondition || examData.medicalAdmission.generalCondition;
      }
    }

    // Signos vitales y peso tomados al solicitar el examen: van a la ficha (y a su historial)
    // para que la evolución temporal los muestre. "No registrada" no reemplaza un dato real.
    const realValue = (v) => {
      const s = String(v ?? '').trim();
      return s && !/^no registrad/i.test(s) && s.toUpperCase() !== 'N/A' ? s : '';
    };
    const vsIn = examData.vitalSigns || {};
    const examVitals = {
      temperature: realValue(vsIn.temperature),
      heartRate: realValue(vsIn.heartRate),
      respiratoryRate: realValue(vsIn.respiratoryRate),
      mucosa: realValue(vsIn.mucosa),
      capillaryRefillTime: realValue(vsIn.capillaryRefillTime),
    };
    const examDateOnly = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (Object.values(examVitals).some(Boolean)) {
      if (!patient.healthMetrics) patient.healthMetrics = {};
      const current = patient.healthMetrics.vitalSigns || {};
      const merged = { ...current };
      Object.entries(examVitals).forEach(([k, v]) => { if (v) merged[k] = v; });
      patient.healthMetrics.vitalSigns = merged;
      patient.healthMetrics.vitalSignsUpdatedAt = now.toISOString();
      patient.healthMetrics.vitalSignsHistory = [
        {
          id: `VS-${Date.now()}`,
          date: examDateOnly,
          temperature: examVitals.temperature || 'N/A',
          heartRate: examVitals.heartRate || 'N/A',
          respiratoryRate: examVitals.respiratoryRate || 'N/A',
          mucosa: examVitals.mucosa || 'N/A',
          capillaryRefillTime: examVitals.capillaryRefillTime || 'N/A',
          source: 'Solicitud de examen',
          examCode,
        },
        ...(Array.isArray(patient.healthMetrics.vitalSignsHistory) ? patient.healthMetrics.vitalSignsHistory : []),
      ];
      newOrder.vitalSigns = examVitals;
    }
    const examWeight = realValue(examData.weight || examData.petData?.weight);
    if (examWeight && parseFloat(examWeight) > 0) {
      const weightText = /kg/i.test(examWeight) ? examWeight : `${examWeight} kg`;
      if (!patient.healthMetrics) patient.healthMetrics = {};
      const wh = Array.isArray(patient.healthMetrics.weightHistory) ? patient.healthMetrics.weightHistory : [];
      if (patient.weight !== weightText || !wh.length) {
        patient.healthMetrics.weightHistory = [{ date: examDateOnly, weight: weightText, note: 'Solicitud de examen' }, ...wh];
      }
      patient.weight = weightText;
      newOrder.weight = weightText;
    }
    patient.lastVisit = examDateOnly;

    patient.activeExamOrder = newOrder;
    patient.sampleStatus = 'Solicitud creada';

    let examAgents = [];
    if (isClinicas && examData.selectedClinicalExams && Array.isArray(examData.selectedClinicalExams) && examData.selectedClinicalExams.length > 0) {
      examAgents = examData.selectedClinicalExams.map((e) => ({
        name: e.nombre || e.name,
        isPositive: false,
        isAltered: false,
        result: 'Normal / En rango',
        ct: '',
        load: 'En análisis de laboratorio',
      }));
    } else if (examData.profiles && Array.isArray(examData.profiles)) {
      const seenNames = new Set();
      examData.profiles.forEach((p) => {
        if (p.agents && Array.isArray(p.agents)) {
          p.agents.forEach((agentName) => {
            const cleanNorm = (agentName || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,;:()]/g, '').trim();
            if (!cleanNorm || seenNames.has(cleanNorm)) return;
            seenNames.add(cleanNorm);
            examAgents.push({
              name: agentName,
              isPositive: false,
              result: 'En análisis molecular',
              ct: 'Pendiente',
              load: 'En cola',
            });
          });
        }
      });
    } else if (examData.targets && typeof examData.targets === 'string') {
      examAgents = examData.targets
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .map((agentName) => ({
          name: agentName,
          isPositive: false,
          result: isClinicas ? 'Normal / En rango' : 'En análisis molecular',
          ct: isClinicas ? '' : 'Pendiente',
          load: isClinicas ? 'En análisis' : 'En cola',
        }));
    }

    if (examAgents.length === 0) {
      examAgents = [
        {
          name: newOrder.testName,
          isPositive: false,
          isAltered: false,
          result: isClinicas ? 'Normal / En rango' : 'Negativo / En análisis',
          ct: '',
          load: isClinicas ? 'Parámetros esperados' : 'En cola',
        }
      ];
    }

    const examEntry = {
      id: examCode,
      examCode,
      orderId,
      testName: newOrder.testName,
      category: reqCat,
      requestCategory: reqCat,
      date: now.toLocaleDateString('es-ES'),
      requestedAt: formattedDate,
      sampleCollectionDate: examData.sampleCollectionDate || null,
      sampleCollectionTime: examData.sampleCollectionTime || null,
      receivedAt: 'Pendiente (en recepción)',
      status: 'Solicitud creada',
      sampleType: newOrder.sampleType,
      doctor: resolvedDoctor,
      requestedBy: resolvedDoctor,
      resultSummary: isClinicas
        ? 'En procesamiento de laboratorio clínico'
        : isMicrobiota
        ? 'En secuenciación metagenómica 16S'
        : 'En cola de procesamiento molecular',
      methodology: isClinicas
        ? 'Analítica clínica / Bioquímica / Coagulación / Hematología'
        : isMicrobiota
        ? 'Secuenciación masiva 16S rRNA (NGS)'
        : 'qPCR TaqMan multiplex en tiempo real',
      agents: examAgents,
      reportUrl: '#',
      requestDetail: newOrder.requestDetail,
    };

    if (isClinicas) {
      if (!patient.clinicalExams) patient.clinicalExams = [];
      patient.clinicalExams.unshift(examEntry);
    } else if (isMicrobiota) {
      if (!patient.microbiotaExams) patient.microbiotaExams = [];
      patient.microbiotaExams.unshift(examEntry);
    } else {
      if (!patient.qpcrExams) patient.qpcrExams = [];
      patient.qpcrExams.unshift(examEntry);
    }

    savePatientsToDisk();
    syncPatientAttachmentsToKea(patient);
    return newOrder;
  },

  /**
   * Cancela la solicitud qPCR activa dentro de los primeros 20 minutos.
   * En Kea queda con ESTADO "Cancelada" y el motivo anotado en OBSERVACIONES.
   */
  async cancelExamOrder(patientId, orderId, { reason = '', requestedBy = '' } = {}) {
    const cleanReason = String(reason || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (cleanReason.length < 3) throw httpError('Escribe el motivo de la cancelación.', 400);

    const { patient, order, keaRecord } = await loadEditableOrder(patientId, orderId, 'cancel');
    const who = String(requestedBy || '').trim().slice(0, 120) || 'el médico veterinario';
    const note = `Cancelada desde el portal por ${who} (${bogotaStamp()}): ${cleanReason}`;

    if (keaRecord) {
      await keaService.updateSolicitudMuestraInKea(keaRecord.id, {
        ESTADO: 'Cancelada',
        OBSERVACIONES: appendNote(keaRecord.OBSERVACIONES, note),
      });
    }

    order.isCancelled = true;
    order.keaEstado = 'Cancelada';
    order.keaVisibleStatus = 'Cancelada';
    order.cancelledAt = new Date().toISOString();
    order.cancelReason = cleanReason;
    order.cancelledBy = who;
    order.steps = buildOrderStepsFromStatus(order.steps, order.currentStep || 0, keaRecord || {}, true, 'Cancelada');
    patient.sampleStatus = 'Cancelada';
    const exam = (patient.qpcrExams || []).find((ex) => ex.orderId === order.id || ex.id === order.examCode);
    if (exam) exam.status = 'Cancelada';

    savePatientsToDisk();
    return { order, patient: { ...patient, age: calculateAgeFromBirthDate(patient.birthDate) } };
  },

  /**
   * Recepción parcial: pide la recolección de las muestras que faltan de una solicitud qPCR.
   * Se crea una solicitud nueva en Kea con el MISMO examen (perfiles, agentes, datos clínicos y
   * veterinario de la original), marcada como complemento de la original y sin valor a facturar.
   * La orden original no cambia: el complemento queda guardado dentro de ella con su propio estado.
   */
  async requestMissingSampleCollection(patientId, orderId, input = {}) {
    const patient = patientsStore.find((p) => p.id === patientId);
    if (!patient) throw httpError('Paciente no encontrado', 404);

    const sameCode = (o) => orderHasCode(o, orderId);
    const active = sameCode(patient.activeExamOrder) ? patient.activeExamOrder : null;
    const historic = active ? null : (patient.qpcrExams || []).find(sameCode);
    const order = active || historic;
    if (!order) throw httpError('No se encontró la solicitud. Actualiza la ficha del paciente.', 404);
    if (order.isCancelled) throw httpError('La solicitud está cancelada.', 409);

    const codigo = order.solicitudCodigo || (String(order.id || '').startsWith('SOL-') ? order.id : null) || order.orderId;
    if (!codigo) throw httpError('Esta solicitud no está registrada en el laboratorio; no se puede pedir la recolección de faltantes.', 400);
    const keaRecord = await findKeaSolicitudRecord({ solicitudCodigo: codigo });
    if (!keaRecord) throw httpError('La solicitud no aparece en la base de datos del laboratorio. Intenta de nuevo en un minuto.', 409);

    const estadoCatalog = await keaService.fetchEstadoMuestraFromKea();
    const statusInfo = keaService.resolveKeaSampleStatus(keaRecord.ESTADO, estadoCatalog, order.currentStep || 0);
    if (String(statusInfo.visibleLabel || '').toLowerCase() !== 'parcial') {
      throw httpError('Solo se puede pedir la recolección de faltantes mientras la solicitud está en recepción parcial.', 409);
    }

    const pending = (order.missingSampleRequests || []).find((r) => !r.isCancelled && /solicitud creada|orden creada/i.test(String(r.status || '')));
    if (pending) {
      throw httpError(`Ya hay una recolección de faltantes pendiente (${pending.codigo}). Espera a que logística la recoja.`, 409);
    }

    const samples = (Array.isArray(input.samples) ? input.samples : [])
      .map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 120))
      .filter(Boolean)
      .filter((s, i, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i)
      .slice(0, 10);
    if (samples.length === 0) throw httpError('Indica qué muestras faltan.', 400);
    const notes = String(input.notes || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.sampleCollectionDate || '')) ? input.sampleCollectionDate : null;
    const time = /^\d{2}:\d{2}$/.test(String(input.sampleCollectionTime || '')) ? input.sampleCollectionTime : null;
    const who = String(input.requestedBy || '').trim().slice(0, 120) || order.requestedBy || patient.attendingVet || '';

    const clinicNit = cleanNumber(patient.clinicNit || patient.nit || keaRecord.VETERINARIA);
    const clinic = (patient.clinicId && clinicService.getById(patient.clinicId))
      || clinicService.getAll().find((c) => clinicNit && cleanNumber(c.nit || c.cedula) === clinicNit)
      || null;

    // El examen es el mismo de la solicitud original: perfiles de la orden local o, si no están, los de Kea
    const profiles = Array.isArray(order.profiles) && order.profiles.length > 0 ? order.profiles : null;
    const perfilKea = String(keaRecord.PERFIL_NOMBRE || keaRecord.PERFIL || '').trim();
    const examData = {
      requestCategory: 'qpcr',
      testName: order.testName || (perfilKea ? `qPCR · ${perfilKea}` : 'Panel qPCR'),
      profiles: profiles || undefined,
      targets: profiles ? undefined : (keaRecord.AGENTES_FINALES || order.targets || ''),
      sampleType: samples.join(', '),
      sampleCollectionDate: date,
      sampleCollectionTime: time,
      urgency: order.priority || keaRecord.TIPO_SOLICITUD || '',
      consultationType: order.consultationType,
      generalCondition: order.generalCondition,
      syndromes: order.syndromes || [],
      findings: order.findings || [],
      cuadroHematico: order.cuadroHematico || undefined,
      historiaClinica: order.historiaClinica || undefined,
      requestedBy: order.requestedBy || who,
      vetCode: keaRecord.VETERINARIO || undefined,
      clinic,
      clinicNit,
      clinicAddress: keaRecord.DIRECCION_RECOLECCION || undefined,
      clinicCity: keaRecord.CIUDAD || undefined,
      clinicPhone: keaRecord.TELEFONO_CONTACTO || undefined,
      clinicEmail: keaRecord.CORREO_REPORTE || undefined,
      zonaRecoleccion: keaRecord.ZONA || '',
      totalPrice: 0,
      clinicalObservations: notes,
      missingSamplesOf: {
        codigo,
        codigoMuestra: keaRecord.CODIGO_MUESTRA || order.keaCodigoMuestra || '',
        samples,
        requestedBy: who,
      },
    };

    const created = await keaService.createSolicitudMuestraInKea(patient, examData);
    const reachedKea = Boolean(created && (created.workflowStarted || created.id));
    if (!reachedKea) {
      throw httpError('El laboratorio no recibió la solicitud de recolección. Intenta de nuevo en unos minutos.', 502);
    }

    const entry = {
      codigo: created.CODIGO,
      keaRecordId: created.id || null,
      workflowStarted: Boolean(created.workflowStarted),
      samples,
      notes,
      sampleCollectionDate: date,
      sampleCollectionTime: time,
      requestedBy: who,
      createdAtIso: new Date().toISOString(),
      requestedAt: bogotaStamp(),
      status: 'Solicitud creada',
      isCancelled: false,
    };
    order.missingSampleRequests = [...(order.missingSampleRequests || []), entry];
    // También en el historial del examen: la orden activa se reemplaza cuando se pide otro examen
    if (active) {
      const examEntry = (patient.qpcrExams || []).find(sameCode);
      if (examEntry && examEntry !== order) {
        examEntry.missingSampleRequests = [...(examEntry.missingSampleRequests || []), { ...entry }];
      }
    }

    // Nota en la solicitud original para que el laboratorio vea el vínculo
    try {
      await keaService.updateSolicitudMuestraInKea(keaRecord.id, {
        OBSERVACIONES: appendNote(
          keaRecord.OBSERVACIONES,
          `Recolección de muestras faltantes solicitada desde el portal (${bogotaStamp()}): ${created.CODIGO} — ${samples.join(', ')}`
        ),
      });
    } catch (err) {
      console.warn('[Faltantes] No se pudo anotar la solicitud original en Kea:', err.message);
    }

    savePatientsToDisk();
    return { request: entry, order, patient: { ...patient, age: calculateAgeFromBirthDate(patient.birthDate) } };
  },

  /**
   * Cambia el perfil y/o los agentes de la solicitud qPCR activa dentro de los primeros 20 minutos.
   * El precio se recalcula aquí con la regla del laboratorio (utils/agentChangePricing.js), por perfil:
   * un cambio gratis; 1er adicional $30.000; 2º adicional al valor neto del agente; máximo dos adicionales.
   * body.profiles: [{ id, agents: [agentes base con los reemplazos aplicados], extraAgents: [] }]
   */
  async editExamOrderProfiles(patientId, orderId, { profiles, samplesConfirmed, requestedBy = '' } = {}) {
    if (!Array.isArray(profiles) || profiles.length === 0) throw httpError('Selecciona al menos un perfil.', 400);
    if (profiles.length > 5) throw httpError('Una solicitud admite máximo 5 perfiles.', 400);
    if (samplesConfirmed !== true) throw httpError('Confirma que cuentas con las muestras que requiere el perfil.', 400);

    const { patient, order, keaRecord } = await loadEditableOrder(patientId, orderId, 'edit');

    const catalog = await qpcrService.getAllProfiles({});
    const seenProfiles = new Set();
    const seenAgents = new Set();
    let replacements = 0;
    let addedCount = 0;
    let baseTotal = 0;
    let changesCost = 0;
    const netPendingProfiles = [];

    const resolved = profiles.map((input) => {
      const cat = catalog.find((c) => c.id === input?.id);
      if (!cat) throw httpError('Uno de los perfiles seleccionados no existe en el catálogo.', 400);
      if (seenProfiles.has(cat.id)) throw httpError(`El perfil ${cat.title} está repetido.`, 400);
      seenProfiles.add(cat.id);

      const originalAgents = Array.isArray(cat.agents) ? cat.agents : [];
      const requested = Array.isArray(input.agents) ? input.agents : [];
      let profileReplacements = 0;
      const customAgents = originalAgents.map((orig, idx) => {
        const next = cleanAgent(requested[idx]) || orig;
        if (normText(next) !== normText(orig)) profileReplacements += 1;
        return next;
      });
      const extraAgents = [];
      (Array.isArray(input.extraAgents) ? input.extraAgents : []).forEach((a) => {
        const name = cleanAgent(a);
        if (name && !extraAgents.some((x) => normText(x) === normText(name))) extraAgents.push(name);
      });
      const charges = profileChangeCharges(profileReplacements, extraAgents.length);
      if (charges.overLimit) {
        throw httpError(`${cat.title}: se permite un cambio de agente gratis y máximo dos adicionales por perfil.`, 400);
      }
      replacements += profileReplacements;
      addedCount += extraAgents.length;
      changesCost += charges.knownCost;
      if (charges.netPending) netPendingProfiles.push(cat.title);

      // Sin agentes duplicados en la orden final (igual que el formulario)
      const agents = [...customAgents, ...extraAgents].filter((ag) => {
        const key = normText(ag);
        if (!key || seenAgents.has(key)) return false;
        seenAgents.add(key);
        return true;
      });

      const price = Number(cat.basePrice ?? cat.price ?? 0) || 0;
      baseTotal += price;
      return {
        id: cat.id,
        title: cat.title,
        type: cat.type || 'Amplio',
        price,
        agents,
        customAgents,
        extraAgents,
        originalAgents,
        samples: Array.isArray(cat.samples) ? cat.samples : [],
      };
    });

    // Costo conocido de los cambios; el 2º adicional de un perfil (valor neto del agente) lo confirma el laboratorio
    const additionalCost = changesCost;
    const finalTotal = baseTotal + additionalCost;
    const sampleNames = [...new Set(resolved.flatMap((p) => p.samples.map((s) => s.name)).filter(Boolean))];
    const allOriginal = resolved.flatMap((p) => p.originalAgents);
    const allFinal = resolved.flatMap((p) => p.agents);
    const removed = allOriginal.filter((a) => !allFinal.some((f) => normText(f) === normText(a)));
    const added = allFinal.filter((a) => !allOriginal.some((o) => normText(o) === normText(a)));
    const titles = resolved.map((p) => p.title).join(' + ');

    if (keaRecord) {
      const who = String(requestedBy || '').trim().slice(0, 120) || 'el médico veterinario';
      const netNote = netPendingProfiles.length
        ? ` · Pendiente cobrar al valor neto del agente el 2º adicional en: ${netPendingProfiles.join(', ')}`
        : '';
      const note = `Editada desde el portal por ${who} (${bogotaStamp()}): ${order.testName || 'perfil anterior'} → ${titles}${netNote}`;
      const fields = {
        PERFIL: resolved.map((p) => p.id).join(' + '),
        AGENTES_PERFIL_ORIGINAL: allOriginal.join('; '),
        AGENTES_QUITADOS: removed.join('; '),
        AGENTES_AGREGADOS: added.join('; '),
        AGENTES_FINALES: allFinal.join('; '),
        CAMBIOS_PERFIL: String(replacements),
        MUESTRAS_CONFIRMADAS: sampleNames.join(', '),
        OBSERVACIONES: appendNote(keaRecord.OBSERVACIONES, note),
      };
      // El valor solo se actualiza si Kea ya lo tenía calculado (hoy los perfiles llegan con precio 0)
      if (Number(keaRecord.VALOR_BRUTO) > 0) fields.VALOR_BRUTO = finalTotal;
      try {
        await keaService.updateSolicitudMuestraInKea(keaRecord.id, fields);
      } catch (err) {
        // PERFIL puede ser una referencia a un solo perfil: se reintenta con el primero
        if (resolved.length > 1 && /perfil/i.test(err.message || '')) {
          await keaService.updateSolicitudMuestraInKea(keaRecord.id, { ...fields, PERFIL: resolved[0].id });
        } else {
          throw err;
        }
      }
    }

    order.profiles = resolved;
    order.testName = titles;
    order.targets = allFinal.join(', ');
    order.totalPrice = `$${finalTotal.toLocaleString('es-CO')}`;
    order.replacementCount = replacements;
    order.addedAgentsCount = addedCount;
    order.additionalCost = additionalCost;
    order.netValuePendingProfiles = netPendingProfiles;
    order.sampleType = sampleNames.join(', ') || order.sampleType;
    order.editCount = (order.editCount || 0) + 1;
    order.editedAt = new Date().toISOString();

    const exam = (patient.qpcrExams || []).find((ex) => ex.orderId === order.id || ex.id === order.examCode);
    if (exam) {
      exam.testName = titles;
      exam.sampleType = order.sampleType;
      exam.agents = allFinal.map((name) => ({ name, isPositive: false, result: 'En análisis molecular', ct: 'Pendiente', load: 'En cola' }));
    }

    savePatientsToDisk();
    return { order, patient: { ...patient, age: calculateAgeFromBirthDate(patient.birthDate) } };
  },

  async createPatient(data) {
    let keaPatient = null;
    try {
      keaPatient = await keaService.createPatientInKea(data);
    } catch (err) {
      console.warn('Advertencia al registrar paciente en Kea Tools:', err.message);
    }

    let maxNum = 0;
    for (const p of patientsStore) {
      if (p.id && typeof p.id === 'string') {
        const m = p.id.match(/^PAC-(\d+)$/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      }
    }
    const newId = `PAC-${String(maxNum + 1).padStart(3, '0')}`;
    const birthDate = data.birthDate || '2025-01-01';

    // Determinar especie: Canino, Felino u Otro personalizado
    let resolvedSpecies = data.species || 'Canino';
    if (resolvedSpecies === 'Otro' && data.otherSpecies) {
      resolvedSpecies = data.otherSpecies.trim();
    }

    // Datos del tutor ingresados en primer lugar
    const ownerFirstName = data.ownerFirstName || data.owner?.firstName || '';
    const ownerLastName = data.ownerLastName || data.owner?.lastName || '';
    const fullOwnerName = `${ownerFirstName} ${ownerLastName}`.trim() || data.ownerName || 'Propietario';

    // Apellido heredado quemado
    const patientLastName = ownerLastName || data.lastName || '';

    const newPatient = {
      id: keaPatient ? keaPatient.id : newId,
      keaRecordId: keaPatient?.keaRecordId || null,
      name: data.name,
      lastName: patientLastName,
      fullName: `${data.name || ''} ${patientLastName}`.trim(),
      avatar: resolvedSpecies.toLowerCase().includes('felin') ? '🐱' : resolvedSpecies.toLowerCase().includes('canin') ? '🐶' : '🐾',
      species: resolvedSpecies,
      breed: data.breed || 'Mestizo',
      sex: data.sex || 'Hembra',
      birthDate: birthDate,
      weight: data.weight || 'Sin registrar',
      clinicId: data.clinicId || (data.clinicNit ? `kea-vet-${cleanNumber(data.clinicNit)}` : null),
      clinicNit: cleanNumber(data.clinicNit || data.nit || data.codigoSedeNit),
      nit: cleanNumber(data.clinicNit || data.nit || data.codigoSedeNit),
      veterinaria: cleanNumber(data.clinicNit || data.nit || data.codigoSedeNit),
      codigoSedeNit: data.codigoSedeNit || (data.clinicNit ? `#nit-${cleanNumber(data.clinicNit)}` : '#nit-1'),
      sedeId: data.sedeId || 'sede-principal-80',
      sedeNombre: data.sedeNombre || 'Sede Principal - Calle 80',
      owner: {
        firstName: ownerFirstName,
        lastName: ownerLastName,
        name: fullOwnerName,
        documentType: data.ownerDocumentType || data.owner?.documentType || 'C.C.',
        documentNumber: data.ownerDocumentNumber || data.owner?.documentNumber || data.ownerDocument || data.owner?.document || '',
        document: data.ownerDocumentNumber ? `${data.ownerDocumentType || 'C.C.'} ${data.ownerDocumentNumber}` : (data.ownerDocument || data.owner?.document || ''),
        phone: data.ownerPhone || data.owner?.phone || '',
        emergencyPhone: data.ownerEmergencyPhone || data.owner?.emergencyPhone || '',
        email: data.ownerEmail || data.owner?.email || '',
        department: data.ownerDepartment || data.owner?.department || '',
        city: data.ownerCity || data.owner?.city || '',
        address: data.ownerAddress || data.owner?.address || '',
        stratum: data.ownerStratum || data.owner?.stratum || 'Estrato 3',
        hasVetPlus: Boolean(data.ownerHasVetPlus ?? data.owner?.hasVetPlus),
        vetPlusCode: data.ownerVetPlusCode || data.owner?.vetPlusCode || '',
      },
      riskFactors: {
        habitat: data.habitat || data.riskFactors?.habitat || '', // sin dato hasta que se responda
        housingArea: data.housingArea || data.riskFactors?.housingArea || '',
        housingType: data.housingType || data.riskFactors?.housingType || '',
        contactOutside: data.contactOutside || data.riskFactors?.contactOutside || { hasContact: false, contactType: '' },
        // Sí / No / sin responder: sin respuesta se guarda null, no "No"
        livesWithOtherAnimals: triState(data.livesWithOtherAnimals ?? data.riskFactors?.livesWithOtherAnimals),
        cohabitingSpecies: data.cohabitingSpecies || data.riskFactors?.cohabitingSpecies || [],
        recentTravel: triState(data.recentTravel ?? data.riskFactors?.recentTravel),
        recentTravelDetails: data.recentTravelDetails || data.riskFactors?.recentTravelDetails || '',
        ruralAccess: Boolean(data.ruralAccess ?? data.riskFactors?.ruralAccess),
        parasiteExposure: Boolean(data.parasiteExposure ?? data.riskFactors?.parasiteExposure),
        outdoorWater: Boolean(data.outdoorWater ?? data.riskFactors?.outdoorWater),
        coastalRescue: Boolean(data.coastalRescue ?? data.riskFactors?.coastalRescue),
        coastalRescueLocation: (data.coastalRescue ?? data.riskFactors?.coastalRescue)
          ? (data.coastalRescueLocation || data.riskFactors?.coastalRescueLocation || '')
          : '',
        otherRiskFactors: data.otherRiskFactors || data.riskFactors?.otherRiskFactors || '',
      },
      medicalAdmission: {
        isAsymptomatic: Boolean(data.isAsymptomatic ?? data.medicalAdmission?.isAsymptomatic),
        symptoms: data.symptoms || data.medicalAdmission?.symptoms || [],
        otherSymptoms: data.otherSymptoms || data.medicalAdmission?.otherSymptoms || '',
        physicalFindings: data.physicalFindings || data.medicalAdmission?.physicalFindings || '',
        consultationType: data.consultationType || data.medicalAdmission?.consultationType || 'Consulta',
        generalCondition: data.generalCondition || data.medicalAdmission?.generalCondition || 'Estable',
        vaccinationStatus: data.vaccinationStatus || data.medicalAdmission?.vaccinationStatus || 'No registrado',
        lastVaccinationDate: (data.vaccinationStatus === 'Desconocido' || data.medicalAdmission?.vaccinationStatus === 'Desconocido')
          ? ''
          : (data.lastVaccinationDate || data.medicalAdmission?.lastVaccinationDate || ''),
        dewormingStatus: data.dewormingStatus || data.medicalAdmission?.dewormingStatus || 'No registrado',
        lastDewormingDate: (data.dewormingStatus === 'Desconocido' || data.medicalAdmission?.dewormingStatus === 'Desconocido')
          ? ''
          : (data.lastDewormingDate || data.medicalAdmission?.lastDewormingDate || ''),
        preventionNotes: data.preventionNotes || data.medicalAdmission?.preventionNotes || '',
        hasMicrochip: Boolean(data.hasMicrochip ?? data.medicalAdmission?.hasMicrochip),
        microchipNumber: data.microchipNumber || data.medicalAdmission?.microchipNumber || '',
        hasTraveledAbroad: Boolean(data.hasTraveledAbroad ?? data.medicalAdmission?.hasTraveledAbroad),
        lastCountryVisited: data.lastCountryVisited || data.medicalAdmission?.lastCountryVisited || '',
      },
      status: data.status || 'activo',
      isSterilized: Boolean(data.isSterilized),
      hasAllergies: Boolean(data.hasAllergies),
      allergies: data.hasAllergies ? (data.allergies || 'Alergia reportada') : '',
      medicalBackground: data.medicalBackground || 'Sin antecedentes médicos previos reportados.',
      lastVisit: new Date().toLocaleDateString('es-ES'),
      attendingVet: realVetName(data.attendingVet) || realVetName(keaPatient?.attendingVet),
      notes: data.notes || '',
      healthMetrics: {
        weightHistory: data.weight ? [{ date: new Date().toLocaleDateString('es-ES'), weight: data.weight }] : [],
        vitalSigns: {
          heartRate: data.vitalSigns?.heartRate || data.vitalSignsHeartRate || 'No registrada',
          temperature: data.vitalSigns?.temperature || data.vitalSignsTemp || 'No registrada',
          respiratoryRate: data.vitalSigns?.respiratoryRate || data.vitalSignsResp || 'No registrada',
          mucosa: data.vitalSigns?.mucosa || data.vitalSignsMucosa || 'No registrada',
          capillaryRefillTime: data.vitalSigns?.capillaryRefillTime || data.vitalSignsCapillaryRefillTime || 'No registrado',
        },
        lastDiagnosticScore: 'Sin registros previos',
      },
      cuadroHematico: data.cuadroHematico || null,
      consultations: [
        {
          id: `CON-${Date.now().toString().slice(-4)}`,
          date: new Date().toLocaleDateString('es-ES'),
          vet: realVetName(data.attendingVet) || realVetName(keaPatient?.attendingVet),
          reason: data.consultationType ? `Ingreso por ${data.consultationType}` : 'Apertura de expediente',
          diagnosis: data.physicalFindings || 'Evaluación inicial.',
          treatment: 'Apertura de ficha clínica y anamnesis.',
        },
      ],
      qpcrExams: [],
      // Si el usuario marcó solicitar qPCR, pasará al flujo interactivo de diagnóstico para crear la orden real
      activeExamOrder: null,
      createdAt: new Date().toISOString(),
    };

    patientsStore.unshift(newPatient);
    savePatientsToDisk();

    return {
      ...newPatient,
      age: calculateAgeFromBirthDate(newPatient.birthDate),
    };
  },

  /**
   * Pre-registro hecho por el tutor desde el QR de la veterinaria (sin sesión).
   * En Kea el paciente queda "activo" (Kea solo admite activo/inactivo); en el portal queda
   * "pendiente por atención" hasta que el médico lo atienda. Ese estado local se conserva
   * en la sincronización porque Kea no lo modifica.
   */
  async createFromIntake(clinic, data) {
    const nit = cleanNumber(clinic.nit || clinic.cedula);
    const docNumber = String(data.ownerDocumentNumber || '').trim();

    // Reenvío del mismo formulario: no duplicar al paciente pendiente
    const duplicate = patientsStore.find((p) =>
      p.status === 'pendiente por atención' &&
      p.intake?.source === 'qr' &&
      (p.clinicId === clinic.id || (nit && cleanNumber(p.clinicNit) === nit)) &&
      String(p.owner?.documentNumber || '').trim() === docNumber &&
      String(p.name || '').trim().toLowerCase() === String(data.name || '').trim().toLowerCase()
    );
    if (duplicate) return { patient: duplicate, duplicate: true };

    const sede = Array.isArray(clinic.sedes) && clinic.sedes[0] ? clinic.sedes[0] : null;
    const created = await this.createPatient({
      ...data,
      lastName: data.ownerLastName, // la mascota lleva el apellido del tutor
      ownerName: `${data.ownerFirstName} ${data.ownerLastName}`.trim(),
      ownerDocument: `${data.ownerDocumentType} ${docNumber}`.trim(),
      clinicId: clinic.id,
      clinicNit: nit,
      sedeId: sede?.id || undefined,
      sedeNombre: sede?.nombreSede || undefined,
      codigoSedeNit: sede?.codigoSedeNit || (nit ? `#nit-${nit}` : undefined),
      attendingVet: 'Por asignar',
      status: 'activo', // Valor que Kea acepta
      medicalBackground: 'Pre-registro del tutor: pendiente de valoración clínica.',
    });

    const stored = patientsStore.find((p) => p.id === created.id);
    if (stored) {
      stored.status = 'pendiente por atención';
      stored.lastKeaStatus = 'activo';
      stored.intake = { source: 'qr', submittedAt: new Date().toISOString(), consentAt: data.consentAt };
      stored.consultations = [];
      savePatientsToDisk();
    }
    return { patient: stored || created, duplicate: false };
  },

  async deletePatient(id) {
    const index = patientsStore.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new Error('Paciente no encontrado');
    }
    const currentPatient = patientsStore[index];
    if (currentPatient.keaRecordId) {
      try {
        await keaService.deletePatientInKea(currentPatient.keaRecordId);
      } catch (err) {
        console.warn('Advertencia al eliminar en Kea Tools:', err.message);
      }
    }
    patientsStore.splice(index, 1);
    savePatientsToDisk();
    return { success: true, message: 'Paciente eliminado exitosamente' };
  },

  async testKeaConnection() {
    return await keaService.testConnection();
  },

  async syncPatientsWithKeaIfStale() {
    if (PAUSE_DATABASE_CONNECTION) return { updated: 0 };
    const now = Date.now();
    if (lastPatientsKeaSyncTs && now - lastPatientsKeaSyncTs < PATIENTS_KEA_SYNC_TTL_MS) {
      return { updated: 0, cached: true };
    }
    if (patientsKeaSyncPromise) {
      return patientsKeaSyncPromise;
    }
    patientsKeaSyncPromise = this.syncPatientsWithKea({ skipForceSampleSync: true })
      .catch((err) => {
        console.warn('[Kea DB] Aviso en re-sincronización periódica de pacientes:', err.message);
        return { updated: 0 };
      })
      .finally(() => {
        patientsKeaSyncPromise = null;
      });
    return patientsKeaSyncPromise;
  },

  async syncPatientsWithKea(options = {}) {
    const skipForceSampleSync = Boolean(options?.skipForceSampleSync);
    if (PAUSE_DATABASE_CONNECTION) {
      console.log('[Kea DB] Conexión a base de datos externa pausada temporalmente (PAUSE_DATABASE_CONNECTION = true). Usando datos quemados de demostración.');
      hasInitialKeaSyncCompleted = true;
      return {
        success: true,
        totalInKea: 0,
        added: 0,
        updated: 0,
        totalLocal: patientsStore.length,
        patients: patientsStore.map((p) => ({
          ...p,
          age: calculateAgeFromBirthDate(p.birthDate),
        })),
      };
    }
    const result = await keaService.fetchPatientsFromKea();
    if (result && result.patients && result.patients.length > 0) {
      let added = 0;
      let updated = 0;
      result.patients.forEach((keaPat) => {
        const existingIdx = patientsStore.findIndex(
          (p) => p.id === keaPat.id || (
            p.name.toLowerCase() === keaPat.name.toLowerCase() &&
            p.lastName.toLowerCase() === keaPat.lastName.toLowerCase()
          )
        );
        if (existingIdx !== -1) {
          const current = patientsStore[existingIdx];
          const currentAttending = current.attendingVet;
          const keaAttending = keaPat.attendingVet;
          const resolvedAttending = (currentAttending && currentAttending !== 'Dr. Asignado')
            ? currentAttending
            : (keaAttending || currentAttending);

          const prevKeaStatus = current.lastKeaStatus;
          const keaStatusChanged = prevKeaStatus !== undefined
            ? keaPat.status !== prevKeaStatus
            : (!current.status || ['activo', 'inactivo'].includes(String(current.status).toLowerCase()));
          const resolvedStatus = keaStatusChanged ? keaPat.status : (current.status || keaPat.status);

          patientsStore[existingIdx] = {
            ...current,
            ...keaPat,
            status: resolvedStatus,
            lastKeaStatus: keaPat.status,
            // Conservar información enriquecida local/histórica que Kea no almacena
            name: current.name || keaPat.name,
            lastName: (current.lastName && !current.lastName.includes('PRUEBA')) ? current.lastName : (keaPat.lastName || current.lastName),
            fullName: (current.fullName && !current.fullName.includes('(PRUEBA)')) ? current.fullName : (keaPat.fullName || current.fullName),
            attendingVet: resolvedAttending,
            owner: {
              ...keaPat.owner,
              ...(current.owner || {}),
              name: (current.owner?.name && !current.owner.name.startsWith('PROP-')) ? current.owner.name : (keaPat.owner?.name || current.owner?.name),
            },
            riskFactors: {
              ...keaPat.riskFactors,
              ...(current.riskFactors || {}),
            },
            medicalAdmission: {
              ...keaPat.medicalAdmission,
              ...(current.medicalAdmission || {}),
              cuadroHematico: current.medicalAdmission?.cuadroHematico || current.cuadroHematico || null,
              historiaClinica: current.medicalAdmission?.historiaClinica || current.historiaClinica || null,
            },
            healthMetrics: {
              ...keaPat.healthMetrics,
              ...(current.healthMetrics || {}),
              weightHistory: current.healthMetrics?.weightHistory || (keaPat.weight && keaPat.weight !== 'Sin registrar' ? [{ date: keaPat.lastVisit || 'Hoy', weight: keaPat.weight }] : []),
              vitalSignsHistory: current.healthMetrics?.vitalSignsHistory || [],
              vitalSigns: current.healthMetrics?.vitalSigns || {
                heartRate: 'No registrada',
                temperature: 'No registrada',
                respiratoryRate: 'No registrada',
                mucosa: 'No registrada',
              },
            },
            activeExamOrder: current.activeExamOrder || keaPat.activeExamOrder || null,
            consultations: (current.consultations && current.consultations.length > 0) ? current.consultations : (keaPat.consultations || []),
            qpcrExams: current.qpcrExams || [],
            clinicalExams: current.clinicalExams || [],
            microbiotaExams: current.microbiotaExams || [],
            documents: current.documents || [],
            clinicalDocuments: current.clinicalDocuments || [],
            voiceRecordings: current.voiceRecordings || [],
            auditHistory: current.auditHistory || [],
          };
          updated++;
        } else {
          patientsStore.unshift({
            ...keaPat,
            lastKeaStatus: keaPat.status,
          });
          added++;
        }
      });

      await this.syncSampleStatusesWithKea(!skipForceSampleSync);
      savePatientsToDisk();
      hasInitialKeaSyncCompleted = true;
      lastPatientsKeaSyncTs = Date.now();

      return {
        success: true,
        totalInKea: result.count,
        added,
        updated,
        totalLocal: patientsStore.length,
        patients: patientsStore.map((p) => ({
          ...p,
          age: calculateAgeFromBirthDate(p.birthDate),
        })),
      };
    }

    await this.syncSampleStatusesWithKea(!skipForceSampleSync);
    savePatientsToDisk();
    hasInitialKeaSyncCompleted = true;
    lastPatientsKeaSyncTs = Date.now();

    return {
      success: true,
      totalInKea: 0,
      added: 0,
      updated: 0,
      totalLocal: patientsStore.length,
      patients: patientsStore.map((p) => ({
        ...p,
        age: calculateAgeFromBirthDate(p.birthDate),
      })),
    };
  },

  /**
   * Sincroniza los estados de las muestras desde Kea (SOLICITUD_MUESTRA + ESTADO_MUESTRA)
   * respetando el campo VISIBLE_MV para no exponer estados internos al veterinario.
   */
  async syncSampleStatusesWithKea(force = false) {
    if (PAUSE_DATABASE_CONNECTION) return { updated: 0 };
    const now = Date.now();
    if (!force && lastSampleStatusSyncTs && (now - lastSampleStatusSyncTs < SAMPLE_STATUS_SYNC_TTL_MS)) {
      return { updated: 0, cached: true };
    }
    if (sampleStatusSyncPromise) {
      return sampleStatusSyncPromise;
    }

    sampleStatusSyncPromise = (async () => {
      try {
        const [estadoCatalog, solicitudes] = await Promise.all([
          keaService.fetchEstadoMuestraFromKea(force),
          keaService.fetchSolicitudesMuestraFromKea(),
        ]);

        if (!Array.isArray(solicitudes) || solicitudes.length === 0) {
          lastSampleStatusSyncTs = Date.now();
          return { updated: 0 };
        }

        const byCode = new Map();
        const latestByPatient = new Map();
        const solicitudesByPatient = new Map();
        // Solicitud más reciente de cada paciente que trae signos vitales (columnas de SOLICITUD_MUESTRA)
        const latestVitalsByPatient = new Map();

        const sortedSolicitudes = [...solicitudes].sort((a, b) => {
          const da = a.FECHA_CREACION ? new Date(a.FECHA_CREACION).getTime() : 0;
          const db = b.FECHA_CREACION ? new Date(b.FECHA_CREACION).getTime() : 0;
          if (db !== da) return db - da;
          return (Number(b.id) || 0) - (Number(a.id) || 0);
        });

        for (const sol of sortedSolicitudes) {
          const code = String(sol.CODIGO || '').trim();
          if (code) byCode.set(code, sol);
          const patCode = String(sol.PACIENTE || '').trim();
          if (patCode && !latestByPatient.has(patCode)) {
            latestByPatient.set(patCode, sol);
          }
          if (patCode && code) {
            if (!solicitudesByPatient.has(patCode)) solicitudesByPatient.set(patCode, []);
            solicitudesByPatient.get(patCode).push(sol);
          }
          if (patCode && !latestVitalsByPatient.has(patCode)) {
            const vitals = vitalSignsFromKeaSolicitud(sol);
            if (vitals) latestVitalsByPatient.set(patCode, { sol, vitals });
          }
        }

        let updatedCount = 0;

        for (const patient of patientsStore) {
          // Signos vitales del último control desde Kea. No pisa una consulta/edición local más reciente.
          const keaVitals = patient.id ? latestVitalsByPatient.get(String(patient.id).trim()) : null;
          if (keaVitals) {
            const solMs = Date.parse(keaVitals.sol.FECHA_CREACION || '');
            const solTime = Number.isFinite(solMs) ? solMs : 0;
            const current = patient.healthMetrics?.vitalSigns || {};
            const localHasVitals = Object.keys(KEA_VITAL_COLUMNS).some((k) => realVitalValue(current[k]));
            // Ya aplicada = misma solicitud y mismos valores que se aplicaron la vez anterior
            const sameSolicitud = patient.healthMetrics?.vitalSignsKeaSolicitud === keaVitals.sol.CODIGO;
            const alreadyApplied = sameSolicitud &&
              JSON.stringify(patient.healthMetrics?.vitalSignsKeaValues || null) === JSON.stringify(keaVitals.vitals);
            // Solicitud nueva: solo si es más reciente que lo local. Corrección de la misma solicitud en Kea:
            // se aplica mientras no haya una consulta/edición local posterior (que deja la marca más nueva).
            const localMs = localVitalsUpdatedMs(patient);
            const newerThanLocal = sameSolicitud ? solTime >= localMs : solTime > localMs;
            if (!alreadyApplied && (!localHasVitals || newerThanLocal)) {
              if (!patient.healthMetrics) patient.healthMetrics = {};
              patient.healthMetrics.vitalSigns = { ...current, ...keaVitals.vitals };
              patient.healthMetrics.vitalSignsUpdatedAt = solTime ? new Date(solTime).toISOString() : new Date().toISOString();
              patient.healthMetrics.vitalSignsKeaSolicitud = keaVitals.sol.CODIGO || null;
              patient.healthMetrics.vitalSignsKeaValues = keaVitals.vitals;
              const history = Array.isArray(patient.healthMetrics.vitalSignsHistory) ? patient.healthMetrics.vitalSignsHistory : [];
              if (!history.some((h) => h.examCode && h.examCode === keaVitals.sol.CODIGO)) {
                patient.healthMetrics.vitalSignsHistory = [
                  {
                    id: `VS-KEA-${keaVitals.sol.CODIGO || keaVitals.sol.id}`,
                    date: formatKeaIsoDate(keaVitals.sol.FECHA_CREACION) || 'Sin fecha',
                    temperature: keaVitals.vitals.temperature || 'N/A',
                    heartRate: keaVitals.vitals.heartRate || 'N/A',
                    respiratoryRate: keaVitals.vitals.respiratoryRate || 'N/A',
                    mucosa: keaVitals.vitals.mucosa || 'N/A',
                    capillaryRefillTime: keaVitals.vitals.capillaryRefillTime || 'N/A',
                    source: 'Solicitud de examen (Kea)',
                    examCode: keaVitals.sol.CODIGO || null,
                  },
                  ...history,
                ];
              }
              updatedCount++;
            }
          }

          const activeOrder = patient.activeExamOrder;
          let matchedSol = null;

          if (activeOrder) {
            const lookupKeys = [activeOrder.solicitudCodigo, activeOrder.id, activeOrder.examCode]
              .map((k) => String(k || '').trim())
              .filter(Boolean);
            const directKey = lookupKeys.find((k) => byCode.has(k));
            if (directKey) {
              matchedSol = byCode.get(directKey);
            } else {
              matchedSol = findKeaSolicitudForOrder(patient, activeOrder, solicitudesByPatient, byCode);
            }
            // El código visible del examen es siempre el CODIGO de SOLICITUD_MUESTRA en Kea
            if (matchedSol?.CODIGO && adoptKeaSolicitudCode(patient, activeOrder, matchedSol.CODIGO)) {
              updatedCount++;
            }
          } else if (patient.id && latestByPatient.has(String(patient.id).trim())) {
            // Solo crear activeExamOrder desde Kea si el paciente aún no tiene orden activa
            matchedSol = latestByPatient.get(String(patient.id).trim());
          }

          // Sincronizar también cualquier examen histórico en qpcrExams que exista en Kea
          if (Array.isArray(patient.qpcrExams)) {
            for (const ex of patient.qpcrExams) {
              const exKey = String(ex.solicitudCodigo || ex.id || ex.orderId || '').trim();
              if (!exKey || !byCode.has(exKey)) continue;
              const solForEx = byCode.get(exKey);
              const exStatusInfo = keaService.resolveKeaSampleStatus(solForEx.ESTADO, estadoCatalog, 0);
              if (ex.status !== exStatusInfo.visibleLabel) {
                ex.status = exStatusInfo.visibleLabel;
                updatedCount++;
              }
              // receivedAt empieza como "Pendiente (en recepción)": se reemplaza en cuanto Kea tenga la fecha
              const exIngreso = formatIngresoLab(solForEx);
              if (exIngreso && ex.receivedAt !== exIngreso) {
                ex.receivedAt = exIngreso;
                updatedCount++;
              }
            }
          }

          // Estado de cada recolección de muestras faltantes (es una solicitud propia en Kea)
          for (const holder of [activeOrder, ...(Array.isArray(patient.qpcrExams) ? patient.qpcrExams : [])]) {
            for (const req of holder?.missingSampleRequests || []) {
              const sol = req.codigo ? byCode.get(String(req.codigo).trim()) : null;
              if (!sol) continue;
              const info = keaService.resolveKeaSampleStatus(sol.ESTADO, estadoCatalog, 0);
              if (req.status !== info.visibleLabel || Boolean(req.isCancelled) !== Boolean(info.isCancelled)) {
                req.status = info.visibleLabel;
                req.isCancelled = Boolean(info.isCancelled);
                updatedCount++;
              }
            }
          }

          if (!matchedSol) continue;

          const prevStep = activeOrder?.currentStep ?? 0;
          const prevLabel = activeOrder?.keaVisibleStatus || patient.sampleStatus || '';
          const statusInfo = keaService.resolveKeaSampleStatus(matchedSol.ESTADO, estadoCatalog, prevStep, prevLabel);

          const isPartialNow = String(statusInfo.visibleLabel || '').toLowerCase() === 'parcial';

          if (activeOrder) {
            // Una vez parcial, la orden lo recuerda aunque después avance
            if (isPartialNow && !activeOrder.hadPartialReception) activeOrder.hadPartialReception = true;
            const nextSteps = buildOrderStepsFromStatus(
              activeOrder.steps,
              statusInfo.currentStep,
              matchedSol,
              statusInfo.isCancelled,
              statusInfo.visibleLabel,
              Boolean(activeOrder.hadPartialReception)
            );
            const stepsMismatch = !Array.isArray(activeOrder.steps) ||
              activeOrder.steps.length !== nextSteps.length ||
              activeOrder.steps.some((st, i) => st.label !== nextSteps[i]?.label || st.completed !== nextSteps[i]?.completed || st.date !== nextSteps[i]?.date || (st.partial || null) !== (nextSteps[i]?.partial || null) || st.desc !== nextSteps[i]?.desc);
            const changed =
              stepsMismatch ||
              activeOrder.currentStep !== statusInfo.currentStep ||
              activeOrder.keaEstado !== statusInfo.keaEstado ||
              activeOrder.keaVisibleStatus !== statusInfo.visibleLabel ||
              patient.sampleStatus !== statusInfo.visibleLabel ||
              Boolean(activeOrder.isCancelled) !== Boolean(statusInfo.isCancelled) ||
              (matchedSol.CODIGO_MUESTRA && activeOrder.keaCodigoMuestra !== matchedSol.CODIGO_MUESTRA);

            if (changed) {
              activeOrder.currentStep = statusInfo.currentStep;
              activeOrder.keaEstado = statusInfo.keaEstado;
              activeOrder.keaVisibleStatus = statusInfo.visibleLabel;
              activeOrder.isCancelled = statusInfo.isCancelled;
              activeOrder.keaCodigoMuestra = matchedSol.CODIGO_MUESTRA || activeOrder.keaCodigoMuestra || null;
              activeOrder.steps = nextSteps;
              patient.sampleStatus = statusInfo.visibleLabel;

              if (Array.isArray(patient.qpcrExams)) {
                const examMatch = patient.qpcrExams.find(
                  (ex) => ex.id === matchedSol.CODIGO || ex.orderId === matchedSol.CODIGO || ex.solicitudCodigo === matchedSol.CODIGO
                );
                if (examMatch) {
                  examMatch.status = statusInfo.visibleLabel;
                  const ingreso = formatIngresoLab(matchedSol);
                  if (ingreso) examMatch.receivedAt = ingreso;
                }
              }
              updatedCount++;
            }
          } else {
            const createdOrder = {
              id: matchedSol.CODIGO,
              examCode: matchedSol.CODIGO,
              solicitudCodigo: matchedSol.CODIGO,
              keaRecordId: matchedSol.id || null,
              keaEstado: statusInfo.keaEstado,
              keaVisibleStatus: statusInfo.visibleLabel,
              keaCodigoMuestra: matchedSol.CODIGO_MUESTRA || null,
              isCancelled: statusInfo.isCancelled,
              testName: matchedSol.PERFIL ? `qPCR · ${matchedSol.PERFIL}` : 'Panel Diagnóstico Molecular qPCR',
              category: 'Biología Molecular Cuantitativa (qPCR)',
              requestCategory: 'qpcr',
              sampleType: matchedSol.MUESTRAS_CONFIRMADAS || 'Muestra biológica',
              priority: String(matchedSol.TIPO_SOLICITUD || '').toLowerCase().includes('urgente') ? 'Urgente' : 'Normal (24-48h)',
              requestedBy: matchedSol.VETERINARIO || patient.attendingVet || 'Dr. Asignado',
              targets: matchedSol.AGENTES_FINALES || 'Patógenos moleculares específicos del panel',
              requestedAt: formatKeaIsoDate(matchedSol.FECHA_CREACION) || 'Reciente',
              createdAtIso: (() => {
                const t = Date.parse(matchedSol.FECHA_CREACION || '');
                return Number.isFinite(t) ? new Date(t).toISOString() : null;
              })(),
              currentStep: statusInfo.currentStep,
              hadPartialReception: isPartialNow,
              steps: buildOrderStepsFromStatus(null, statusInfo.currentStep, matchedSol, statusInfo.isCancelled, statusInfo.visibleLabel, isPartialNow),
            };
            patient.activeExamOrder = createdOrder;
            patient.sampleStatus = statusInfo.visibleLabel;
            updatedCount++;
          }
        }

        if (updatedCount > 0) {
          savePatientsToDisk();
          console.log(`[Kea Status Sync] ${updatedCount} orden(es) actualizadas desde SOLICITUD_MUESTRA / ESTADO_MUESTRA.`);
        }
        lastSampleStatusSyncTs = Date.now();
        return { updated: updatedCount };
      } catch (err) {
        console.warn('[Kea Status Sync] Error sincronizando estados de muestra:', err.message);
        return { updated: 0 };
      } finally {
        sampleStatusSyncPromise = null;
      }
    })();

    return sampleStatusSyncPromise;
  },
};
