import { Router } from 'express';
import { requireSession, requirePermission } from '../middlewares/sessionAuth.js';
import { patientService } from '../services/patientService.js';
import { examDraftService, DRAFT_CATEGORIES } from '../services/examDraftService.js';

const EXAM_PERMISSIONS = ['solicitar_examenes', 'solicitar_clinicas', 'solicitar_microbiota', 'solicitar_control'];

/**
 * Borradores de solicitudes de examen (por veterinaria de la sesión, paciente y tipo de examen).
 *   GET    /api/exam-drafts?patientId=...      lista (todos los de la veterinaria si no se indica paciente)
 *   PUT    /api/exam-drafts/:patientId/:category   crea o reemplaza
 *   DELETE /api/exam-drafts/:patientId/:category   elimina
 */
const router = Router();
router.use(requireSession, requirePermission(...EXAM_PERMISSIONS));

const send = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });

/** El paciente debe ser de la veterinaria de la sesión */
const checkPatient = (req, patientId) => {
  const owns = patientService.patientBelongsTo(patientId, req.auth.nit, req.auth.clinicId);
  if (owns === null) throw Object.assign(new Error('Paciente no encontrado'), { statusCode: 404 });
  if (!owns) throw Object.assign(new Error('Este paciente no pertenece a tu veterinaria.'), { statusCode: 403 });
};

const checkCategory = (category) => {
  if (!DRAFT_CATEGORIES.includes(category)) {
    throw Object.assign(new Error('Tipo de examen no válido.'), { statusCode: 400 });
  }
};

router.get('/', (req, res) => {
  try {
    const patientId = req.query.patientId ? String(req.query.patientId) : null;
    if (patientId) checkPatient(req, patientId);
    return res.json({ success: true, data: examDraftService.list(req.auth.clinicId, patientId) });
  } catch (error) {
    return send(res, error);
  }
});

router.put('/:patientId/:category', (req, res) => {
  try {
    const { patientId, category } = req.params;
    checkCategory(category);
    checkPatient(req, patientId);
    const author = {
      name: req.auth.vet?.nombre || req.auth.clinic?.nombreVeterinaria || req.auth.clinic?.nombre || '',
      vetId: req.auth.vetId,
    };
    const draft = examDraftService.upsert(req.auth.clinicId, patientId, category, req.body || {}, author);
    return res.json({ success: true, data: draft });
  } catch (error) {
    return send(res, error);
  }
});

router.delete('/:patientId/:category', (req, res) => {
  try {
    const { patientId, category } = req.params;
    checkCategory(category);
    const removed = examDraftService.remove(req.auth.clinicId, patientId, category);
    return res.json({ success: true, removed });
  } catch (error) {
    return send(res, error);
  }
});

export default router;
