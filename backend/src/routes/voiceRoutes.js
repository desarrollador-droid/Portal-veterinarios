import express, { Router } from 'express';
import { voiceService } from '../services/voiceService.js';
import { requireSession } from '../middlewares/sessionAuth.js';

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

export default router;
