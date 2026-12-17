import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/patients`
  : (isLocalhost ? 'http://localhost:5000/api/patients' : null);

import { hasReportedAllergy, getAllergyDisplay, isNegativeAllergyText } from '../utils/allergyHelpers.js';
export { hasReportedAllergy, getAllergyDisplay, isNegativeAllergyText };

export const PATIENT_STATUSES = [
  'activo',
  'pendiente por atención',
  'en tratamiento',
  'en observación',
  'en recuperación',
  'estable',
  'critico',
  'internado',
  'dado de alta',
  'fallecido',
  'inactivo',
];

import { MOCK_PATIENTS_SCENARIOS } from '../data/mockPatientsData.js';
import { firstVetName } from '../utils/vetNames.js';

/**
 * TOGGLE DE PAUSA DE BASE DE DATOS Y KEA TOOLS
 * Cuando es TRUE, la aplicación opera en modo demostración 100% visual e interactiva
 * con datos quemados realistas (múltiples escenarios, estados, órdenes en seguimiento y resultados).
 * Toda creación o edición persiste en localStorage para que no se pierdan datos al recargar.
 * Para reactivar las conexiones reales, solo cambiar este valor a FALSE.
 */
export const PAUSE_DATABASE_CONNECTION = false;
export const DEMO_STORAGE_KEY = 'vetlab_demo_patients_v4';

export const getStoredMockPatients = () => {
  if (typeof window === 'undefined') return [...MOCK_PATIENTS_SCENARIOS];
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Demo Mode] Error al leer pacientes de localStorage:', e);
  }
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(MOCK_PATIENTS_SCENARIOS));
  } catch (_) {}
  return [...MOCK_PATIENTS_SCENARIOS];
};

export const saveStoredMockPatients = (patients) => {
  localPatientsStore = [...patients];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(patients));
    } catch (e) {
      console.warn('[Demo Mode] Error al guardar pacientes en localStorage:', e);
    }
  }
  return patients;
};

export const resetDemoPatients = () => {
  return saveStoredMockPatients(MOCK_PATIENTS_SCENARIOS);
};

let localPatientsStore = getStoredMockPatients();

// Toda lectura y escritura de pacientes, tutores y solicitudes pasa por el backend (/api/patients).
const BACKEND_UNAVAILABLE_MSG = 'No hay conexión con el servidor. Intenta de nuevo en unos minutos.';

/** Error legible a partir de una respuesta fallida del backend (o de su ausencia). */
function backendError(err, fallbackMsg = BACKEND_UNAVAILABLE_MSG) {
  return new Error(err?.response?.data?.message || fallbackMsg);
}

function requireBackend() {
  if (!API_BASE_URL) throw new Error(BACKEND_UNAVAILABLE_MSG);
}

let hasInitialKeaSyncCompleted = false;
let initialSyncPromise = null;

export const ensureKeaSynced = async () => {
  if (PAUSE_DATABASE_CONNECTION || hasInitialKeaSyncCompleted) return;
  if (!initialSyncPromise) {
    initialSyncPromise = patientApi.syncKea().catch((err) => {
      console.warn('[patientApi] Error en la sincronización inicial de pacientes:', err.message);
    }).finally(() => {
      hasInitialKeaSyncCompleted = true;
    });
  }
  await initialSyncPromise;
};

export const patientApi = {
  async getStats(params = {}) {
    await ensureKeaSynced();
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      if (params.sedeId && params.sedeId !== 'all' && params.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === params.sedeId);
      }
      const active = list.filter((p) => p.status === 'activo').length;
      const inProgress = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep < 4).length;
      const ready = list.filter((p) => {
        const hasActiveFinished = p.activeExamOrder && p.activeExamOrder.currentStep === 4;
        const hasQpcr = Array.isArray(p.qpcrExams) && p.qpcrExams.length > 0;
        const hasClinical = Array.isArray(p.clinicalExams) && p.clinicalExams.length > 0;
        const hasMicro = Array.isArray(p.microbiotaExams) && p.microbiotaExams.length > 0;
        return hasActiveFinished || hasQpcr || hasClinical || hasMicro;
      }).length;
      const hosp = list.filter((p) => p.status === 'internado' || p.status === 'critico').length;
      return { activePatients: active, ordersInProgress: inProgress, resultsReady: ready, hospitalized: hosp };
    }
    // Con servidor, un fallo se informa: nunca se rellena con los pacientes de demostración
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/stats`, { params, timeout: 20000 });
        return response.data.data;
      } catch (err) {
        throw backendError(err, 'No se pudieron actualizar las estadísticas.');
      }
    }
    let list = [...localPatientsStore];
      const targetNit = String(params.nit || params.clinicNit || '').replace(/[^0-9]/g, '').trim();
      const targetClinicId = params.clinicId ? String(params.clinicId).trim().toLowerCase() : '';
      if (targetNit || targetClinicId) {
        list = list.filter((p) => {
          const isDefaultClinic = targetNit === '900845129' || targetClinicId === 'clinica-animal-health';
          const isDemoPatient = String(p.clinicNit || p.nit || '').replace(/[^0-9]/g, '') === '900000001' || p.clinicId === 'cli-001';
          if (isDefaultClinic && isDemoPatient) return true;

          if (targetNit) {
            const pNit = String(p.clinicNit || p.nit || p.veterinaria || '').replace(/[^0-9]/g, '').trim();
            if (pNit && pNit === targetNit) return true;
            if (p.codigoSedeNit && String(p.codigoSedeNit).replace(/[^0-9]/g, '').trim() === targetNit) return true;
          }
          if (targetClinicId && p.clinicId && String(p.clinicId).toLowerCase() === targetClinicId) return true;
          return false;
        });
      }

      if (params.sedeId && params.sedeId !== 'all' && params.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === params.sedeId);
      }
      const active = list.filter((p) => p.status === 'activo').length;
      const inProgress = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep < 4).length;
      const ready = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep === 4).length;
      const hosp = list.filter((p) => p.status === 'internado').length;
      return { activePatients: active, ordersInProgress: inProgress, resultsReady: ready, hospitalized: hosp };
  },

  async getPatients(filters = {}) {
    await ensureKeaSynced();
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      if (filters.sedeId && filters.sedeId !== 'all' && filters.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === filters.sedeId);
      }
      if (filters.search && filters.search.trim()) {
        const t = filters.search.toLowerCase().trim();
        list = list.filter(
          (p) =>
            (p.name && p.name.toLowerCase().includes(t)) ||
            (p.lastName && p.lastName.toLowerCase().includes(t)) ||
            (p.fullName && p.fullName.toLowerCase().includes(t)) ||
            (p.owner && p.owner.name && p.owner.name.toLowerCase().includes(t)) ||
            (p.id && p.id.toLowerCase().includes(t)) ||
            (p.breed && p.breed.toLowerCase().includes(t))
        );
      }
      if (filters.species && filters.species !== 'all' && filters.species !== 'Todas') {
        list = list.filter((p) => p.species && p.species.toLowerCase() === filters.species.toLowerCase());
      }
      if (filters.breed && filters.breed !== 'all' && filters.breed !== 'Todas') {
        list = list.filter((p) => p.breed && p.breed.toLowerCase() === filters.breed.toLowerCase());
      }
      if (filters.sampleStatus && filters.sampleStatus !== 'all' && filters.sampleStatus !== 'Todos') {
        list = list.filter((p) => {
          if (!p.activeExamOrder) return false;
          const step = p.activeExamOrder.steps[p.activeExamOrder.currentStep];
          const label = p.activeExamOrder.keaVisibleStatus || step?.label || '';
          return label.toLowerCase() === filters.sampleStatus.toLowerCase();
        });
      }
      if (filters.status && filters.status !== 'all' && filters.status !== 'Todos') {
        list = list.filter((p) => p.status && p.status.toLowerCase() === filters.status.toLowerCase());
      }
      return list;
    }
    // Con servidor, un fallo (o una respuesta lenta) se informa para que la pantalla conserve
    // la última lista buena; antes se reemplazaba en silencio por los pacientes de demostración.
    if (API_BASE_URL) {
      try {
        const response = await axios.get(API_BASE_URL, { params: filters, timeout: 20000 });
        return response.data.data;
      } catch (err) {
        throw backendError(err, 'No se pudo actualizar la lista de pacientes.');
      }
    }
    let list = [...localPatientsStore];
      const targetNit = String(filters.nit || filters.clinicNit || '').replace(/[^0-9]/g, '').trim();
      const targetClinicId = filters.clinicId ? String(filters.clinicId).trim().toLowerCase() : '';
      if (targetNit || targetClinicId) {
        list = list.filter((p) => {
          const isDefaultClinic = targetNit === '900845129' || targetClinicId === 'clinica-animal-health';
          const isDemoPatient = String(p.clinicNit || p.nit || '').replace(/[^0-9]/g, '') === '900000001' || p.clinicId === 'cli-001';
          if (isDefaultClinic && isDemoPatient) return true;

          if (targetNit) {
            const pNit = String(p.clinicNit || p.nit || p.veterinaria || '').replace(/[^0-9]/g, '').trim();
            if (pNit && pNit === targetNit) return true;
            if (p.codigoSedeNit && String(p.codigoSedeNit).replace(/[^0-9]/g, '').trim() === targetNit) return true;
          }
          if (targetClinicId && p.clinicId && String(p.clinicId).toLowerCase() === targetClinicId) return true;
          return false;
        });
      }

      if (filters.sedeId && filters.sedeId !== 'all' && filters.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === filters.sedeId);
      }
      if (filters.search && filters.search.trim()) {
        const t = filters.search.toLowerCase().trim();
        list = list.filter(
          (p) =>
            p.name.toLowerCase().includes(t) ||
            (p.lastName && p.lastName.toLowerCase().includes(t)) ||
            (p.owner && p.owner.name.toLowerCase().includes(t)) ||
            p.id.toLowerCase().includes(t)
        );
      }
      if (filters.species && filters.species !== 'all' && filters.species !== 'Todas') {
        list = list.filter((p) => p.species.toLowerCase() === filters.species.toLowerCase());
      }
      if (filters.breed && filters.breed !== 'all' && filters.breed !== 'Todas') {
        list = list.filter((p) => p.breed.toLowerCase() === filters.breed.toLowerCase());
      }
      if (filters.sampleStatus && filters.sampleStatus !== 'all' && filters.sampleStatus !== 'Todos') {
        list = list.filter((p) => {
          if (!p.activeExamOrder) return false;
          const step = p.activeExamOrder.steps[p.activeExamOrder.currentStep];
          const label = p.activeExamOrder.keaVisibleStatus || step?.label || '';
          return label.toLowerCase() === filters.sampleStatus.toLowerCase();
        });
      }
      return list;
  },

  async getFilters() {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const species = [...new Set(list.map((p) => p.species).filter(Boolean))];
      const breeds = [...new Set(list.map((p) => p.breed).filter(Boolean))];
      return {
        species: species.length > 0 ? species : ['Canino', 'Felino'],
        breeds: breeds.length > 0 ? breeds : ['Mestizo', 'Siamés', 'Golden Retriever', 'Bulldog Francés', 'Rottweiler'],
        sampleStatuses: ['Resultado enviado', 'Validación médica', 'En análisis qPCR', 'Muestra recibida', 'Solicitud creada'],
        availableStatuses: PATIENT_STATUSES,
      };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/filters`, { timeout: 2000 });
        return response.data.data;
      } catch (_) {}
    }
    return {
      species: ['Felino', 'Canino'],
      breeds: ['Siamés', 'Golden Retriever', 'Bulldog Francés', 'Rottweiler'],
      sampleStatuses: ['Resultado enviado', 'En análisis qPCR', 'Muestra recibida', 'Solicitud creada'],
      availableStatuses: PATIENT_STATUSES,
    };
  },

  async updatePatient(id, updatedData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Paciente no encontrado');
      if (list[idx].status === 'fallecido') {
        throw new Error('Acceso denegado: La ficha de un paciente fallecido está bloqueada y no admite modificaciones.');
      }
      const currentPatient = list[idx];
      const isSterilized = currentPatient.isSterilized
        ? true
        : (updatedData.isSterilized !== undefined ? Boolean(updatedData.isSterilized) : Boolean(currentPatient.isSterilized));

      const auditChanges = [];
      if (updatedData.status && updatedData.status !== currentPatient.status) {
        auditChanges.push({ campo: 'Estado Clínico', categoria: 'Clínica', anterior: currentPatient.status, nuevo: updatedData.status });
      }
      if (updatedData.weight && updatedData.weight !== currentPatient.weight) {
        auditChanges.push({ campo: 'Peso', categoria: 'Medidas', anterior: currentPatient.weight || 'N/A', nuevo: updatedData.weight });
      }
      if (updatedData.isSterilized !== undefined && Boolean(updatedData.isSterilized) !== Boolean(currentPatient.isSterilized)) {
        auditChanges.push({ campo: 'Esterilización', categoria: 'Reproducción', anterior: currentPatient.isSterilized ? 'Esterilizado' : 'Entero', nuevo: updatedData.isSterilized ? 'Esterilizado' : 'Entero' });
      }
      if (updatedData.allergies !== undefined && updatedData.allergies !== currentPatient.allergies) {
        auditChanges.push({ campo: 'Alergias Conocidas', categoria: 'Clínica', anterior: currentPatient.allergies || 'Ninguna', nuevo: updatedData.allergies || 'Ninguna' });
      }
      if (updatedData.notes !== undefined && updatedData.notes !== currentPatient.notes) {
        auditChanges.push({ campo: 'Notas Médicas', categoria: 'Observaciones', anterior: currentPatient.notes || 'Sin notas', nuevo: updatedData.notes || 'Sin notas' });
      }
      if (updatedData.riskFactors) {
        const rf = updatedData.riskFactors;
        const crf = currentPatient.riskFactors || {};
        if (rf.habitat !== undefined && rf.habitat !== crf.habitat) {
          auditChanges.push({ campo: 'Hábitat', categoria: 'Factores de Riesgo', anterior: crf.habitat || 'No especificado', nuevo: rf.habitat });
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
      if (updatedData.vitalSigns) {
        const vs = updatedData.vitalSigns;
        const cvs = currentPatient.healthMetrics?.vitalSigns || {};
        if (vs.temperature && vs.temperature !== cvs.temperature) {
          auditChanges.push({ campo: 'Temperatura', categoria: 'Constantes Vitales', anterior: cvs.temperature || 'N/A', nuevo: vs.temperature });
        }
        if (vs.heartRate && vs.heartRate !== cvs.heartRate) {
          auditChanges.push({ campo: 'Frecuencia Cardíaca', categoria: 'Constantes Vitales', anterior: cvs.heartRate || 'N/A', nuevo: vs.heartRate });
        }
        if (vs.respiratoryRate && vs.respiratoryRate !== cvs.respiratoryRate) {
          auditChanges.push({ campo: 'Frecuencia Respiratoria', categoria: 'Constantes Vitales', anterior: cvs.respiratoryRate || 'N/A', nuevo: vs.respiratoryRate });
        }
        if (vs.mucosa && vs.mucosa !== cvs.mucosa) {
          auditChanges.push({ campo: 'Color de Mucosas', categoria: 'Constantes Vitales', anterior: cvs.mucosa || 'N/A', nuevo: vs.mucosa });
        }
        if (vs.capillaryRefillTime && vs.capillaryRefillTime !== cvs.capillaryRefillTime) {
          auditChanges.push({ campo: 'TLLC', categoria: 'Constantes Vitales', anterior: cvs.capillaryRefillTime || 'N/A', nuevo: String(vs.capillaryRefillTime) + ' seg' });
        }
      }

      const now = new Date();
      const dateStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });

      const auditEntry = {
        id: 'AUD-' + String(Date.now()),
        fecha: dateStr,
        timestamp: now.toISOString(),
        veterinario: firstVetName(updatedData.editedBy) || 'Sin registrar',
        rol: 'Médico veterinario',
        accion: auditChanges.length > 0 ? ('Modificación de ' + auditChanges.length + ' campo(s)') : 'Edición y verificación de ficha',
        cambios: auditChanges.length > 0 ? auditChanges : [{ campo: 'Expediente', categoria: 'General', anterior: 'Revisión médica', nuevo: 'Guardado actualizado' }],
      };

      const currentAuditHistory = Array.isArray(currentPatient.auditHistory) && currentPatient.auditHistory.length > 0
        ? currentPatient.auditHistory
        : [];

      list[idx] = {
        ...currentPatient,
        ...updatedData,
        isSterilized,
        auditHistory: [auditEntry, ...currentAuditHistory],
        owner: {
          ...currentPatient.owner,
          ...(updatedData.owner || {}),
        },
        riskFactors: {
          ...currentPatient.riskFactors,
          ...(updatedData.riskFactors || {}),
        },
        medicalAdmission: {
          ...currentPatient.medicalAdmission,
          ...(updatedData.medicalAdmission || {}),
        },
        healthMetrics: {
          ...currentPatient.healthMetrics,
          ...(updatedData.healthMetrics || {}),
          vitalSigns: {
            ...currentPatient.healthMetrics?.vitalSigns,
            ...(updatedData.vitalSigns || updatedData.healthMetrics?.vitalSigns || {}),
          },
        },
      };

      saveStoredMockPatients(list);
      return list[idx];
    }
    requireBackend();
    try {
      const response = await axios.put(`${API_BASE_URL}/${id}`, updatedData, { timeout: 30000 });
      return response.data.data;
    } catch (err) {
      throw backendError(err, 'No se pudieron guardar los cambios del paciente: no hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    }
  },

  async deletePatient(id) {
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      list = list.filter((p) => p.id !== id);
      saveStoredMockPatients(list);
      return { success: true, message: 'Paciente eliminado correctamente' };
    }
    requireBackend();
    try {
      const response = await axios.delete(`${API_BASE_URL}/${id}`, { timeout: 15000 });
      return response.data;
    } catch (err) {
      throw backendError(err, 'No se pudo inactivar el paciente: no hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    }
  },

  async requestExam(id, examData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const patient = list.find((p) => p.id === id);
      if (!patient) throw new Error('Paciente no encontrado');
      if (patient.status === 'fallecido') throw new Error('No se pueden solicitar exámenes para un paciente fallecido.');

      const now = new Date();
      const formattedDate = now.toLocaleDateString('es-ES') + ' - ' + now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const resolvedDoctor = (examData.requestedBy && examData.requestedBy !== 'Dr. Asignado')
        ? examData.requestedBy
        : firstVetName(patient.attendingVet);

      if ((!patient.attendingVet || ['Dr. Asignado', 'Por asignar'].includes(patient.attendingVet)) && resolvedDoctor && resolvedDoctor !== 'Dr. Asignado') {
        patient.attendingVet = resolvedDoctor;
      }

      // Solicitarle un examen ya es atenderlo: un pre-registro pendiente pasa a activo
      if (String(patient.status || '').toLowerCase() === 'pendiente por atención') {
        patient.status = 'activo';
      }

      const reqCat = examData.requestCategory || (
        (examData.category && examData.category.toLowerCase().includes('clínic')) ||
        (examData.selectedClinicalExams && examData.selectedClinicalExams.length > 0) ? 'clinicas' :
        (examData.category && examData.category.toLowerCase().includes('microbiota')) ? 'microbiota' : 'qpcr'
      );
      const isClinicas = reqCat === 'clinicas';
      const isMicrobiota = reqCat === 'microbiota';

      const orderCategory = isClinicas
        ? 'Portafolio Clínico de Laboratorio'
        : isMicrobiota
        ? 'Microbiota Gastrointestinal (16S rRNA NGS)'
        : (examData.category || 'Biología Molecular Cuantitativa (qPCR)');

      const randomNum = Math.floor(100 + Math.random() * 900);
      const orderPrefix = isClinicas ? 'CLN' : isMicrobiota ? 'MIC' : 'ORD';
      const orderId = examData.id || (orderPrefix + '-2026-' + randomNum);
      const examCode = isClinicas ? ('CLN-2026-' + randomNum) : isMicrobiota ? ('MIC-2026-' + randomNum) : ('QPCR-2026-' + randomNum);

      patient.activeExamOrder = {
        ...examData,
        id: orderId,
        examCode,
        testName: examData.testName || (isClinicas ? 'Pruebas Diagnósticas Clínicas' : isMicrobiota ? 'Microbiota Gastrointestinal' : 'Panel Diagnóstico Molecular qPCR'),
        category: orderCategory,
        requestCategory: reqCat,
        sampleType: examData.sampleType || (isClinicas ? 'Muestra biológica de laboratorio clínico' : isMicrobiota ? 'Muestra fecal en tubo estabilizador' : 'Hisopado / Muestra biológica'),
        priority: examData.urgency || 'Normal (24-48h)',
        requestedBy: resolvedDoctor,
        doctor: resolvedDoctor,
        laboratory: isClinicas ? 'VetLab Central - Laboratorio Clínico y Hematología' : isMicrobiota ? 'VetLab Central - Plataforma Metagenómica' : 'VetLab Central - Unidad de Genómica',
        targets: examData.targets || (isClinicas ? 'Parámetros de laboratorio clínico' : isMicrobiota ? 'Perfil taxonómico bacteriano' : 'Detección cuantitativa de patógenos diana'),
        syndromes: examData.syndromes || [],
        findings: examData.findings || [],
        totalPrice: examData.totalPrice || (isClinicas ? '$45.000' : '$145.000'),
        examType: examData.examType || 'nuevo',
        previousExamCode: examData.previousExamCode || null,
        cuadroHematico: examData.cuadroHematico || null,
        historiaClinica: examData.historiaClinica || null,
        requestedAt: formattedDate,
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
          { label: 'Solicitud creada', desc: 'Orden médica generada', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Ingreso a laboratorio', date: 'Pendiente', completed: false },
          { label: 'En análisis qPCR', desc: 'Extracción y amplificación en termociclador', date: 'Pendiente', completed: false },
          { label: 'Validación médica', desc: 'Curvas de amplificación verificadas por patólogo molecular', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: 'Pendiente', completed: false },
        ],
      };

      if (examData.isSterilized !== undefined && examData.isSterilized !== null) {
        patient.isSterilized = Boolean(examData.isSterilized);
      }
      if (examData.allergies !== undefined) {
        patient.allergies = examData.allergies;
        patient.hasAllergies = Boolean(examData.allergies && examData.allergies.trim().length > 0);
      }
      if (examData.riskFactors) {
        patient.riskFactors = { ...(patient.riskFactors || {}), ...examData.riskFactors };
      }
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
        examData.profiles.forEach((p) => {
          if (p.agents && Array.isArray(p.agents)) {
            p.agents.forEach((agentName) => {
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
            name: patient.activeExamOrder.testName,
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
        testName: patient.activeExamOrder.testName,
        category: orderCategory,
        requestCategory: reqCat,
        date: now.toLocaleDateString('es-ES'),
        requestedAt: formattedDate,
        receivedAt: 'Pendiente (en recepción)',
        status: 'Solicitud creada',
        sampleType: patient.activeExamOrder.sampleType,
        doctor: resolvedDoctor,
        requestedBy: resolvedDoctor,
        resultSummary: isClinicas
          ? 'En procesamiento de laboratorio clínico'
          : isMicrobiota
          ? 'En secuenciación metagenómica 16S'
          : 'En cola de extracción y amplificación molecular',
        methodology: isClinicas
          ? 'Analítica clínica / Bioquímica / Coagulación / Hematología'
          : isMicrobiota
          ? 'Secuenciación masiva 16S rRNA (NGS)'
          : 'qPCR TaqMan multiplex en tiempo real',
        agents: examAgents,
        reportUrl: '#',
      };

      if (!patient.qpcrExams) patient.qpcrExams = [];
      patient.qpcrExams.unshift(examEntry);

      if (isClinicas) {
        if (!patient.clinicalExams) patient.clinicalExams = [];
        patient.clinicalExams.unshift(examEntry);
      } else if (isMicrobiota) {
        if (!patient.microbiotaExams) patient.microbiotaExams = [];
        patient.microbiotaExams.unshift(examEntry);
      }

      saveStoredMockPatients(list);
      return patient.activeExamOrder;
    }
    requireBackend();
    try {
      const response = await axios.post(`${API_BASE_URL}/${id}/exam`, examData, { timeout: 30000 });
      return response.data.data;
    } catch (err) {
      if (err.response) {
        throw new Error(err.response.data?.message || `Error del servidor (${err.response.status}) al generar la solicitud`);
      }
      throw new Error('No se pudo generar la solicitud: no hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    }
  },

  /** Cancela la solicitud qPCR activa (solo en los primeros 20 minutos). */
  async cancelExamOrder(patientId, { orderId, reason, requestedBy }) {
    if (!API_BASE_URL) throw new Error('No hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    try {
      const res = await axios.post(`${API_BASE_URL}/${encodeURIComponent(patientId)}/exam-order/cancel`, { orderId, reason, requestedBy }, { timeout: 30000 });
      return res.data.data;
    } catch (err) {
      const e = new Error(err?.response?.data?.message || 'No se pudo cancelar la solicitud. Intenta de nuevo.');
      e.code = err?.response?.data?.code;
      throw e;
    }
  },

  /** Recepción parcial: pide la recolección de las muestras que faltan (mismo examen de la solicitud). */
  async requestMissingSamples(patientId, { orderId, samples, notes, sampleCollectionDate, sampleCollectionTime, requestedBy }) {
    if (!API_BASE_URL) throw new Error('No hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    try {
      const res = await axios.post(
        `${API_BASE_URL}/${encodeURIComponent(patientId)}/exam-order/missing-samples`,
        { orderId, samples, notes, sampleCollectionDate, sampleCollectionTime, requestedBy },
        { timeout: 60000 }
      );
      return res.data.data;
    } catch (err) {
      throw new Error(err?.response?.data?.message || 'No se pudo solicitar la recolección. Intenta de nuevo.');
    }
  },

  /** Cambia el perfil y los agentes de la solicitud qPCR activa (solo en los primeros 20 minutos). */
  async editExamOrder(patientId, { orderId, profiles, samplesConfirmed, requestedBy }) {
    if (!API_BASE_URL) throw new Error('No hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    try {
      const res = await axios.patch(`${API_BASE_URL}/${encodeURIComponent(patientId)}/exam-order`, { orderId, profiles, samplesConfirmed, requestedBy }, { timeout: 30000 });
      return res.data.data;
    } catch (err) {
      const e = new Error(err?.response?.data?.message || 'No se pudo actualizar la solicitud. Intenta de nuevo.');
      e.code = err?.response?.data?.code;
      throw e;
    }
  },

  async addConsultation(patientId, consultationData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const patient = list.find((p) => p.id === patientId);
      if (!patient) throw new Error('Paciente no encontrado');

      if (patient.status === 'fallecido') {
        const deceasedError = new Error('No se pueden registrar consultas médicas para un paciente fallecido.');
        deceasedError.statusCode = 403;
        throw deceasedError;
      }

      const now = new Date();
      const formattedDate = consultationData.date || now.toLocaleDateString('es-ES');
      const formattedTime = consultationData.time || now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const newConsultation = {
        id: 'CONS-' + String(Date.now()).slice(-4),
        date: formattedDate,
        time: formattedTime,
        vet: firstVetName(consultationData.vet, consultationData.doctorName, patient.attendingVet),
        weight: consultationData.weight || patient.weight || '',
        clinicalStatus: consultationData.clinicalStatus || 'Bueno',
        vitalSigns: {
          heartRate: consultationData.vitalSigns?.heartRate || consultationData.vitalSignsHeartRate || 'No registrada',
          temperature: consultationData.vitalSigns?.temperature || consultationData.vitalSignsTemp || 'No registrada',
          respiratoryRate: consultationData.vitalSigns?.respiratoryRate || consultationData.vitalSignsResp || 'No registrada',
          mucosa: consultationData.vitalSigns?.mucosa || consultationData.vitalSignsMucosa || 'No registrada',
        },
        reason: consultationData.reason || '',
        medication: consultationData.medication || '',
        relevantBackground: consultationData.relevantBackground || '',
        observationsAndFollowUp: consultationData.observationsAndFollowUp || '',
      };

      if (!patient.consultations) patient.consultations = [];
      patient.consultations.unshift(newConsultation);

      if (consultationData.weight) {
        patient.weight = consultationData.weight;
        if (!patient.healthMetrics) patient.healthMetrics = {};
        if (!patient.healthMetrics.weightHistory) patient.healthMetrics.weightHistory = [];
        patient.healthMetrics.weightHistory.unshift({ date: formattedDate, weight: consultationData.weight });
      }

      if (consultationData.vitalSigns || consultationData.vitalSignsHeartRate) {
        if (!patient.healthMetrics) patient.healthMetrics = {};
        patient.healthMetrics.vitalSigns = {
          ...patient.healthMetrics.vitalSigns,
          ...newConsultation.vitalSigns,
        };
      }

      patient.lastVisit = formattedDate;

      saveStoredMockPatients(list);
      return {
        consultation: newConsultation,
        patient: { ...patient },
      };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.post(`${API_BASE_URL}/${patientId}/consultations`, consultationData);
        return response.data.data;
      } catch (_) {}
    }
    const patient = localPatientsStore.find((p) => p.id === patientId);
      if (!patient) throw new Error('Paciente no encontrado');

      if (patient.status === 'fallecido') {
        const deceasedError = new Error('No se pueden registrar consultas médicas para un paciente fallecido.');
        deceasedError.statusCode = 403;
        throw deceasedError;
      }

      const now = new Date();
      const formattedDate = consultationData.date || now.toLocaleDateString('es-ES');
      const formattedTime = consultationData.time || now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const newConsultation = {
        date: formattedDate,
        time: formattedTime,
        vet: firstVetName(consultationData.vet, consultationData.doctorName, patient.attendingVet),
        weight: consultationData.weight || patient.weight || '',
        clinicalStatus: consultationData.clinicalStatus || 'Bueno',
        vitalSigns: {
          heartRate: consultationData.vitalSigns?.heartRate || consultationData.vitalSignsHeartRate || 'No registrada',
          temperature: consultationData.vitalSigns?.temperature || consultationData.vitalSignsTemp || 'No registrada',
          respiratoryRate: consultationData.vitalSigns?.respiratoryRate || consultationData.vitalSignsResp || 'No registrada',
          mucosa: consultationData.vitalSigns?.mucosa || consultationData.vitalSignsMucosa || 'No registrada',
        },
        reason: consultationData.reason || '',
        medication: consultationData.medication || '',
        relevantBackground: consultationData.relevantBackground || '',
        observationsAndFollowUp: consultationData.observationsAndFollowUp || '',
      };

      if (!patient.consultations) patient.consultations = [];
      patient.consultations.unshift(newConsultation);

      if (consultationData.weight) {
        patient.weight = consultationData.weight;
        if (!patient.healthMetrics) patient.healthMetrics = {};
        if (!patient.healthMetrics.weightHistory) patient.healthMetrics.weightHistory = [];
        patient.healthMetrics.weightHistory.unshift({ date: formattedDate, weight: consultationData.weight });
      }

      if (consultationData.vitalSigns || consultationData.vitalSignsHeartRate) {
        if (!patient.healthMetrics) patient.healthMetrics = {};
        patient.healthMetrics.vitalSigns = {
          ...patient.healthMetrics.vitalSigns,
          ...newConsultation.vitalSigns,
        };
      }

      patient.lastVisit = formattedDate;

      return {
        consultation: newConsultation,
        patient: { ...patient },
      };
  },

  async createPatient(patientData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      let maxNum = 0;
      for (const p of list) {
        if (p.id && typeof p.id === 'string') {
          const m = p.id.match(/^PAC-(?:PRUEBA-|TEST-)?(d+)$/i);
          if (m) {
            const num = parseInt(m[1], 10);
            if (!isNaN(num) && num > maxNum) maxNum = num;
          }
        }
      }
      const newId = patientData.id || ('PAC-' + String(maxNum + 1).padStart(3, '0'));
      const ownerName = patientData.ownerName || (String(patientData.ownerFirstName || '') + ' ' + String(patientData.ownerLastName || '')).trim() || 'Tutor no registrado';
      const parsedWeight = patientData.weight ? parseFloat(String(patientData.weight).replace(/[^0-9.]/g, '')) : NaN;

      const newPatient = {
        id: newId,
        keaRecordId: Date.now(),
        avatar: patientData.avatar || (patientData.species?.toLowerCase().includes('felin') ? '🐱' : '🐶'),
        name: patientData.name,
        lastName: patientData.lastName || patientData.ownerLastName || '',
        fullName: (String(patientData.name || '') + ' ' + String(patientData.lastName || '')).trim(),
        species: patientData.species,
        otherSpecies: patientData.otherSpecies || '',
        breed: patientData.breed,
        sex: patientData.sex,
        birthDate: patientData.birthDate,
        age: patientData.age || '1 año',
        weight: parsedWeight > 0 ? `${parsedWeight} kg` : 'Sin registrar',
        sedeId: patientData.sedeId || 'sede-principal-80',
        sedeNombre: patientData.sedeNombre || 'Sede Principal - Calle 80',
        codigoSedeNit: patientData.codigoSedeNit || '#nit-900000001',
        clinicNit: patientData.clinicNit || '900000001',
        isSterilized: Boolean(patientData.isSterilized),
        hasAllergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)),
        allergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)) ? patientData.allergies.trim() : '',
        medicalBackground: patientData.medicalBackground || 'Sin antecedentes patológicos previos',
        owner: {
          code: finalOwnerCode,
          name: ownerName,
          firstName: patientData.ownerFirstName || ownerName.split(' ')[0] || '',
          lastName: patientData.ownerLastName || ownerName.split(' ').slice(1).join(' ') || '',
          phone: patientData.ownerPhone || '+57 300 000 0000',
          email: patientData.ownerEmail || 'tutor@ejemplo.com',
          city: patientData.ownerCity || 'Bogotá',
          address: patientData.ownerAddress || '',
        },
        riskFactors: {
          habitat: patientData.habitat || '',
          livesWithOtherAnimals: typeof patientData.livesWithOtherAnimals === 'boolean' ? patientData.livesWithOtherAnimals : null,
          recentTravel: typeof patientData.recentTravel === 'boolean' ? patientData.recentTravel : null,
          ruralAccess: Boolean(patientData.ruralAccess),
          parasiteExposure: Boolean(patientData.parasiteExposure),
        },
        medicalAdmission: {
          isAsymptomatic: Boolean(patientData.isAsymptomatic),
          symptoms: patientData.symptoms || [],
          physicalFindings: patientData.physicalFindings || '',
          generalCondition: patientData.generalCondition || 'Estable',
          vaccinationStatus: patientData.vaccinationStatus || 'No registrado',
          lastVaccinationDate: patientData.vaccinationStatus === 'Desconocido' ? '' : (patientData.lastVaccinationDate || ''),
          dewormingStatus: patientData.dewormingStatus || 'No registrado',
          lastDewormingDate: patientData.dewormingStatus === 'Desconocido' ? '' : (patientData.lastDewormingDate || ''),
        },
        status: patientData.status || 'activo',
        lastVisit: new Date().toLocaleDateString('es-CO'),
        attendingVet: firstVetName(patientData.attendingVet),
        notes: patientData.physicalFindings ? ('Admisión: ' + patientData.physicalFindings) : '',
        healthMetrics: {
          weightHistory: parsedWeight > 0 ? [{ date: new Date().toLocaleDateString('es-CO'), weight: `${parsedWeight} kg` }] : [],
          vitalSigns: {
            heartRate: patientData.vitalSignsHeartRate || patientData.vitalSigns?.heartRate || 'No registrada',
            temperature: patientData.vitalSignsTemp || patientData.vitalSigns?.temperature || 'No registrada',
            respiratoryRate: patientData.vitalSignsResp || patientData.vitalSigns?.respiratoryRate || 'No registrada',
            mucosa: patientData.vitalSignsMucosa || patientData.vitalSigns?.mucosa || 'No registrada',
          },
        },
        activeExamOrder: null,
        consultations: [
          {
            id: 'CON-' + String(Date.now()).slice(-4),
            date: new Date().toLocaleDateString('es-ES'),
            vet: firstVetName(patientData.attendingVet),
            reason: 'Apertura de expediente',
            diagnosis: 'Evaluación inicial.',
            treatment: 'Apertura de ficha clínica y anamnesis.',
          },
        ],
        qpcrExams: [],
        clinicalExams: [],
        microbiotaExams: [],
        createdAt: new Date().toISOString(),
      };
      list.unshift(newPatient);
      saveStoredMockPatients(list);
      return newPatient;
    }
    requireBackend();
    let response;
    try {
      // El backend registra tutor y paciente en la base de datos; puede tardar varios segundos
      response = await axios.post(API_BASE_URL, patientData, { timeout: 30000 });
    } catch (err) {
      throw backendError(err, 'No se pudo registrar el paciente: no hay conexión con el servidor. Intenta de nuevo en unos minutos.');
    }
    if (!response.data?.data) {
      throw new Error(response.data?.message || 'No se pudo registrar el paciente. Intenta de nuevo.');
    }
    return response.data.data;
  },

  async testKea() {
    if (PAUSE_DATABASE_CONNECTION) {
      return {
        connected: true,
        message: 'Modo demostración activo (Conexión a base de datos externa en pausa).',
        code: 'MOCK_DEMO_MODE',
      };
    }
    if (API_BASE_URL) {
      try {
        const res = await axios.get(`${API_BASE_URL}/kea/test`, { timeout: 6000 });
        return res.data;
      } catch (err) {
        return {
          connected: false,
          message: err.response?.data?.message || err.message,
          code: err.response?.data?.code || 'ERROR',
          details: err.response?.data?.details,
        };
      }
    }
    return {
      connected: false,
      message: BACKEND_UNAVAILABLE_MSG,
      code: 'BACKEND_NOT_CONFIGURED',
    };
  },

  async syncKea() {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      return {
        success: true,
        message: 'Conexión a base de datos pausada temporalmente. Datos demostrativos activos.',
        data: {
          totalInKea: 0,
          added: 0,
          updated: 0,
          totalLocal: list.length,
          patients: [...list],
        },
      };
    }
    if (!API_BASE_URL) {
      throw new Error(BACKEND_UNAVAILABLE_MSG);
    }
    try {
      const res = await axios.post(`${API_BASE_URL}/kea/sync`, {}, { timeout: 10000 });
      return res.data;
    } catch (err) {
      throw backendError(err, 'No se pudo sincronizar los pacientes con el servidor. Intenta de nuevo en unos minutos.');
    }
  },
};

export default patientApi;

