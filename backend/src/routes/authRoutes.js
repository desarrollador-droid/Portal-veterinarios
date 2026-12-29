import { Router } from 'express';
import { passwordResetService } from '../services/passwordResetService.js';
import { portalAuthService } from '../services/portalAuthService.js';
import { requireSessionAllowPending } from '../middlewares/sessionAuth.js';
import { findAccount } from '../services/passwordResetService.js';
import { loginLogistica, PIN_REGEX } from '../services/logisticaLoginService.js';
import { isLogisticaConfigured } from '../middlewares/logisticaAuth.js';
import { isStaffConfigured, issueStaffToken } from '../middlewares/adminAuth.js';
import { internalUserService } from '../services/internalUserService.js';
import { MensajerosError } from '../services/mensajerosService.js';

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

/** Sesión del panel para un usuario interno ya validado */
const sesionPersonal = (u) => {
  const { token, expiresAt } = issueStaffToken(u.id);
  return { token, expiresAt, usuario: u.usuario, nombre: u.nombre, cargo: u.cargo, modulos: u.permisos || {} };
};

// Login único del portal. El administrador principal entra aparte (con verificación por SMS).
// 1. Personal interno de OSD (usuario o correo + contraseña) → panel de administración con sus permisos
// 2. Veterinarias y médicos (NIT, cédula, tarjeta profesional o correo + contraseña) → portal veterinario
// 3. Supervisores y mensajeros (usuario + PIN de la app de mensajeros) → portal de logística
router.post('/login', handle(async (req) => {
  const { identifier, password } = req.body || {};
  const ip = clientIp(req);
  const id = String(identifier || '').trim();
  const pin = String(password || '').trim();

  const interno = id && isStaffConfigured() ? internalUserService.findByIdentifier(id) : null;
  if (interno) {
    try {
      return { staff: sesionPersonal(internalUserService.authenticate(id, password)) };
    } catch (err) {
      // Si el mismo correo también es de una veterinaria, puede que estuviera entrando como veterinaria
      if (!(err.status === 401 && findAccount(id))) throw err;
    }
  }

  // Solo se prueba con la app de mensajeros si lo escrito no es una cuenta del portal y la clave es un PIN
  if (!id || !PIN_REGEX.test(pin) || findAccount(id) || !isLogisticaConfigured()) {
    return portalAuthService.login({ identifier, password }, ip);
  }

  let errorLogistica;
  try {
    return { logistica: await loginLogistica(id, pin, ip) };
  } catch (err) {
    const esMensajeros = err instanceof MensajerosError;
    // Bloqueado por PIN errados, demasiados intentos o sin rol de logística: se informa tal cual
    if ((esMensajeros && err.code === 'BLOQUEADO') || [403, 429].includes(err.status)) {
      throw Object.assign(new Error(err.message), { status: err.status });
    }
    errorLogistica = err;
  }

  // La app no lo reconoce (o no respondió): puede ser una veterinaria recién creada en Kea
  try {
    return await portalAuthService.login({ identifier, password }, ip);
  } catch (err) {
    const sinConexion = errorLogistica instanceof MensajerosError && ['RED', 'RESPUESTA'].includes(errorLogistica.code);
    if (err.status === 404 && sinConexion) {
      throw Object.assign(new Error(`${errorLogistica.message} Si eres mensajero o supervisor, intenta de nuevo en unos minutos.`), { status: 503 });
    }
    if (err.status === 404) {
      throw Object.assign(new Error('Los datos no coinciden con ninguna cuenta. Verifica tu NIT, cédula, tarjeta profesional, correo o usuario, y tu contraseña o PIN.'), { status: 401 });
    }
    throw err;
  }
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
