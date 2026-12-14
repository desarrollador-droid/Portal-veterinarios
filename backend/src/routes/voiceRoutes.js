import express, { Router } from 'express';
import { voiceService } from '../services/voiceService.js';

const router = Router();

const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (error) {
    const status = error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status >= 500) console.warn('[Voice API]', error.message);
    res.status(status).json({ success: false, message: error.message || 'Error en el asistente de voz.' });
  }
};

// Estado de configuración del asistente
router.get('/status', handle(async () => voiceService.getStatus()));

// Transcripción: el cuerpo es el audio crudo (audio/webm, audio/ogg, audio/mp4...)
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

// Extracción estructurada de la consulta a partir de la transcripción
router.post('/extract', handle(async (req) => {
  const { transcript, currentSection, scope } = req.body || {};
  return voiceService.extract(transcript, currentSection, scope);
}));

export default router;
