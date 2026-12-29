import crypto from 'crypto';
import dotenv from 'dotenv';
import { adminCredentialService, getAdminPasswordChangedAt } from '../services/adminCredentialService.js';
import { internalUserService } from '../services/internalUserService.js';

dotenv.config();

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

const failedAttempts = new Map(); // ip -> { count, firstAt, lockedUntil }

const getSecret = () => process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET || '';

const b64url = (input) => Buffer.from(input).toString('base64url');

const sign = (payloadB64) => crypto
  .createHmac('sha256', getSecret())
  .update(payloadB64)
  .digest('base64url');

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Indica si las credenciales de administrador están configuradas en el entorno
 */
export const isAdminConfigured = () => Boolean(
  process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && getSecret()
);

export const isIpLocked = (ip) => {
  const entry = failedAttempts.get(ip);
  return Boolean(entry?.lockedUntil && entry.lockedUntil > Date.now());
};

export const registerFailedAttempt = (ip) => {
  const now = Date.now();
  const entry = failedAttempts.get(ip) || { count: 0, firstAt: now, lockedUntil: 0 };
  if (now - entry.firstAt > LOCKOUT_MS) {
    entry.count = 0;
    entry.firstAt = now;
  }
  entry.count += 1;
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
  }
  failedAttempts.set(ip, entry);
};

export const clearFailedAttempts = (ip) => failedAttempts.delete(ip);

/**
 * Valida las credenciales del administrador de plataforma.
 * La contraseña es la restablecida (hash en Kea ADMIN_ACCESO) o, si nunca se ha restablecido, ADMIN_PASSWORD.
 */
export const verifyAdminCredentials = async (email, password) => {
  if (!isAdminConfigured()) return false;
  const emailOk = safeEqual(String(email || '').trim().toLowerCase(), String(process.env.ADMIN_EMAIL).trim().toLowerCase());
  const passOk = await adminCredentialService.verifyPassword(password);
  return emailOk && passOk;
};

/* ---------------- Verificación en dos pasos (código por SMS) ---------------- */

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const otpChallenges = new Map(); // challengeId -> { email, codeHash, expiresAt, attempts, sentAt }

const hashCode = (challengeId, code) => crypto
  .createHmac('sha256', getSecret())
  .update(`${challengeId}:${code}`)
  .digest('base64url');

const purgeExpiredChallenges = () => {
  const now = Date.now();
  for (const [id, ch] of otpChallenges) if (ch.expiresAt < now) otpChallenges.delete(id);
};

/** Crea un reto con un código de 6 dígitos; devuelve el id del reto y el código a enviar */
export const createOtpChallenge = (email) => {
  purgeExpiredChallenges();
  const challengeId = crypto.randomBytes(18).toString('base64url');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  otpChallenges.set(challengeId, {
    email: String(email).trim().toLowerCase(),
    codeHash: hashCode(challengeId, code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    sentAt: Date.now(),
  });
  return { challengeId, code, expiresAt: Date.now() + OTP_TTL_MS };
};

/** Genera un código nuevo para un reto vigente (reenvío), respetando el tiempo de espera */
export const refreshOtpChallenge = (challengeId) => {
  const ch = otpChallenges.get(String(challengeId || ''));
  if (!ch || ch.expiresAt < Date.now()) return { error: 'expired' };
  const wait = ch.sentAt + OTP_RESEND_COOLDOWN_MS - Date.now();
  if (wait > 0) return { error: 'cooldown', waitSeconds: Math.ceil(wait / 1000) };
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  ch.codeHash = hashCode(challengeId, code);
  ch.expiresAt = Date.now() + OTP_TTL_MS;
  ch.attempts = 0;
  ch.sentAt = Date.now();
  return { code, expiresAt: ch.expiresAt };
};

/** Verifica el código; devuelve { ok, email } o { ok:false, reason } */
export const verifyOtpChallenge = (challengeId, code) => {
  const id = String(challengeId || '');
  const ch = otpChallenges.get(id);
  if (!ch || ch.expiresAt < Date.now()) {
    otpChallenges.delete(id);
    return { ok: false, reason: 'expired' };
  }
  ch.attempts += 1;
  const clean = String(code || '').replace(/\D/g, '');
  if (clean.length === 6 && safeEqual(hashCode(id, clean), ch.codeHash)) {
    otpChallenges.delete(id);
    return { ok: true, email: ch.email };
  }
  if (ch.attempts >= OTP_MAX_ATTEMPTS) {
    otpChallenges.delete(id);
    return { ok: false, reason: 'too_many' };
  }
  return { ok: false, reason: 'invalid', remaining: OTP_MAX_ATTEMPTS - ch.attempts };
};

/**
 * Emite un token firmado (HMAC-SHA256) para la sesión de administrador
 */
export const issueAdminToken = (email) => {
  const payload = {
    sub: String(email).trim().toLowerCase(),
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = b64url(JSON.stringify(payload));
  return { token: `${payloadB64}.${sign(payloadB64)}`, expiresAt: payload.exp };
};

export const verifyAdminToken = (token) => {
  if (!token || !getSecret()) return null;
  const [payloadB64, signature] = String(token).split('.');
  if (!payloadB64 || !signature) return null;
  if (!safeEqual(signature, sign(payloadB64))) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (payload.role !== 'admin' || !payload.exp || payload.exp < Date.now()) return null;
    // Sesiones abiertas antes de restablecer la contraseña dejan de valer
    if (!payload.iat || payload.iat < getAdminPasswordChangedAt()) return null;
    return payload;
  } catch (_) {
    return null;
  }
};

/* ---------------- Personal interno (cuentas propias del portal) ---------------- */

export const isStaffConfigured = () => Boolean(getSecret());

/** Token del personal interno: mismo formato que el de admin, con role 'staff' y el id del usuario */
export const issueStaffToken = (userId) => {
  const payload = {
    sub: String(userId),
    role: 'staff',
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = b64url(JSON.stringify(payload));
  return { token: `${payloadB64}.${sign(payloadB64)}`, expiresAt: payload.exp };
};

export const verifyStaffToken = (token) => {
  if (!token || !getSecret()) return null;
  const [payloadB64, signature] = String(token).split('.');
  if (!payloadB64 || !signature || !safeEqual(signature, sign(payloadB64))) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (payload.role !== 'staff' || !payload.sub || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (_) {
    return null;
  }
};

/**
 * Middleware Express: exige un token de administrador o de personal interno.
 * Con personal interno deja req.staff; qué rutas puede usar lo decide requireStaffAccess.
 */
export const requireAdmin = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyAdminToken(token);
  if (payload) {
    req.admin = payload;
    return next();
  }
  const staff = verifyStaffToken(token);
  // La sesión del personal vale mientras el usuario siga activo y no le hayan cambiado la contraseña
  const user = staff ? internalUserService.sessionUser(staff.sub, staff.iat) : null;
  if (user) {
    req.staff = { id: user.id, usuario: user.usuario, nombre: user.nombre, cargo: user.cargo, permisos: user.permisos || {}, exp: staff.exp };
    // Lo que se registre a nombre de quien hizo el cambio queda con su usuario
    req.admin = { sub: `${user.usuario} (personal OSD)`, role: 'staff', exp: staff.exp };
    return next();
  }
  return res.status(401).json({
    success: false,
    message: 'Sesión de administrador inválida o expirada. Inicia sesión nuevamente.',
  });
};

/** Solo el administrador principal (no el personal interno) */
export const requireMainAdmin = (req, res, next) => {
  if (req.staff) {
    return res.status(403).json({ success: false, code: 'PROHIBIDO', message: 'Esta sección es solo para el administrador principal.' });
  }
  return next();
};
