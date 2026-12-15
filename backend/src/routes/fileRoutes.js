import { Router } from 'express';
import { fileStorageService, parseFileToken } from '../services/fileStorageService.js';
import { requireSession } from '../middlewares/sessionAuth.js';

const router = Router();

// LÃ­mite simple de subidas por IP (30 cada 10 minutos)
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;
const UPLOAD_MAX = 30;
const uploadsByIp = new Map();
function uploadRateLimited(ip) {
  const now = Date.now();
  const recent = (uploadsByIp.get(ip) || []).filter((t) => now - t < UPLOAD_WINDOW_MS);
  recent.push(now);
  uploadsByIp.set(ip, recent);
  return recent.length > UPLOAD_MAX;
}

const publicBase = (req) => (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

/**
 * POST /api/files
 * Body: { dataUrl, fileName, category, ownerId }
 * Responde: { success, data: { ...ref, url } } donde url es la direcciÃ³n del backend que entrega el archivo.
 */
router.post('/', requireSession, async (req, res) => {
  try {
    if (uploadRateLimited(req.ip)) {
      return res.status(429).json({ success: false, message: 'Demasiadas subidas seguidas. Intenta de nuevo en unos minutos.' });
    }
    const { dataUrl, fileName, category, ownerId } = req.body || {};
    const ref = await fileStorageService.upload({ dataUrl, fileName, category, ownerId });
    return res.status(201).json({ success: true, data: { ...ref, url: `${publicBase(req)}/api/files/${ref.token}` } });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[files] Error al subir archivo:', err.message);
    return res.status(status).json({ success: false, message: err.message || 'No se pudo subir el archivo.' });
  }
});

/**
 * GET /api/files/:token
 * Entrega el archivo (en lÃ­nea). ?download=1 fuerza la descarga con su nombre original.
 */
router.get('/:token', async (req, res) => {
  const ref = parseFileToken(req.params.token);
  if (!ref) return res.status(404).json({ success: false, message: 'Archivo no encontrado.' });
  try {
    const { buffer, mimeType } = await fileStorageService.fetchFile(ref);
    const safeName = (ref.fileName || 'archivo').replace(/["\r\n]/g, '');
    const disposition = req.query.download ? 'attachment' : 'inline';
    res.set({
      'Content-Type': mimeType,
      'Content-Length': buffer.length,
      'Content-Disposition': `${disposition}; filename="${safeName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Cache-Control': 'private, max-age=600',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    return res.send(buffer);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[files] Error al entregar archivo:', err.message);
    return res.status(status).json({ success: false, message: err.message || 'No se pudo obtener el archivo.' });
  }
});

export default router;
