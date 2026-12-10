/**
 * Envío de SMS para la verificación en dos pasos.
 * Proveedor: Twilio (API REST, sin dependencias). Variables:
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN y TWILIO_FROM (número remitente)
 *   o TWILIO_MESSAGING_SERVICE_SID en lugar de TWILIO_FROM.
 * Sin proveedor configurado, fuera de producción el código se escribe en la consola del servidor.
 */

const isProduction = () => process.env.NODE_ENV === 'production';

export const smsService = {
  isConfigured() {
    return Boolean(
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID)
    );
  },

  /** true si se puede entregar el código (por SMS o, en desarrollo, por consola) */
  canDeliver() {
    return this.isConfigured() || !isProduction();
  },

  async send(to, body) {
    if (!this.isConfigured()) {
      if (isProduction()) {
        throw new Error('El envío de SMS no está configurado en el servidor.');
      }
      console.warn(`[SMS · modo desarrollo] Para ${to}: ${body}`);
      return { simulated: true };
    }

    const sid = process.env.TWILIO_ACCOUNT_SID;
    const params = new URLSearchParams({ To: to, Body: body });
    if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
      params.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
    } else {
      params.set('From', process.env.TWILIO_FROM);
    }

    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[SMS] Twilio rechazó el envío:', data.message || res.status);
      throw new Error('No se pudo enviar el código por SMS. Intenta de nuevo en unos minutos.');
    }
    return { sid: data.sid };
  },
};
