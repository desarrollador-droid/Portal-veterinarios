import nodemailer from 'nodemailer';

/**
 * Envío de correos transaccionales por SMTP (cuenta de correo de On Site Diagnostic).
 *
 * Variables de entorno:
 *   SMTP_HOST, SMTP_PORT (587 por defecto), SMTP_SECURE (true para el puerto 465),
 *   SMTP_USER, SMTP_PASS, SMTP_FROM (remitente visible; por defecto SMTP_USER)
 */

let transporter = null;
let transporterKey = '';

function getConfig() {
  const port = Number(process.env.SMTP_PORT) || 587;
  const secureEnv = String(process.env.SMTP_SECURE || '').trim().toLowerCase();
  return {
    host: String(process.env.SMTP_HOST || '').trim(),
    port,
    secure: secureEnv ? secureEnv === 'true' : port === 465,
    user: String(process.env.SMTP_USER || '').trim(),
    pass: String(process.env.SMTP_PASS || ''),
    from: String(process.env.SMTP_FROM || process.env.SMTP_USER || '').trim(),
  };
}

function getTransporter() {
  const cfg = getConfig();
  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}`;
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
    });
    transporterKey = key;
  }
  return transporter;
}

export const emailService = {
  isConfigured() {
    const cfg = getConfig();
    return Boolean(cfg.host && cfg.user && cfg.pass && cfg.from);
  },

  missingVariables() {
    const cfg = getConfig();
    return [
      !cfg.host && 'SMTP_HOST',
      !cfg.user && 'SMTP_USER',
      !cfg.pass && 'SMTP_PASS',
    ].filter(Boolean);
  },

  async send({ to, subject, text, html, attachments }) {
    if (!this.isConfigured()) {
      const err = new Error(`El envío de correos no está configurado. Define ${this.missingVariables().join(', ')} en backend/.env.`);
      err.status = 503;
      throw err;
    }
    const cfg = getConfig();
    try {
      return await getTransporter().sendMail({ from: cfg.from, to, subject, text, html, attachments });
    } catch (error) {
      console.warn('[Email] Error al enviar correo:', error.message);
      const err = new Error('No fue posible enviar el correo en este momento. Intenta de nuevo en unos minutos.');
      err.status = 502;
      throw err;
    }
  },

  /** Verifica la conexión y las credenciales con el servidor SMTP. */
  async verify() {
    if (!this.isConfigured()) return { ok: false, missing: this.missingVariables() };
    try {
      await getTransporter().verify();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  },
};
