import { Router } from 'express';
import { passwordResetService } from '../services/passwordResetService.js';

const router = Router();

const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (error) {
    const status = error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status >= 500) console.warn('[Auth API]', error.message);
    res.status(status).json({
      success: false,
      message: status === 500 ? 'Error inesperado. Intenta de nuevo.' : error.message,
    });
  }
};

const clientIp = (req) =>
  String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';

// Estado de la recuperación de contraseña (si el correo está configurado)
router.get('/password-reset/status', handle(async () => passwordResetService.getStatus()));

// Paso 1: enviar el código de verificación al correo registrado
router.post('/password-reset/request', handle(async (req) => {
  const { identifier } = req.body || {};
  return passwordResetService.requestCode(identifier, clientIp(req));
}));

// Paso 2: validar el código y definir la nueva contraseña
router.post('/password-reset/confirm', handle(async (req) => {
  const { identifier, code, newPassword } = req.body || {};
  return passwordResetService.confirmReset(identifier, code, newPassword);
}));

export default router;
