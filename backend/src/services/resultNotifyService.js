import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminService } from './adminService.js';
import { emailService } from './emailService.js';

/**
 * Aviso por correo cuando el laboratorio emite el resultado de una muestra.
 *
 * Un solo aviso por muestra, al pasar la solicitud a "Resultado emitido" en Kea (no en cada cambio
 * de estado). El servidor revisa Kea cada RESULT_NOTIFY_INTERVAL_MIN minutos y recuerda qué muestras
 * ya avisó en data/result_notifications.json para no repetir correos.
 *
 * La primera vez solo registra los resultados que ya existían, sin enviar correos de resultados viejos.
 *
 * Variables de entorno:
 *   RESULT_NOTIFY_ENABLED=false     desactiva los avisos
 *   RESULT_NOTIFY_INTERVAL_MIN=5    minutos entre revisiones (mínimo 1)
 *   PORTAL_URL                      dirección del portal para el botón del correo
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.resolve(__dirname, '../data/result_notifications.json');
const MAX_ATTEMPTS = 5;
const BRAND = '#6F2BCC';
const LOGO_URL = process.env.EMAIL_LOGO_URL
  || 'https://res.cloudinary.com/oiaig120/image/upload/f_png,w_264/vetlab/osd-logo.png';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let state = null;
let timer = null;
let running = false;

const portalUrl = () => String(process.env.PORTAL_URL || 'https://portal-veterinarios.vercel.app').replace(/\/$/, '');
const intervalMs = () => Math.max(1, Number(process.env.RESULT_NOTIFY_INTERVAL_MIN) || 5) * 60 * 1000;
const isEnabled = () => String(process.env.RESULT_NOTIFY_ENABLED || '').trim().toLowerCase() !== 'false';

const keyOf = (inf) => String(inf.solicitud || inf.muestra || '').trim();

function loadState() {
  if (state) return state;
  try {
    state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
  } catch (_) {
    state = { initializedAt: null, notified: {} };
  }
  state.notified = state.notified || {};
  return state;
}

function saveState() {
  try {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (err) {
    console.warn('[Avisos de resultados] No se pudo guardar el registro de avisos:', err.message);
  }
}

/** Destinatarios: correo de reporte de la solicitud, correo de resultados de la sede o la clínica, y el veterinario */
export function recipientsOf(inf) {
  const list = [inf.correoReporte, inf.correoSede || inf.correoClinica, inf.veterinarioCorreo]
    .flatMap((v) => String(v || '').split(/[;,]/))
    .map((v) => v.trim().toLowerCase())
    .filter((v) => EMAIL_RE.test(v));
  return [...new Set(list)];
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** El correo no lleva valores del resultado: el informe solo se ve en el portal, con sesión iniciada */
export function buildResultEmail(inf) {
  const paciente = inf.pacienteNombre || inf.pacienteCodigo || 'tu paciente';
  const especie = inf.pacienteEspecie ? ` (${inf.pacienteEspecie})` : '';
  const link = `${portalUrl()}/?modulo=resultados`;
  const detalles = [
    ['Paciente', `${paciente}${especie}`],
    ['Muestra', inf.muestra],
    ['Solicitud', inf.solicitud],
    ['Examen', inf.examen],
  ].filter(([, v]) => v);

  const subject = `Resultado disponible · ${paciente}${inf.muestra ? ` · ${inf.muestra}` : ''}`;
  const text = [
    'Hola:',
    '',
    `El laboratorio emitió el resultado de ${paciente}${especie}. Ya puedes revisarlo en el Portal Veterinario.`,
    '',
    ...detalles.map(([k, v]) => `${k}: ${v}`),
    '',
    `Ver resultado: ${link}`,
    '',
    'On Site Diagnostic',
  ].join('\n');

  const year = new Date().getFullYear();
  const rows = detalles.map(([k, v]) => `
              <tr>
                <td style="padding:6px 0;font-size:13px;color:#64748b;width:110px">${escapeHtml(k)}</td>
                <td style="padding:6px 0;font-size:14px;font-weight:bold;color:#1e293b">${escapeHtml(v)}</td>
              </tr>`).join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Resultado disponible</title></head>
<body style="margin:0;padding:0;background:#f4f1fb;font-family:Arial,Helvetica,sans-serif;color:#1e293b">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">El resultado de ${escapeHtml(paciente)} ya está disponible en el Portal Veterinario.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1fb">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(43,1,124,0.08)">
        <tr><td style="height:6px;background:${BRAND};background-image:linear-gradient(90deg,#2B017C,${BRAND},#01FADA);font-size:0;line-height:0">&nbsp;</td></tr>
        <tr><td align="center" style="padding:32px 32px 8px"><img src="${LOGO_URL}" width="132" alt="OSD · On Site Diagnostic" style="display:block;width:132px;height:auto;border:0"></td></tr>
        <tr><td align="center" style="padding:0 32px 24px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#8b7bb0">Portal Veterinario</td></tr>
        <tr><td style="padding:0 32px">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#2B017C">Resultado disponible</h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6">El laboratorio emitió el resultado de <strong>${escapeHtml(paciente)}</strong>${escapeHtml(especie)}. Ya puedes revisarlo en el portal.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc;border-radius:12px">
            <tr><td style="padding:12px 16px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td align="center" style="padding:28px 32px 32px">
          <a href="${escapeHtml(link)}" style="display:inline-block;padding:14px 28px;background:${BRAND};color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:12px">Ver resultado</a>
          <p style="margin:14px 0 0;font-size:12px;color:#64748b">Por seguridad, el informe solo se muestra después de iniciar sesión.</p>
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

  return { subject, text, html };
}

export const resultNotifyService = {
  /** Una revisión: busca resultados emitidos que aún no se han avisado y envía los correos */
  async check() {
    if (running) return { skipped: 'en curso' };
    running = true;
    try {
      const st = loadState();
      const informes = await adminService.buildInformes(true);
      const emitidos = informes.filter((i) => i.emitido && keyOf(i));

      // Primera ejecución: los resultados que ya existían se registran sin enviar correos
      if (!st.initializedAt) {
        const now = new Date().toISOString();
        for (const inf of emitidos) st.notified[keyOf(inf)] = { at: now, baseline: true };
        st.initializedAt = now;
        saveState();
        const total = Object.keys(st.notified).length;
        console.log(`[Avisos de resultados] Registro inicial: ${total} solicitudes con resultado ya emitido (sin enviar correos).`);
        return { baseline: total, sent: 0 };
      }

      // Un aviso por solicitud, aunque tenga varias muestras
      const porSolicitud = new Map();
      for (const inf of emitidos) if (!porSolicitud.has(keyOf(inf))) porSolicitud.set(keyOf(inf), inf);

      let sent = 0;
      for (const [key, inf] of porSolicitud) {
        const prev = st.notified[key];
        if (prev && (prev.at || prev.failed || prev.noRecipients)) continue;

        const to = recipientsOf(inf);
        if (to.length === 0) {
          st.notified[key] = { noRecipients: true, checkedAt: new Date().toISOString() };
          console.warn(`[Avisos de resultados] ${key}: sin correo de destino (ni CORREO_REPORTE ni correo de resultados de la veterinaria).`);
          continue;
        }

        const attempts = (prev?.attempts || 0) + 1;
        try {
          await emailService.send({ to: to.join(', '), ...buildResultEmail(inf) });
          st.notified[key] = { at: new Date().toISOString(), to, attempts };
          sent += 1;
          console.log(`[Avisos de resultados] ${key}: aviso enviado a ${to.length} destinatario(s).`);
        } catch (err) {
          st.notified[key] = attempts >= MAX_ATTEMPTS
            ? { failed: true, attempts, lastError: err.message }
            : { attempts, lastError: err.message };
          console.warn(`[Avisos de resultados] ${key}: no se pudo enviar (intento ${attempts}/${MAX_ATTEMPTS}): ${err.message}`);
        }
      }
      saveState();
      return { sent };
    } finally {
      running = false;
    }
  },

  start() {
    if (timer) return;
    if (!isEnabled()) {
      console.log('[Avisos de resultados] Desactivados (RESULT_NOTIFY_ENABLED=false).');
      return;
    }
    if (!emailService.isConfigured()) {
      console.warn(`[Avisos de resultados] Desactivados: falta configurar el correo (${emailService.missingVariables().join(', ')}).`);
      return;
    }
    const run = () => this.check().catch((err) => console.warn('[Avisos de resultados] Error al revisar Kea:', err.message));
    setTimeout(run, 30 * 1000); // tras la sincronización inicial de clínicas y pacientes
    timer = setInterval(run, intervalMs());
    console.log(`[Avisos de resultados] Activos: revisión cada ${intervalMs() / 60000} min.`);
  },
};

export default resultNotifyService;
