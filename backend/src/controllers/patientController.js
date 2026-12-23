import { patientService } from '../services/patientService.js';
import { examDraftService } from '../services/examDraftService.js';

export const getDashboardStats = async (req, res) => {
  try {
    const { sedeId, clinicId, nit, clinicNit } = req.query;
    const stats = await patientService.getDashboardStats({ sedeId, clinicId, nit, clinicNit });
    return res.json({ success: true, data: stats });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPatients = async (req, res) => {
  try {
    const { search, species, breed, sampleStatus, sedeId, clinicId, nit, clinicNit } = req.query;
    const patients = await patientService.getPatients({ search, species, breed, sampleStatus, sedeId, clinicId, nit, clinicNit });
    return res.json({ success: true, data: patients, total: patients.length });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPatientById = (req, res) => {
  try {
    const { id } = req.params;
    const patient = patientService.getPatientById(id);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Paciente no encontrado' });
    }
    return res.json({ success: true, data: patient });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getFilterOptions = (req, res) => {
  try {
    const options = patientService.getFilterOptions();
    return res.json({ success: true, data: options });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createPatient = async (req, res) => {
  try {
    const newPatient = await patientService.createPatient(req.body);
    return res.status(201).json({
      success: true,
      message: 'Paciente registrado exitosamente en Kea Tools',
      data: newPatient,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updatePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await patientService.updatePatient(id, req.body);
    return res.json({
      success: true,
      message: 'Ficha del paciente actualizada con éxito en Kea Tools',
      data: updated,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
};

export const deletePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await patientService.deletePatient(id);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const requestExam = async (req, res) => {
  try {
    const { id } = req.params;
    const newOrder = await patientService.requestNewExam(id, req.body);
    // La solicitud ya se envió: su borrador (si lo había) deja de servir
    try {
      if (req.auth?.clinicId && newOrder?.requestCategory) {
        examDraftService.remove(req.auth.clinicId, id, newOrder.requestCategory);
      }
    } catch (err) {
      console.warn('[Borradores] No se pudo borrar el borrador de la orden enviada:', err.message);
    }
    return res.status(201).json({
      success: true,
      message: 'Nueva orden de examen qPCR generada exitosamente',
      data: newOrder,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
};

const orderErrorResponse = (res, error) => res.status(error.statusCode || 500).json({
  success: false,
  message: error.message,
  ...(error.code ? { code: error.code } : {}),
});

export const cancelExamOrder = async (req, res) => {
  try {
    const { orderId, reason, requestedBy } = req.body || {};
    const data = await patientService.cancelExamOrder(req.params.id, orderId, { reason, requestedBy });
    return res.json({ success: true, message: 'Solicitud cancelada', data });
  } catch (error) {
    return orderErrorResponse(res, error);
  }
};

export const requestMissingSamples = async (req, res) => {
  try {
    const { orderId, samples, notes, sampleCollectionDate, sampleCollectionTime, requestedBy } = req.body || {};
    const data = await patientService.requestMissingSampleCollection(req.params.id, orderId, {
      samples, notes, sampleCollectionDate, sampleCollectionTime, requestedBy,
    });
    return res.status(201).json({ success: true, message: 'Recolección de muestras faltantes solicitada', data });
  } catch (error) {
    return orderErrorResponse(res, error);
  }
};

export const editExamOrder = async (req, res) => {
  try {
    const { orderId, profiles, samplesConfirmed, requestedBy } = req.body || {};
    const data = await patientService.editExamOrderProfiles(req.params.id, orderId, { profiles, samplesConfirmed, requestedBy });
    return res.json({ success: true, message: 'Solicitud actualizada', data });
  } catch (error) {
    return orderErrorResponse(res, error);
  }
};

export const addConsultation = (req, res) => {
  try {
    const { id } = req.params;
    const result = patientService.addConsultation(id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Consulta médica registrada con éxito',
      data: result,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
};

export const testKeaConnection = async (req, res) => {
  try {
    const result = await patientService.testKeaConnection();
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const syncKeaPatients = async (req, res) => {
  try {
    const result = await patientService.syncPatientsWithKea();
    return res.json({ success: true, data: result });
  } catch (error) {
    const status = error.code === 'API_MODE_DISABLED' ? 403 : (error.status || 500);
    return res.status(status).json({
      success: false,
      code: error.code || 'KEA_SYNC_ERROR',
      message: error.message,
      details: error.details,
    });
  }
};

