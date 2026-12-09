import crypto from 'crypto';
import dotenv from 'dotenv';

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
 * Valida las credenciales del administrador de plataforma (ADMIN_EMAIL / ADMIN_PASSWORD)
 */
export const verifyAdminCredentials = (email, password) => {
  if (!isAdminConfigured()) return false;
  const emailOk = safeEqual(String(email || '').trim().toLowerCase(), String(process.env.ADMIN_EMAIL).trim().toLowerCase());
  const passOk = safeEqual(String(password || ''), String(process.env.ADMIN_PASSWORD));
  return emailOk && passOk;
};

/**
 * Emite un token firmado (HMAC-SHA256) para la sesión de administrador
 */
export const issueAdminToken = (email) => {
  const payload = {
    sub: String(email).trim().toLowerCase(),
    role: 'admin',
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
    return payload;
  } catch (_) {
    return null;
  }
};

/**
 * Middleware Express: exige un token de administrador válido en el header Authorization
 */
export const requireAdmin = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyAdminToken(token);
  if (!payload) {
    return res.status(401).json({
      success: false,
      message: 'Sesión de administrador inválida o expirada. Inicia sesión nuevamente.',
    });
  }
  req.admin = payload;
  return next();
};
