import axios from 'axios';
import { SESSION_EXPIRED_EVENT } from '../../auth/services/sessionHttp.js';

/**
 * Portal de logística (supervisores y mensajeros). El backend habla con la app de mensajeros:
 * el navegador solo tiene el token del portal, nunca las claves de la app.
 */
const isLocalhost = typeof window !== 'undefined'
  && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/logistica`
  : (isLocalhost ? 'http://localhost:5000/api/logistica' : null);

const AUTH_STORAGE_KEY = 'osd_auth_session';

const getToken = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
    const session = raw ? JSON.parse(raw) : null;
    return session?.role === 'logistica' ? session.token : null;
  } catch (_) {
    return null;
  }
};

const client = axios.create({ baseURL: API_BASE_URL || undefined, timeout: 30000 });

client.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const leerMensaje = async (err) => {
  const data = err.response?.data;
  // Las fotos se piden como blob: el error también llega como blob
  if (data instanceof Blob) {
    try { return JSON.parse(await data.text()).message; } catch (_) { return ''; }
  }
  return data?.message;
};

client.interceptors.response.use(
  (res) => res,
  async (err) => {
    const message = (await leerMensaje(err)) || (err.code === 'ERR_NETWORK'
      ? 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.'
      : err.code === 'ECONNABORTED' ? 'El servidor tardó demasiado en responder.' : err.message);
    if (err.response?.status === 401 && !String(err.config?.url || '').includes('/login')) {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message } }));
    }
    const e = new Error(message);
    e.status = err.response?.status;
    e.code = err.response?.data?.code || (err.response ? '' : 'RED');
    // Sin respuesta (sin señal, servidor caído) siempre se puede reintentar
    e.retry = err.response ? Boolean(err.response.data?.retry) : true;
    return Promise.reject(e);
  },
);

const unwrap = (res) => res.data?.data;

const ensureBackend = () => {
  if (!API_BASE_URL) throw new Error('El portal de logística requiere el servidor de VetLab (configura VITE_API_URL).');
};

export const logisticaApi = {
  async login(usuario, pin) {
    ensureBackend();
    return unwrap(await client.post('/login', { usuario, pin }));
  },

  async me() {
    ensureBackend();
    return unwrap(await client.get('/me'));
  },

  /* Supervisor: mismas acciones del tablero de Logística. Optimizar y aplicar rutas puede tardar. */
  async logistica(accion, data = {}) {
    ensureBackend();
    return unwrap(await client.post(`/sup/${accion}`, data, { timeout: 120000 }));
  },

  async logisticaFoto(id) {
    ensureBackend();
    return (await client.get(`/sup/foto/${encodeURIComponent(id)}`, { responseType: 'blob' })).data;
  },

  /* Supervisor: validar coherencia de la solicitud (lee varias tablas de Kea: puede tardar) */
  async coherencia(force = false) {
    ensureBackend();
    return unwrap(await client.get('/coherencia', { params: force ? { force: 1 } : {}, timeout: 120000 }));
  },

  /* Mensajero */
  async lista() {
    ensureBackend();
    return unwrap(await client.post('/men/lista', {}, { timeout: 60000 }));
  },

  /* Avisos al celular */
  async clavePush() {
    ensureBackend();
    return (unwrap(await client.get('/men/push/clave', { timeout: 20000 })) || {}).publicKey;
  },
  async suscribirPush(subscription) {
    ensureBackend();
    return unwrap(await client.post('/men/push/suscribir', { subscription }, { timeout: 20000 }));
  },
  async cancelarPush(endpoint) {
    ensureBackend();
    return unwrap(await client.post('/men/push/cancelar', { endpoint }, { timeout: 10000 }));
  },

  /** { envioId, tarea, instancia, datos, horaDispositivo, foto: { base64, mime, nombre } | null } */
  async enviar(envio) {
    ensureBackend();
    return unwrap(await client.post('/men/enviar', envio, { timeout: 110000 }));
  },
};

export default logisticaApi;
