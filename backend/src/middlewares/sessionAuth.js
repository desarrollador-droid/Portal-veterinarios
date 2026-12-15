import crypto from 'crypto';
import dotenv from 'dotenv';
import { clinicService } from '../services/clinicService.js';
import { effectivePermissions, hasPermission, PERMISSION_LABELS } from '../utils/permissions.js';

dotenv.config();

/**
 * Sesión del portal veterinario (veterinaria o médico asociado).
 *
 * Token firmado con HMAC-SHA256 (mismo esquema que el del administrador), válido 12 horas.
 * En cada petición se vuelve a comprobar que la cuenta siga activa: si el administrador
 * bloquea la veterinaria o al médico, la sesión deja de servir de inmediato.
 */

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

// Si no hay secreto configurado se usa uno aleatorio: las sesiones se pierden al reiniciar el servidor
let fallbackSecret = '';
const getSecret = () => {
  const configured = process.env.SESSION_SECRET || process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET || '';
  if (configured) return configured;
  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[Sesión] Falta SESSION_SECRET en backend/.env: las sesiones se cerrarán cada vez que se reinicie el servidor.');
  }
  return fallbackSecret;
};

const sign = (payloadB64) => crypto.createHmac('sha256', getSecret()).update(`portal:${payloadB64}`).digest('base64url');

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

export const cleanNit = (v) => String(v || '').replace(/[^0-9]/g, '');

/** Emite la sesión de una veterinaria (vetId vacío) o de un médico asociado */
export function issueSessionToken({ clinicId, nit, vetId = '' }) {
  const payload = {
    role: 'portal',
    clinicId: String(clinicId),
    nit: cleanNit(nit),
    vetId: vetId ? String(vetId) : '',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${payloadB64}.${sign(payloadB64)}`, expiresAt: payload.exp };
}

export function verifySessionToken(token) {
  const [payloadB64, signature] = String(token || '').split('.');
  if (!payloadB64 || !signature || !safeEqual(signature, sign(payloadB64))) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (payload.role !== 'portal' || !payload.clinicId || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

/** Motivo por el que la cuenta ya no puede usar el portal, o null si está activa */
export function accountBlockedReason(clinic, vet) {
  if (!clinic) return 'La cuenta ya no existe.';
  if ((clinic.adminControl?.estado || clinic.estado) === 'inactivo') return 'La cuenta de tu veterinaria está inactiva.';
  if (clinic.adminControl?.accesoPortal === false) return 'El acceso al portal está deshabilitado para tu veterinaria.';
  if (vet && (vet.estado === 'bloqueado' || vet.estado === 'inactivo' || vet.bloqueadoPorAdmin)) {
    return `Tu cuenta está ${vet.estado === 'inactivo' ? 'inactiva' : 'bloqueada'}.`;
  }
  return null;
}

const unauthorized = (res, message, code = 'SESSION_INVALID') =>
  res.status(401).json({ success: false, code, message });

/**
 * Exige una sesión válida del portal y que la cuenta ya tenga acceso aprobado. Deja en req.auth:
 *   { clinicId, nit, vetId, clinic, vet, isOwner, permisos }
 */
export function requireSession(req, res, next) {
  return loadSession(req, res, () => {
    if (req.auth.vet?.accesoPendiente === true) {
      return res.status(403).json({
        success: false,
        code: 'ACCESS_PENDING',
        message: 'Tu veterinaria aún no te ha asignado permisos.',
      });
    }
    return next();
  });
}

/** Igual que requireSession pero deja pasar al asociado pendiente (p. ej. para consultar su estado) */
export function requireSessionAllowPending(req, res, next) {
  return loadSession(req, res, next);
}

/**
 * La sesión debe tener al menos uno de los permisos indicados.
 * La cuenta de la veterinaria (no un médico asociado) los tiene todos.
 */
export const requirePermission = (...ids) => (req, res, next) => {
  const perms = req.auth?.permisos || {};
  if (ids.some((id) => hasPermission(perms, id))) return next();
  const what = PERMISSION_LABELS[ids[0]] || 'hacer esta acción';
  return res.status(403).json({
    success: false,
    code: 'PERMISSION_DENIED',
    permission: ids[0],
    message: `No tienes permiso para ${what}. Pídeselo al administrador de tu veterinaria.`,
  });
};

function loadSession(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return unauthorized(res, 'Inicia sesión para continuar.', 'SESSION_REQUIRED');

  const payload = verifySessionToken(token);
  if (!payload) return unauthorized(res, 'Tu sesión venció. Inicia sesión de nuevo.', 'SESSION_EXPIRED');

  const clinic = clinicService.getById(payload.clinicId);
  const vet = payload.vetId
    ? (clinic?.veterinariosAsociados || []).find((v) => String(v.id) === payload.vetId)
    : null;
  if (payload.vetId && !vet) return unauthorized(res, 'Tu usuario ya no está asociado a esta veterinaria.', 'SESSION_REVOKED');
  const blocked = accountBlockedReason(clinic, vet);
  if (blocked) return unauthorized(res, `${blocked} Comunícate con On Site Diagnostic o con tu veterinaria.`, 'SESSION_REVOKED');

  req.auth = {
    clinicId: String(clinic.id),
    nit: cleanNit(clinic.nit || clinic.cedula) || payload.nit,
    vetId: payload.vetId,
    clinic,
    vet,
    isOwner: !vet,
    permisos: effectivePermissions(vet),
  };
  return next();
}

/** La ruta /:id (o el parámetro indicado) debe ser la veterinaria de la sesión */
export const requireOwnClinic = (param = 'id') => (req, res, next) => {
  if (String(req.params[param]) !== req.auth?.clinicId) {
    return res.status(403).json({ success: false, message: 'No tienes acceso a otra veterinaria.' });
  }
  return next();
};
