import { smsService } from './smsService.js';
import { emailService } from './emailService.js';
import { maskEmail } from './passwordResetService.js';

/**
 * Entrega del código de verificación en dos pasos del administrador.
 * Canales: SMS a ADMIN_2FA_PHONE (Twilio) y correo a ADMIN_2FA_EMAIL (por defecto ADMIN_EMAIL).
 * La verificación en dos pasos se activa si hay al menos un canal disponible.
 */

const BRAND = '#6F2BCC';
const LOGO_URL = process.env.EMAIL_LOGO_URL
  || 'https://res.cloudinary.com/oiaig120/image/upload/f_png,w_264/vetlab/osd-logo.png';

const getPhone = () => String(process.env.ADMIN_2FA_PHONE || '').replace(/[^\d+]/g, '');
const getEmail = () => String(process.env.ADMIN_2FA_EMAIL || process.env.ADMIN_EMAIL || '').trim().toLowerCase();

const maskPhone = (phone) => (phone.length > 4 ? `•••${phone.slice(-4)}` : '••••');

/** Canales que pueden entregar el código ahora mismo */
const availableChannels = () => {
  const channels = [];
  const phone = getPhone();
  if (phone && smsService.canDeliver()) channels.push({ type: 'sms', to: phone, hint: maskPhone(phone) });
  const email = getEmail();
  if (email && emailService.isConfigured()) channels.push({ type: 'email', to: email, hint: maskEmail(email) });
  return channels;
};

// Textos según el motivo del código: inicio de sesión (2FA) o restablecer la contraseña
const COPY = {
  login: {
    title: 'Verificación en dos pasos',
    intro: 'Se inició sesión en el panel de administración del Portal Veterinario OSD.',
    action: 'Usa este código para terminar de ingresar:',
    warning: '<strong>¿No fuiste tú?</strong> Alguien conoce la contraseña de administrador: cámbiala de inmediato. Nunca compartas este código.',
    warningText: 'Si no fuiste tú, cambia la contraseña de administrador de inmediato.',
    subject: (code) => `${code} es tu código de acceso · Administración OSD`,
    sms: (code, minutes) => `VetLab OSD: tu código de acceso de administrador es ${code}. Vence en ${minutes} minutos. No lo compartas.`,
  },
  reset: {
    title: 'Restablece la contraseña',
    intro: 'Se pidió restablecer la contraseña del panel de administración del Portal Veterinario OSD.',
    action: 'Usa este código para crear una contraseña nueva:',
    warning: '<strong>¿No fuiste tú?</strong> Ignora este mensaje: la contraseña actual sigue siendo válida. Nunca compartas este código.',
    warningText: 'Si no fuiste tú, ignora este mensaje: la contraseña actual sigue siendo válida.',
    subject: (code) => `${code} es tu código para restablecer la contraseña · Administración OSD`,
    sms: (code, minutes) => `VetLab OSD: tu código para restablecer la contraseña de administrador es ${code}. Vence en ${minutes} minutos. No lo compartas.`,
  },
};

function buildEmail(code, minutes, purpose = 'login') {
  const copy = COPY[purpose] || COPY.login;
  const text = [
    'Hola:',
    '',
    copy.intro,
    '',
    `Tu código de verificación es: ${code}`,
    '',
    `Vence en ${minutes} minutos. ${copy.warningText}`,
    '',
    'On Site Diagnostic',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${copy.title}</title></head>
<body style="margin:0;padding:0;background:#f4f1fb;font-family:Arial,Helvetica,sans-serif;color:#1e293b">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">Tu código del panel de administración es ${code}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1fb">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
        <tr><td style="height:6px;background:${BRAND};background-image:linear-gradient(90deg,#2B017C,${BRAND},#01FADA);font-size:0;line-height:0">&nbsp;</td></tr>
        <tr><td align="center" style="padding:32px 32px 8px"><img src="${LOGO_URL}" width="132" alt="OSD · On Site Diagnostic" style="display:block;width:132px;height:auto;border:0"></td></tr>
        <tr><td align="center" style="padding:0 32px 24px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#8b7bb0">Panel de administración</td></tr>
        <tr><td style="padding:0 32px">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#2B017C">${copy.title}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6">${copy.intro} ${copy.action}</p>
        </td></tr>
        <tr><td align="center" style="padding:0 32px">
          <div style="display:inline-block;padding:18px 28px;background:#f5f0ff;border:1px solid #e4d8fb;border-radius:14px;font-size:34px;font-weight:bold;letter-spacing:10px;color:${BRAND};font-family:'Courier New',Courier,monospace">${code}</div>
          <p style="margin:12px 0 0;font-size:13px;color:#64748b">Vence en ${minutes} minutos</p>
        </td></tr>
        <tr><td style="padding:28px 32px 32px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fff7ed;border-radius:12px">
            <tr><td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#7c2d12">
              ${copy.warning}
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:20px 32px;background:#2B017C;text-align:center">
          <p style="margin:0;font-size:13px;font-weight:bold;color:#ffffff">On Site Diagnostic</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { text, html };
}

export const adminOtpService = {
  /** true si hay al menos un canal configurado (o modo desarrollo para SMS) */
  isEnabled() {
    return availableChannels().length > 0;
  },

  /**
   * Envía el código por todos los canales disponibles.
   * Devuelve los canales a los que llegó (con el destino enmascarado); falla solo si ninguno funcionó.
   */
  async deliver(code, { minutes = 5, purpose = 'login' } = {}) {
    const channels = availableChannels();
    if (channels.length === 0) {
      throw new Error('La verificación en dos pasos no tiene ningún canal configurado (SMS o correo).');
    }
    const copy = COPY[purpose] || COPY.login;

    const results = await Promise.allSettled(channels.map((ch) => {
      if (ch.type === 'sms') {
        return smsService.send(ch.to, copy.sms(code, minutes));
      }
      const { text, html } = buildEmail(code, minutes, purpose);
      return emailService.send({ to: ch.to, subject: copy.subject(code), text, html });
    }));

    const delivered = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') delivered.push({ type: channels[i].type, hint: channels[i].hint });
      else console.warn(`[2FA] No se pudo enviar el código por ${channels[i].type}:`, r.reason?.message);
    });
    if (delivered.length === 0) {
      throw new Error('No se pudo enviar el código de verificación. Intenta de nuevo en unos minutos.');
    }
    return delivered;
  },
};
