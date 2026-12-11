import axios from 'axios';

const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
// Celular en la misma red abriendo el portal de desarrollo por la IP del computador (192.168.x.x, 10.x…)
const isPrivateLan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+$/.test(hostname);

const API_ROOT = import.meta.env?.VITE_API_URL
  ? String(import.meta.env.VITE_API_URL).replace(/\/$/, '')
  : (isLocalhost || isPrivateLan ? `http://${hostname}:5000` : '');

// eslint-disable-next-line no-undef
const DEV_LAN_ORIGIN = typeof __DEV_LAN_ORIGIN__ !== 'undefined' ? __DEV_LAN_ORIGIN__ : '';

/**
 * Dirección pública del portal para armar el enlace del QR:
 *  1. VITE_PUBLIC_APP_URL si está configurada (producción, p. ej. el dominio de Vercel);
 *  2. en desarrollo con el portal abierto en localhost, la IP del computador en la red local,
 *     porque "localhost" en el celular es el propio celular;
 *  3. la dirección con la que está abierto el portal.
 */
function publicAppOrigin() {
  const configured = String(import.meta.env?.VITE_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  if ((isLocalhost || !origin || origin === 'null') && DEV_LAN_ORIGIN) return DEV_LAN_ORIGIN;
  return origin;
}

const UNAVAILABLE = 'No hay conexión con el servidor. Intenta de nuevo en unos minutos.';

/** Ruta pública del formulario de pre-registro: /registro/<código> */
export const INTAKE_PATH_PREFIX = '/registro/';

export function getIntakeCodeFromLocation() {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname;
  if (!path.startsWith(INTAKE_PATH_PREFIX)) return null;
  const code = decodeURIComponent(path.slice(INTAKE_PATH_PREFIX.length).split('/')[0] || '');
  return /^[A-Za-z0-9_-]{8,40}$/.test(code) ? code : '';
}

export function buildIntakeUrl(code) {
  return `${publicAppOrigin()}${INTAKE_PATH_PREFIX}${encodeURIComponent(code)}`;
}

const fail = (err) => {
  const e = new Error(err?.response?.data?.message || UNAVAILABLE);
  e.fieldErrors = err?.response?.data?.errors || null;
  e.status = err?.response?.status;
  return e;
};

export const intakeApi = {
  /** Público: nombre y ciudad de la veterinaria dueña del código */
  async getClinic(code) {
    if (!API_ROOT) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.get(`${API_ROOT}/api/public/intake/${encodeURIComponent(code)}`, { timeout: 10000 });
      return res.data.data;
    } catch (err) {
      throw fail(err);
    }
  },

  /** Público: envía el pre-registro del tutor y su mascota */
  async submit(code, payload) {
    if (!API_ROOT) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.post(`${API_ROOT}/api/public/intake/${encodeURIComponent(code)}`, payload, { timeout: 30000 });
      return res.data.data;
    } catch (err) {
      throw fail(err);
    }
  },

  /** Portal: código del QR de la veterinaria (se crea la primera vez) */
  async getCode(clinicId) {
    if (!API_ROOT) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.get(`${API_ROOT}/api/clinics/${encodeURIComponent(clinicId)}/intake-code`, { timeout: 10000 });
      return res.data.data;
    } catch (err) {
      throw fail(err);
    }
  },

  /** Portal: invalida el código actual y crea uno nuevo */
  async regenerateCode(clinicId) {
    if (!API_ROOT) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.post(`${API_ROOT}/api/clinics/${encodeURIComponent(clinicId)}/intake-code/regenerate`, {}, { timeout: 10000 });
      return res.data.data;
    } catch (err) {
      throw fail(err);
    }
  },
};
