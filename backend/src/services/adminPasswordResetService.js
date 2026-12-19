import crypto from 'crypto';
import { adminOtpService } from './adminOtpService.js';
import { adminCredentialService } from './adminCredentialService.js';

/**
 * Recuperación de la contraseña del administrador de plataforma.
 *
 *  1. requestCode(email): si el correo es ADMIN_EMAIL, envía un código de 6 dígitos por los mismos canales
 *     del 2FA (correo a ADMIN_2FA_EMAIL/ADMIN_EMAIL y SMS a ADMIN_2FA_PHONE). La respuesta es la misma
 *     sea o no el correo del administrador, para no revelar cuál es.
 *  2. confirmReset(email, code, newPassword): valida el código y guarda el hash de la contraseña nueva
 *     en Kea (tabla ADMIN_ACCESO). Desde ese momento ADMIN_PASSWORD del .env deja de servir.
 *
 * Los códigos se guardan solo como hash, en memoria, y vencen a los 10 minutos.
 */

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_REQUESTS = 5;
export const ADMIN_MIN_PASSWORD_LENGTH = 12;

let pending = null; // { hash, expiresAt, attempts, sentAt }
const ipRequests = new Map(); // ip -> [timestamps]

const httpError = (message, status = 400) => Object.assign(new Error(message), { status });
const normEmail = (e) => String(e || '').trim().toLowerCase();
const adminEmail = () => normEmail(process.env.ADMIN_EMAIL);
const secret = () => process.env.PASSWORD_RESET_SECRET || process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET || '';
const hashCode = (code) => crypto.createHmac('sha256', secret()).update(`admin-reset:${code}`).digest('hex');

const safeEqualHex = (a, b) => {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

const registerIpRequest = (ip) => {
  const now = Date.now();
  const list = (ipRequests.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);
  if (list.length >= IP_MAX_REQUESTS) {
    throw httpError('Demasiadas solicitudes desde este equipo. Intenta de nuevo en 15 minutos.', 429);
  }
  list.push(now);
  ipRequests.set(ip, list);
};

/** Reglas de la contraseña nueva del administrador; devuelve el mensaje de error o null */
const passwordProblem = (pass) => {
  if (pass.length < ADMIN_MIN_PASSWORD_LENGTH) return `La contraseña debe tener al menos ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`;
  if (!/[a-zA-Z]/.test(pass) || !/\d/.test(pass)) return 'La contraseña debe combinar letras y números.';
  return null;
};

export const adminPasswordResetService = {
  getStatus() {
    return {
      available: adminCredentialService.isConfigured() && adminOtpService.isEnabled(),
      minPasswordLength: ADMIN_MIN_PASSWORD_LENGTH,
      codeTtlMinutes: Math.round(CODE_TTL_MS / 60000),
    };
  },

  async requestCode(email, ip = 'unknown') {
    if (!normEmail(email)) throw httpError('Ingresa el correo de administrador.');
    if (!adminCredentialService.isConfigured()) {
      throw httpError('La recuperación de la contraseña de administrador aún no está configurada (falta la tabla ADMIN_ACCESO de Kea).', 503);
    }
    if (!adminOtpService.isEnabled()) {
      throw httpError('No hay correo ni SMS configurados para enviar el código. Configura SMTP o Twilio en el servidor.', 503);
    }
    registerIpRequest(ip);

    const generic = {
      message: 'Si el correo corresponde al administrador, enviamos un código de verificación a sus canales registrados.',
      expiresInMinutes: Math.round(CODE_TTL_MS / 60000),
    };
    // Otro correo: misma respuesta, sin enviar nada
    if (normEmail(email) !== adminEmail()) return generic;

    if (pending && Date.now() - pending.sentAt < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - pending.sentAt)) / 1000);
      throw httpError(`Ya enviamos un código. Podrás pedir otro en ${wait} segundos.`, 429);
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await adminOtpService.deliver(code, { minutes: Math.round(CODE_TTL_MS / 60000), purpose: 'reset' });
    pending = { hash: hashCode(code), expiresAt: Date.now() + CODE_TTL_MS, attempts: 0, sentAt: Date.now() };
    return generic;
  },

  async confirmReset(email, code, newPassword) {
    const invalid = () => httpError('El código no es válido o venció. Solicita uno nuevo.', 400);
    if (normEmail(email) !== adminEmail() || !pending) throw invalid();
    if (Date.now() > pending.expiresAt) {
      pending = null;
      throw invalid();
    }
    if (pending.attempts >= MAX_ATTEMPTS) {
      pending = null;
      throw httpError('Superaste el número de intentos. Solicita un nuevo código.', 429);
    }

    const cleanCode = String(code || '').replace(/\D/g, '');
    if (cleanCode.length !== 6 || !safeEqualHex(pending.hash, hashCode(cleanCode))) {
      pending.attempts += 1;
      const left = MAX_ATTEMPTS - pending.attempts;
      if (left <= 0) pending = null;
      throw httpError(left > 0 ? `El código no es correcto. Te quedan ${left} intento(s).` : 'Superaste el número de intentos. Solicita un nuevo código.', 400);
    }

    const pass = String(newPassword || '');
    const problem = passwordProblem(pass);
    if (problem) throw httpError(problem);
    if (await adminCredentialService.verifyPassword(pass)) {
      throw httpError('La contraseña nueva debe ser distinta de la actual.');
    }

    await adminCredentialService.setPassword(pass);
    pending = null;
    return { updated: true };
  },
};

export default adminPasswordResetService;
