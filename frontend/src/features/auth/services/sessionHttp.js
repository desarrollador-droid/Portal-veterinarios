import axios from 'axios';

/**
 * Sesión del portal en cada petición al backend.
 *
 * - Agrega "Authorization: Bearer <token>" a las peticiones del portal veterinario
 *   (no a las del administrador, que usa su propio cliente y token).
 * - Si el servidor responde que la sesión venció o fue revocada, la cierra y avisa a la app.
 */
const AUTH_STORAGE_KEY = 'osd_auth_session';
export const SESSION_EXPIRED_EVENT = 'vetlab:session-expired';
const SESSION_CODES = new Set(['SESSION_REQUIRED', 'SESSION_EXPIRED', 'SESSION_REVOKED', 'SESSION_INVALID']);

const readToken = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
    const session = raw ? JSON.parse(raw) : null;
    return session && session.role !== 'admin' ? session.token || '' : '';
  } catch (_) {
    return '';
  }
};

/** Token de la sesión del portal (para peticiones fuera de axios, p. ej. al cerrar la pestaña) */
export const readSessionToken = () => readToken();

const isBackendUrl =(url = '') => /\/api\//.test(url) && !/\/api\/admin(\/|$)/.test(url);

let installed = false;
export function installSessionHttp() {
  if (installed) return;
  installed = true;

  axios.interceptors.request.use((config) => {
    const token = readToken();
    if (token && isBackendUrl(config.url) && !config.headers?.Authorization) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  axios.interceptors.response.use(undefined, (error) => {
    const status = error?.response?.status;
    const code = error?.response?.data?.code;
    const sentToken = String(error?.config?.headers?.Authorization || '').startsWith('Bearer ');
    if (status === 401 && SESSION_CODES.has(code) && sentToken) {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, {
        detail: { message: error.response.data?.message || 'Tu sesión venció. Inicia sesión de nuevo.' },
      }));
    }
    return Promise.reject(error);
  });
}
