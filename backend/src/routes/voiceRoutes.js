import express, { Router } from 'express';
import { voiceService } from '../services/voiceService.js';
import { requireSession } from '../middlewares/sessionAuth.js';
import { fileStorageService } from '../services/fileStorageService.js';
import { patientService } from '../services/patientService.js';

const router = Router();
router.use(requireSession);

const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (error) {
    const status = error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status >= 500) console.warn('[Voice API]', error.message);
    res.status(status).json({ success: false, message: error.message || 'Error en el asistente de voz.' });
  }
};

// Estado de configuraciÃ³n del asistente
router.get('/status', handle(async () => voiceService.getStatus()));

// TranscripciÃ³n: el cuerpo es el audio crudo (audio/webm, audio/ogg, audio/mp4...)
router.post(
  '/transcribe',
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '25mb' }),
  handle(async (req) => {
    const mimeType = String(req.headers['content-type'] || 'audio/webm');
    const prompt = String(req.query.prompt || '').slice(0, 1000);
    const transcript = await voiceService.transcribe(req.body, mimeType, prompt);
    return { transcript };
  })
);

// ExtracciÃ³n estructurada de la consulta a partir de la transcripciÃ³n
router.post('/extract', handle(async (req) => {
  const { transcript, currentSection, scope } = req.body || {};
  return voiceService.extract(transcript, currentSection, scope);
}));

// Audio completo de un dictado: se guarda privado en Cloudinary y el enlace queda en el paciente
// (y en Kea, columna de adjuntos de PACIENTE). Body: { patientId, dataUrl, transcript, durationSec, context }
const publicBase = (req) => (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const statusError = (status, message) => Object.assign(new Error(message), { status });

router.post('/recordings', handle(async (req) => {
  const { patientId, dataUrl, transcript, durationSec, context } = req.body || {};
  const id = String(patientId || '').trim();
  if (!id) throw statusError(400, 'Falta el paciente del dictado.');
  const owns = patientService.patientBelongsTo(id, req.auth.nit, req.auth.clinicId);
  if (owns === null) throw statusError(404, 'Paciente no encontrado.');
  if (!owns) throw statusError(403, 'Este paciente no pertenece a tu veterinaria.');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const ref = await fileStorageService.upload({
    dataUrl,
    fileName: `dictado-${id}-${stamp}`,
    category: 'dictado-voz',
    ownerId: id,
    allowAudio: true,
  });
  const recording = patientService.addVoiceRecording(id, {
    ...ref,
    fileName: `dictado-${stamp}.${ref.format || 'webm'}`,
    url: `${publicBase(req)}/api/files/${ref.token}`,
    transcript,
    durationSec: Number(durationSec),
    context,
    recordedBy: req.auth.vet?.nombre || req.auth.clinic?.nombreVeterinaria || req.auth.clinic?.nombre || '',
  });
  return { recording };
}));

export default router;
