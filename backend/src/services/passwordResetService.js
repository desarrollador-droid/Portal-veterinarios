import crypto from 'crypto';
import { clinicService } from './clinicService.js';
import { keaService } from './keaService.js';
import { emailService } from './emailService.js';

/**
 * Recuperación de contraseña con código de verificación enviado al correo registrado.
 *
 * Flujo:
 *  1. requestCode(identifier): busca la veterinaria / médico (NIT, cédula, correo o tarjeta profesional),
 *     genera un código de 6 dígitos y lo envía al correo registrado.
 *  2. confirmReset(identifier, code, newPassword): valida el código y actualiza la contraseña
 *     en el portal y en Kea Tools (campo OBSERVACIONES con la etiqueta [PWD:...]).
 *
 * Los códigos se guardan solo como hash HMAC, en memoria, y vencen a los 15 minutos.
 */

const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_REQUESTS = 10;
const MIN_PASSWORD_LENGTH = 6;

// Identidad visual del correo
const BRAND = '#6F2BCC';
// Logo alojado en Cloudinary (PNG a 2x para pantallas de alta densidad; PNG porque algunos clientes de correo no muestran WebP/AVIF)
const LOGO_URL = process.env.EMAIL_LOGO_URL
  || 'https://res.cloudinary.com/oiaig120/image/upload/f_png,w_264/vetlab/osd-logo.png';

const pendingCodes = new Map(); // accountKey -> { hash, expiresAt, attempts, sentAt, email }
const ipRequests = new Map(); // ip -> [timestamps]

const SECRET = () =>
  process.env.PASSWORD_RESET_SECRET || process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET || 'vetlab-password-reset';

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function cleanNumber(val) {
  if (!val) return '';
  return String(val).replace(/[^0-9]/g, '').trim();
}

function nitMatches(a, b) {
  const x = cleanNumber(a);
  const y = cleanNumber(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length === y.length + 1 && x.startsWith(y)) return true;
  if (y.length === x.length + 1 && y.startsWith(x)) return true;
  return false;
}

const normEmail = (e) => String(e || '').trim().toLowerCase();
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e));
const normTp = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function hashCode(accountKey, code) {
  return crypto.createHmac('sha256', SECRET()).update(`${accountKey}:${code}`).digest('hex');
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function maskEmail(email) {
  const [user, domain] = normEmail(email).split('@');
  if (!user || !domain) return '';
  const visible = user.length <= 2 ? user[0] : user.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(3, user.length - visible.length))}@${domain}`;
}

/** Correo principal de la cuenta (columna EMAIL de Kea); si no tiene, el de facturación. */
export function clinicEmail(clinic) {
  return [clinic?.correos?.resultados, clinic?.email, clinic?.correos?.facturacion]
    .map(normEmail)
    .find(isEmail) || '';
}

/**
 * Busca la cuenta con las mismas prioridades del inicio de sesión:
 * NIT exacto de veterinaria → médico asociado (correo, cédula, tarjeta profesional) → veterinaria por correo.
 */
export function findAccount(identifier) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const q = raw.toLowerCase();
  const qNum = cleanNumber(raw.includes('-') ? raw.split('-')[0] : raw) || cleanNumber(raw);
  const clinics = clinicService.getAll();

  const clinicByNit = qNum ? clinics.find((c) => nitMatches(c.nit, qNum) || nitMatches(c.cedula, qNum)) : null;
  if (clinicByNit) return { kind: 'clinic', clinic: clinicByNit };

  for (const clinic of clinics) {
    const vet = (clinic.veterinariosAsociados || []).find((v) => {
      if (q.includes('@') && normEmail(v.email) === q) return true;
      if (qNum && cleanNumber(v.cedula) && cleanNumber(v.cedula) === qNum) return true;
      if (normTp(v.tarjetaProfesional) && normTp(v.tarjetaProfesional) === normTp(q)) return true;
      return false;
    });
    if (vet) return { kind: 'vet', clinic, vet };
  }

  if (q.includes('@')) {
    const clinicByEmail = clinics.find((c) =>
      [c.correos?.facturacion, c.correos?.resultados, c.email].some((e) => normEmail(e) === q)
    );
    if (clinicByEmail) return { kind: 'clinic', clinic: clinicByEmail };
  }
  return null;
}

function accountKeyOf(account) {
  return account.kind === 'vet'
    ? `vet:${account.clinic.id}:${account.vet.id}`
    : `clinic:${account.clinic.id}`;
}

function accountName(account) {
  if (account.kind === 'vet') return account.vet.nombre || 'Médico veterinario';
  return account.clinic.nombreVeterinaria || account.clinic.nombreMedico || 'Veterinaria';
}

function accountBlockedReason(account) {
  const { clinic, vet } = account;
  if ((clinic.adminControl?.estado || clinic.estado) === 'inactivo') {
    return 'La cuenta se encuentra inactiva. Comunícate con On Site Diagnostic para reactivarla.';
  }
  if (clinic.adminControl?.accesoPortal === false) {
    return 'El acceso al portal está deshabilitado para esta cuenta. Comunícate con On Site Diagnostic.';
  }
  if (vet && (vet.estado === 'bloqueado' || vet.bloqueadoPorAdmin || vet.estado === 'inactivo')) {
    return `Tu cuenta está ${vet.estado === 'inactivo' ? 'inactiva' : 'bloqueada'}. Comunícate con el administrador de ${clinic.nombreVeterinaria || 'tu clínica'}.`;
  }
  return null;
}

function registerIpRequest(ip) {
  const now = Date.now();
  const list = (ipRequests.get(ip) || []).filter((t) => now - t < IP_WINDOW_MS);
  if (list.length >= IP_MAX_REQUESTS) {
    throw httpError('Demasiadas solicitudes de recuperación desde este equipo. Intenta de nuevo en 15 minutos.', 429);
  }
  list.push(now);
  ipRequests.set(ip, list);
}

function buildEmail({ name, code, purpose = 'reset' }) {
  const minutes = Math.round(CODE_TTL_MS / 60000);
  const isCreate = purpose === 'create';
  const text = [
    `Hola, ${name}:`,
    '',
    isCreate
      ? 'Para proteger tu cuenta, el Portal Veterinario de On Site Diagnostic ahora pide contraseña. Usa este código para crear la tuya.'
      : 'Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Portal Veterinario de On Site Diagnostic.',
    '',
    `Tu código de verificación es: ${code}`,
    '',
    `El código vence en ${minutes} minutos. Si no solicitaste este cambio, ignora este mensaje: tu contraseña actual sigue siendo válida.`,
    '',
    'On Site Diagnostic',
  ].join('\n');

  const year = new Date().getFullYear();
  const logo = LOGO_URL
    ? `<img src="${LOGO_URL}" width="132" alt="OSD · On Site Diagnostic" style="display:block;width:132px;height:auto;border:0;outline:none;text-decoration:none">`
    : `<span style="font-size:34px;font-weight:900;color:${BRAND};letter-spacing:-1px">osd</span>`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Restablecer contraseña</title></head>
<body style="margin:0;padding:0;background:#f4f1fb;font-family:Arial,Helvetica,sans-serif;color:#1e293b">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">Tu código para restablecer la contraseña del Portal Veterinario OSD es ${code}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1fb">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(43,1,124,0.08)">
        <tr><td style="height:6px;background:${BRAND};background-image:linear-gradient(90deg,#2B017C,${BRAND},#01FADA);font-size:0;line-height:0">&nbsp;</td></tr>
        <tr><td align="center" style="padding:32px 32px 8px">${logo}</td></tr>
        <tr><td align="center" style="padding:0 32px 24px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#8b7bb0">Portal Veterinario</td></tr>
        <tr><td style="padding:0 32px">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#2B017C">${isCreate ? 'Crea tu contraseña' : 'Restablece tu contraseña'}</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6">Hola, <strong>${escapeHtml(name)}</strong>:</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6">${isCreate ? 'Para proteger tu cuenta, el Portal Veterinario de On Site Diagnostic ahora pide contraseña. Usa este código para crear la tuya:' : 'Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Portal Veterinario de On Site Diagnostic. Usa este código para continuar:'}</p>
        </td></tr>
        <tr><td align="center" style="padding:0 32px">
          <div style="display:inline-block;padding:18px 28px;background:#f5f0ff;border:1px solid #e4d8fb;border-radius:14px;font-size:34px;font-weight:bold;letter-spacing:10px;color:${BRAND};font-family:'Courier New',Courier,monospace">${code}</div>
          <p style="margin:12px 0 0;font-size:13px;color:#64748b">Vence en ${minutes} minutos</p>
        </td></tr>
        <tr><td style="padding:28px 32px 32px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc;border-radius:12px">
            <tr><td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#475569">
              <strong style="color:#1e293b">¿No fuiste tú?</strong> Ignora este mensaje: tu contraseña actual sigue siendo válida. Nunca te pediremos este código por teléfono ni por chat.
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:20px 32px;background:#2B017C;text-align:center">
          <p style="margin:0;font-size:13px;font-weight:bold;color:#ffffff">On Site Diagnostic</p>
          <p style="margin:4px 0 0;font-size:12px;color:#c9b8f5">Diagnóstico molecular qPCR y pruebas clínicas veterinarias</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#94a3b8">Mensaje automático del Portal Veterinario OSD · © ${year} On Site Diagnostic. No respondas a este correo.</p>
    </td></tr>
  </table>
</body>
</html>`;

  return { text, html, attachments: [] };
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function withPwdTag(observaciones, pass) {
  const raw = String(observaciones || '').trim();
  return raw.includes('[PWD:')
    ? raw.replace(/\[PWD:[^\]]+\]/i, `[PWD:${pass}]`)
    : (raw ? `[PWD:${pass}] ${raw}` : `[PWD:${pass}]`);
}

async function updateClinicPassword(clinic, pass) {
  const observaciones = withPwdTag(clinic.observaciones, pass);
  clinicService.applyAdminFields(clinic.id, { contrasena: pass, password: pass, observaciones });
  if (clinic.keaRecordId) {
    try {
      // También la columna `contrasena`, que algunos registros tienen con la clave anterior
      await keaService.updateVeterinariaInKea(clinic.keaRecordId, { OBSERVACIONES: observaciones, contrasena: pass });
      return { ok: true };
    } catch (err) {
      console.warn('[Password reset] No se pudo actualizar la contraseña en Kea VETERINARIA:', err.message);
      return { ok: false };
    }
  }
  return { ok: true, skipped: true };
}

async function updateVetPassword(clinic, vet, pass) {
  vet.password = pass;
  vet.contrasena = pass;
  clinic.updatedAt = new Date().toISOString();
  clinicService.persist();

  if (!vet.keaId) return { ok: true, skipped: true };
  try {
    // Partir de las observaciones actuales en Kea para no perder notas del médico
    let observaciones = vet.observaciones || '';
    try {
      const res = await keaService.fetchVeterinariosFromKea({ limit: 500 });
      const current = (res?.veterinarians || []).find((v) => String(v.keaId) === String(vet.keaId));
      if (current?.observaciones !== undefined) observaciones = current.observaciones;
    } catch (_) { /* se usa la copia local */ }
    await keaService.updateVeterinarioInKea(vet.keaId, { password: pass, observaciones });
    return { ok: true };
  } catch (err) {
    console.warn('[Password reset] No se pudo actualizar la contraseña en Kea VETERINARIO:', err.message);
    return { ok: false };
  }
}

export const passwordResetService = {
  getStatus() {
    return {
      emailConfigured: emailService.isConfigured(),
      codeTtlMinutes: Math.round(CODE_TTL_MS / 60000),
      minPasswordLength: MIN_PASSWORD_LENGTH,
    };
  },

  async requestCode(identifier, ip = 'unknown', { purpose = 'reset' } = {}) {
    if (!String(identifier || '').trim()) {
      throw httpError('Ingresa tu NIT, cédula, tarjeta profesional o correo electrónico.');
    }
    if (!emailService.isConfigured()) {
      throw httpError('La recuperación de contraseña por correo aún no está disponible. Comunícate con On Site Diagnostic para restablecer tu acceso.', 503);
    }
    registerIpRequest(ip);

    let account = findAccount(identifier);
    if (!account) {
      // Puede ser una cuenta recién creada en Kea que aún no se ha sincronizado
      await clinicService.syncFromKea().catch(() => {});
      account = findAccount(identifier);
    }
    if (!account) {
      throw httpError('No encontramos una cuenta con ese NIT, cédula, tarjeta profesional o correo.', 404);
    }

    const blocked = accountBlockedReason(account);
    if (blocked) throw httpError(blocked, 403);

    const email = account.kind === 'vet'
      ? (isEmail(account.vet.email) ? normEmail(account.vet.email) : '')
      : clinicEmail(account.clinic);
    if (!email) {
      throw httpError('Tu cuenta no tiene un correo electrónico registrado. Comunícate con On Site Diagnostic para restablecer tu contraseña.', 422);
    }

    const key = accountKeyOf(account);
    const previous = pendingCodes.get(key);
    if (previous && Date.now() - previous.sentAt < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - previous.sentAt)) / 1000);
      throw httpError(`Ya enviamos un código a ${maskEmail(email)}. Podrás pedir otro en ${wait} segundos.`, 429);
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const { text, html, attachments } = buildEmail({ name: accountName(account), code, purpose });
    const subjectAction = purpose === 'create' ? 'crear tu contraseña' : 'restablecer la contraseña';
    await emailService.send({ to: email, subject: `${code} es tu código para ${subjectAction} · OSD`, text, html, attachments });

    pendingCodes.set(key, {
      hash: hashCode(key, code),
      expiresAt: Date.now() + CODE_TTL_MS,
      attempts: 0,
      sentAt: Date.now(),
    });

    return {
      maskedEmail: maskEmail(email),
      expiresInMinutes: Math.round(CODE_TTL_MS / 60000),
    };
  },

  async confirmReset(identifier, code, newPassword) {
    const account = findAccount(identifier);
    const key = account ? accountKeyOf(account) : null;
    const entry = key ? pendingCodes.get(key) : null;
    if (!entry) {
      throw httpError('No hay una solicitud de recuperación activa para esta cuenta. Solicita un nuevo código.', 400);
    }
    if (Date.now() > entry.expiresAt) {
      pendingCodes.delete(key);
      throw httpError('El código venció. Solicita uno nuevo.', 400);
    }
    if (entry.attempts >= MAX_ATTEMPTS) {
      pendingCodes.delete(key);
      throw httpError('Superaste el número de intentos. Solicita un nuevo código.', 429);
    }

    const cleanCode = String(code || '').replace(/\D/g, '');
    if (cleanCode.length !== 6 || !safeEqualHex(entry.hash, hashCode(key, cleanCode))) {
      entry.attempts += 1;
      const left = MAX_ATTEMPTS - entry.attempts;
      if (left <= 0) pendingCodes.delete(key);
      throw httpError(
        left > 0
          ? `El código no es correcto. Te quedan ${left} intento(s).`
          : 'Superaste el número de intentos. Solicita un nuevo código.',
        400
      );
    }

    const pass = String(newPassword || '').trim();
    if (pass.length < MIN_PASSWORD_LENGTH) {
      throw httpError(`La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    }
    if (/[\[\]]/.test(pass)) {
      throw httpError('La contraseña no puede contener corchetes [ ].');
    }

    const blocked = accountBlockedReason(account);
    if (blocked) throw httpError(blocked, 403);

    pendingCodes.delete(key);
    const keaSync = account.kind === 'vet'
      ? await updateVetPassword(account.clinic, account.vet, pass)
      : await updateClinicPassword(account.clinic, pass);

    return { updated: true, keaSync: keaSync.ok };
  },
};

export default passwordResetService;
