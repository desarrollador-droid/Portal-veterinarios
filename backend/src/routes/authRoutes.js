import { Router } from 'express';
import { passwordResetService } from '../services/passwordResetService.js';
import { portalAuthService } from '../services/portalAuthService.js';
import { requireSessionAllowPending } from '../middlewares/sessionAuth.js';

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

// req.ip respeta TRUST_PROXY: X-Forwarded-For solo cuenta si el servidor estÃ¡ detrÃ¡s de un proxy de confianza
const clientIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown';

// Inicio de sesiÃ³n del portal veterinario (veterinaria o mÃ©dico asociado)
router.post('/login', handle(async (req) => {
  const { identifier, password } = req.body || {};
  return portalAuthService.login({ identifier, password }, clientIp(req));
}));

// SesiÃ³n actual con datos frescos (permisos, estado); renueva el token
router.get('/me', requireSessionAllowPending, handle(async (req) => portalAuthService.me(req.auth)));

// Estado de la recuperaciÃ³n de contraseÃ±a (si el correo estÃ¡ configurado)
router.get('/password-reset/status', handle(async () => passwordResetService.getStatus()));

// Paso 1: enviar el cÃ³digo de verificaciÃ³n al correo registrado (purpose: 'reset' | 'create')
router.post('/password-reset/request', handle(async (req) => {
  const { identifier, purpose } = req.body || {};
  return passwordResetService.requestCode(identifier, clientIp(req), { purpose: purpose === 'create' ? 'create' : 'reset' });
}));

// Paso 2: validar el cÃ³digo y definir la nueva contraseÃ±a
router.post('/password-reset/confirm', handle(async (req) => {
  const { identifier, code, newPassword } = req.body || {};
  return passwordResetService.confirmReset(identifier, code, newPassword);
}));

export default router;
