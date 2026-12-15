import crypto from 'crypto';
import { clinicService } from './clinicService.js';
import { findAccount, clinicEmail, maskEmail } from './passwordResetService.js';
import { issueSessionToken, accountBlockedReason, cleanNit } from '../middlewares/sessionAuth.js';
import { sanitizeClinic } from '../utils/sanitize.js';
import { effectivePermissions } from '../utils/permissions.js';

/**
 * Inicio de sesiÃ³n del portal veterinario, validado en el servidor.
 *
 * - La cuenta se busca solo por coincidencia exacta: NIT/cÃ©dula, correo o tarjeta profesional.
 * - La contraseÃ±a se compara aquÃ­; el navegador nunca recibe contraseÃ±as.
 * - Las cuentas sin contraseÃ±a deben crearla con un cÃ³digo enviado a su correo registrado.
 * - Tras varios intentos fallidos desde el mismo equipo se bloquea el acceso por 15 minutos.
 */

const MAX_FAILED = 8;
const WINDOW_MS = 15 * 60 * 1000;
const failed = new Map(); // ip -> { count, firstAt, lockedUntil }

function httpError(message, status = 400, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function checkLock(ip) {
  const entry = failed.get(ip);
  if (entry?.lockedUntil > Date.now()) {
    const minutes = Math.ceil((entry.lockedUntil - Date.now()) / 60000);
    throw httpError(`Demasiados intentos fallidos. Intenta de nuevo en ${minutes} minuto(s) o recupera tu contraseÃ±a.`, 429);
  }
}

function registerFailure(ip) {
  const now = Date.now();
  const entry = failed.get(ip) || { count: 0, firstAt: now, lockedUntil: 0 };
  if (now - entry.firstAt > WINDOW_MS) Object.assign(entry, { count: 0, firstAt: now });
  entry.count += 1;
  if (entry.count >= MAX_FAILED) entry.lockedUntil = now + WINDOW_MS;
  failed.set(ip, entry);
}

/** Compara en tiempo constante (sin revelar la longitud por el tiempo de respuesta) */
function passwordMatches(input, saved) {
  const a = crypto.createHash('sha256').update(String(input)).digest();
  const b = crypto.createHash('sha256').update(String(saved)).digest();
  return crypto.timingSafeEqual(a, b);
}

const savedPasswordOf = (account) => String(
  account.kind === 'vet'
    ? (account.vet.contrasena || account.vet.password || account.vet.pin || '')
    : (account.clinic.contrasena || account.clinic.password || '')
).trim();

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/** Datos de la sesiÃ³n que usa el portal (los mismos campos que antes armaba el navegador) */
export function buildSession(clinic, vet = null) {
  const nombre = clinic.type === 'independiente' ? clinic.nombreMedico : clinic.nombreVeterinaria;
  const base = {
    clinicId: clinic.id,
    nombre: nombre || clinic.nombreVeterinaria || clinic.nombreMedico || '',
    nit: clinic.nit || clinic.cedula,
    type: clinic.type,
    director: clinic.directorMedico?.nombre || clinic.nombreMedico || '',
    ciudad: clinic.recoleccion?.ciudad || '',
    loginAt: new Date().toISOString(),
    // Permisos efectivos de la sesión (la cuenta de la veterinaria los tiene todos)
    permisos: effectivePermissions(vet),
  };
  if (!vet) {
    return {
      ...base,
      isVeterinarioAsociado: false,
      email: clinic.correos?.facturacion || clinic.correos?.resultados || '',
      telefono: clinic.directorMedico?.telefono || clinic.administrativa?.telefonoPagos || '',
    };
  }
  const accesoPendiente = vet.accesoPendiente === true;
  return {
    ...base,
    isVeterinarioAsociado: true,
    vetId: vet.id,
    vetNombre: vet.nombre,
    vetCedula: vet.cedula,
    vetTarjetaProfesional: vet.tarjetaProfesional,
    vetRol: vet.rol || 'veterinario_planta',
    vetRolNombre: vet.rolNombre || 'Veterinario de Planta',
    vetPermisos: effectivePermissions(vet),
    vetAccesoPendiente: accesoPendiente,
    vetEmail: vet.email,
    vetTelefono: vet.telefono,
    vetSedeId: vet.sedeId,
    vetSedeNombre: vet.sedeNombre,
    email: vet.email || clinic.correos?.facturacion || '',
    telefono: vet.telefono || clinic.directorMedico?.telefono || '',
    ciudad: vet.ciudad || base.ciudad,
  };
}

/** SesiÃ³n + token + veterinaria (sin datos sensibles) */
export function startSession(clinic, vet = null) {
  const { token, expiresAt } = issueSessionToken({ clinicId: clinic.id, nit: cleanNit(clinic.nit || clinic.cedula), vetId: vet?.id || '' });
  return {
    session: { ...buildSession(clinic, vet), token, tokenExpiresAt: expiresAt },
    clinic: sanitizeClinic(clinic),
  };
}

export const portalAuthService = {
  async login({ identifier, password }, ip = 'unknown') {
    const id = String(identifier || '').trim();
    if (!id) throw httpError('Ingresa tu NIT, cÃ©dula, tarjeta profesional o correo electrÃ³nico.');
    checkLock(ip);

    let account = findAccount(id);
    if (!account) {
      // Puede ser una cuenta reciÃ©n creada en Kea que aÃºn no se ha sincronizado
      await clinicService.syncFromKea().catch(() => {});
      account = findAccount(id);
    }
    if (!account) {
      registerFailure(ip);
      throw httpError(`No encontramos una cuenta con "${id}". Verifica el NIT, cÃ©dula, tarjeta profesional o correo, o regÃ­strate si eres un cliente nuevo.`, 404);
    }

    const blocked = accountBlockedReason(account.clinic, account.vet);
    if (blocked) {
      const motivo = account.vet?.motivoBloqueo || account.clinic.adminControl?.motivo;
      throw httpError(`${blocked}${motivo ? ` Motivo: ${motivo}.` : ''} ComunÃ­cate con ${account.vet ? `el administrador de ${account.clinic.nombreVeterinaria || 'tu veterinaria'}` : 'On Site Diagnostic'}.`, 403);
    }

    const saved = savedPasswordOf(account);
    if (!saved) {
      // Cuenta sin contraseÃ±a: debe crearla con un cÃ³digo enviado a su correo
      const email = account.kind === 'vet' ? (isEmail(account.vet.email) ? account.vet.email : '') : clinicEmail(account.clinic);
      return {
        needsPassword: true,
        maskedEmail: email ? maskEmail(email) : '',
        hasEmail: Boolean(email),
      };
    }

    if (!String(password || '').trim()) {
      throw httpError('Ingresa tu contraseÃ±a.', 400);
    }
    if (!passwordMatches(String(password).trim(), saved)) {
      registerFailure(ip);
      throw httpError('La contraseÃ±a es incorrecta. Verifica e intenta de nuevo, o recupera tu contraseÃ±a.', 401);
    }

    failed.delete(ip);
    return startSession(account.clinic, account.kind === 'vet' ? account.vet : null);
  },

  /** SesiÃ³n actual con los datos mÃ¡s recientes (permisos, estado del mÃ©dico) */
  me(auth) {
    const { session, clinic } = startSession(auth.clinic, auth.vet);
    return { session, clinic };
  },
};

export default portalAuthService;
