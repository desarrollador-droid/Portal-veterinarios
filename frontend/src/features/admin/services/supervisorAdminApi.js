import axios from 'axios';

/**
 * Logística dentro del panel de admin sin usuario fijo en el .env: el administrador entra con un
 * usuario supervisor y su PIN de la app de mensajeros. La sesión queda solo en esta pestaña
 * (sessionStorage) y lo que se haga queda a nombre de ese supervisor.
 */
const isLocalhost = typeof window !== 'undefined'
  && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/logistica`
  : (isLocalhost ? 'http://localhost:5000/api/logistica' : null);

const CLAVE = 'vetlab_admin_supervisor';

export function leerSesionSupervisor() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CLAVE) || 'null');
    return s?.token && s.expiresAt > Date.now() ? s : null;
  } catch (_) {
    return null;
  }
}

export function cerrarSesionSupervisor() {
  try { sessionStorage.removeItem(CLAVE); } catch (_) { /* sin acceso */ }
}

let alVencer = null;
/** Se llama cuando el servidor rechaza la sesión del supervisor (vencida o usuario desactivado) */
export const alVencerSesionSupervisor = (fn) => { alVencer = fn; };

const client = axios.create({ baseURL: API_BASE_URL || undefined, timeout: 30000 });

client.interceptors.request.use((config) => {
  const s = leerSesionSupervisor();
  if (s && !config.url.includes('/login')) config.headers.Authorization = `Bearer ${s.token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  async (err) => {
    let message = err.response?.data?.message;
    if (err.response?.data instanceof Blob) {
      try { message = JSON.parse(await err.response.data.text()).message; } catch (_) { message = ''; }
    }
    message = message || (err.code === 'ERR_NETWORK' ? 'No hay conexión con el servidor de VetLab.' : err.message);
    // Nunca dispara el cierre de la sesión de administrador: solo la del supervisor
    if (err.response?.status === 401 && !String(err.config?.url || '').includes('/login')) {
      cerrarSesionSupervisor();
      alVencer?.(message);
    }
    return Promise.reject(new Error(message));
  },
);

const unwrap = (res) => res.data?.data;
const ensureBackend = () => {
  if (!API_BASE_URL) throw new Error('Logística requiere el servidor de VetLab (configura VITE_API_URL).');
};

export const supervisorAdminApi = {
  async entrar(usuario, pin) {
    ensureBackend();
    const data = unwrap(await client.post('/login', { usuario, pin }));
    if (!data?.roles?.includes('supervisor')) {
      throw new Error(`${data?.usuario || usuario} no tiene el rol supervisor en la app de mensajeros.`);
    }
    const sesion = { token: data.token, expiresAt: data.expiresAt, usuario: data.usuario, nombre: data.nombre };
    sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    return sesion;
  },
  async logistica(accion, data = {}) {
    ensureBackend();
    return unwrap(await client.post(`/sup/${accion}`, data, { timeout: 120000 }));
  },
  async logisticaFoto(id) {
    ensureBackend();
    return (await client.get(`/sup/foto/${encodeURIComponent(id)}`, { responseType: 'blob' })).data;
  },
};
