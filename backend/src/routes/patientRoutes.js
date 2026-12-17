import { Router } from 'express';
import {
  getDashboardStats,
  getPatients,
  getPatientById,
  getFilterOptions,
  createPatient,
  updatePatient,
  deletePatient,
  requestExam,
  cancelExamOrder,
  editExamOrder,
  requestMissingSamples,
  addConsultation,
  testKeaConnection,
  syncKeaPatients,
} from '../controllers/patientController.js';
import { requireSession, requirePermission } from '../middlewares/sessionAuth.js';
import { examPermissionFor } from '../utils/permissions.js';
import { patientService } from '../services/patientService.js';

const router = Router();

// Todo el módulo de pacientes exige la sesión del portal
router.use(requireSession);

/** La veterinaria siempre es la de la sesión: se ignora lo que mande el navegador */
const scopeQueryToSession = (req, _res, next) => {
  req.query.nit = req.auth.nit;
  req.query.clinicNit = req.auth.nit;
  req.query.clinicId = req.auth.clinicId;
  next();
};

const scopeBodyToSession = (req, _res, next) => {
  req.body = { ...(req.body || {}), clinicId: req.auth.clinicId, clinicNit: req.auth.nit, nit: req.auth.nit };
  next();
};

// En las ediciones no se puede mover el paciente a otra veterinaria
const stripOwnershipFields = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    ['clinicId', 'clinicNit', 'nit', 'veterinaria', 'keaClinicId', 'codigoSedeNit', 'id', 'keaRecordId'].forEach((k) => delete req.body[k]);
  }
  next();
};

/** El paciente de /:id debe pertenecer a la veterinaria de la sesión */
const requireOwnPatient = (req, res, next) => {
  const owns = patientService.patientBelongsTo(req.params.id, req.auth.nit, req.auth.clinicId);
  if (owns === null) return res.status(404).json({ success: false, message: 'Paciente no encontrado' });
  if (!owns) return res.status(403).json({ success: false, message: 'Este paciente no pertenece a tu veterinaria.' });
  return next();
};

router.get('/stats', scopeQueryToSession, getDashboardStats);
router.get('/filters', getFilterOptions);

// Rutas de sincronización con Kea Tools Database API
router.get('/kea/test', testKeaConnection);
router.get('/kea/sync', syncKeaPatients);
router.post('/kea/sync', syncKeaPatients);

/** El permiso depende del tipo de examen (qPCR, catálogo clínico, microbiota o control) */
const requireExamPermission = (req, res, next) => requirePermission(examPermissionFor(req.body || {}))(req, res, next);

const ANY_EXAM = ['solicitar_examenes', 'solicitar_clinicas', 'solicitar_microbiota', 'solicitar_control'];

router.get('/', scopeQueryToSession, getPatients);
router.get('/:id', requireOwnPatient, getPatientById);
router.post('/', requirePermission('crear_pacientes'), scopeBodyToSession, createPatient);
router.put('/:id', requireOwnPatient, requirePermission('editar_pacientes'), stripOwnershipFields, updatePatient);
router.patch('/:id', requireOwnPatient, requirePermission('editar_pacientes'), stripOwnershipFields, updatePatient);
router.delete('/:id', requireOwnPatient, requirePermission('editar_pacientes'), deletePatient);
router.post('/:id/exam', requireOwnPatient, requireExamPermission, requestExam);
// Solicitud activa: cambiar perfil/agentes o cancelar (solo en los primeros 20 minutos)
router.patch('/:id/exam-order', requireOwnPatient, requirePermission(...ANY_EXAM), editExamOrder);
router.post('/:id/exam-order/cancel', requireOwnPatient, requirePermission(...ANY_EXAM), cancelExamOrder);
// Recepción parcial: pedir la recolección de las muestras que faltan (mismo examen)
router.post('/:id/exam-order/missing-samples', requireOwnPatient, requirePermission(...ANY_EXAM), requestMissingSamples);
router.post('/:id/consultations', requireOwnPatient, requirePermission('registrar_consultas'), addConsultation);

export default router;
