import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/admin`
  : (isLocalhost ? 'http://localhost:5000/api/admin' : null);

const AUTH_STORAGE_KEY = 'osd_auth_session';

let onUnauthorized = null;

const getToken = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
    const session = raw ? JSON.parse(raw) : null;
    return session?.role === 'admin' ? session.adminToken : null;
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

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && onUnauthorized && !String(err.config?.url || '').includes('/login')) {
      onUnauthorized();
    }
    const message = err.response?.data?.message || (err.code === 'ERR_NETWORK'
      ? 'No hay conexión con el servidor de VetLab. Verifica que el backend esté en ejecución.'
      : err.message);
    const e = new Error(message);
    e.code = err.response?.data?.code || '';
    return Promise.reject(e);
  }
);

const unwrap = (res) => res.data?.data;

const ensureBackend = () => {
  if (!API_BASE_URL) {
    throw new Error('El panel de administración requiere el backend de VetLab (configura VITE_API_URL).');
  }
};

export const adminApi = {
  isAvailable: () => Boolean(API_BASE_URL),

  setUnauthorizedHandler(fn) {
    onUnauthorized = fn;
  },

  async login(email, password) {
    ensureBackend();
    return unwrap(await client.post('/login', { email, password }));
  },

  async getPasswordResetStatus() {
    ensureBackend();
    return unwrap(await client.get('/password-reset/status'));
  },

  async requestPasswordReset(email) {
    ensureBackend();
    return unwrap(await client.post('/password-reset/request', { email }));
  },

  async confirmPasswordReset(email, code, newPassword) {
    ensureBackend();
    return unwrap(await client.post('/password-reset/confirm', { email, code, newPassword }));
  },

  async verifyLoginCode(challengeId, code) {
    ensureBackend();
    return unwrap(await client.post('/login/verify', { challengeId, code }));
  },

  async resendLoginCode(challengeId) {
    ensureBackend();
    return unwrap(await client.post('/login/resend', { challengeId }));
  },

  async getCatalog() { ensureBackend(); return unwrap(await client.get('/catalog')); },
  async getMe() { ensureBackend(); return unwrap(await client.get('/me')); },
  async changeOwnPassword(actual, nueva) { ensureBackend(); return unwrap(await client.put('/me/password', { actual, nueva })); },

  // Usuarios internos de OSD (solo administrador principal)
  async getInternalUsersCatalog() { ensureBackend(); return unwrap(await client.get('/internal-users/catalog')); },
  async getInternalUsers() { ensureBackend(); return unwrap(await client.get('/internal-users')); },
  async createInternalUser(data) { ensureBackend(); return unwrap(await client.post('/internal-users', data)); },
  async updateInternalUser(id, data) { ensureBackend(); return unwrap(await client.put(`/internal-users/${encodeURIComponent(id)}`, data)); },
  async setInternalUserStatus(id, estado, motivo) { ensureBackend(); return unwrap(await client.patch(`/internal-users/${encodeURIComponent(id)}/status`, { estado, motivo })); },
  async setInternalUserPassword(id, password) { ensureBackend(); return unwrap(await client.put(`/internal-users/${encodeURIComponent(id)}/password`, { password })); },
  async getOverview() { ensureBackend(); return unwrap(await client.get('/overview')); },
  async getResultados(params = {}) { ensureBackend(); return unwrap(await client.get('/resultados', { params })); },
  async getAnalytics(dias) { ensureBackend(); return unwrap(await client.get('/analytics', { params: dias ? { dias } : {} })); },

  async getClinics(params = {}) { ensureBackend(); return unwrap(await client.get('/clinics', { params })); },
  async getClinicsSyncStatus() { ensureBackend(); return unwrap(await client.get('/clinics/sync')); },
  // Recorre toda la tabla de Kea: puede tardar más que el límite normal de 30 s
  async syncClinics() { ensureBackend(); return unwrap(await client.post('/clinics/sync', {}, { timeout: 180000 })); },
  async getClinicDetail(id) { ensureBackend(); return unwrap(await client.get(`/clinics/${encodeURIComponent(id)}`)); },
  async updateClinic(id, data) { ensureBackend(); return unwrap(await client.put(`/clinics/${encodeURIComponent(id)}`, data)); },
  async setClinicStatus(id, estado, motivo) {
    ensureBackend();
    return unwrap(await client.patch(`/clinics/${encodeURIComponent(id)}/status`, { estado, motivo }));
  },
  async setClinicAccess(id, data) { ensureBackend(); return unwrap(await client.put(`/clinics/${encodeURIComponent(id)}/access`, data)); },

  async getVeterinarians(params = {}) { ensureBackend(); return unwrap(await client.get('/veterinarians', { params })); },
  async updateVeterinarian(data) { ensureBackend(); return unwrap(await client.patch('/veterinarians', data)); },

  async getPatients(params = {}) { ensureBackend(); return unwrap(await client.get('/patients', { params })); },

  async getSolicitudes(params = {}) { ensureBackend(); return unwrap(await client.get('/solicitudes', { params })); },
  async updateSolicitudEstado(keaId, estado) {
    ensureBackend();
    return unwrap(await client.patch(`/solicitudes/${encodeURIComponent(keaId)}/estado`, { estado }));
  },

  async getQpcrProfiles(params = {}) { ensureBackend(); return unwrap(await client.get('/qpcr-profiles', { params })); },

  // App de mensajeros. Optimizar y aplicar rutas puede tardar más de 30 s.
  async mensajerosUsuarios(accion, data = {}) {
    ensureBackend();
    return unwrap(await client.post(`/mensajeros/usuarios/${accion}`, data));
  },
  async logistica(accion, data = {}) {
    ensureBackend();
    return unwrap(await client.post(`/mensajeros/logistica/${accion}`, data, { timeout: 120000 }));
  },
  async logisticaFoto(id) {
    ensureBackend();
    return (await client.get(`/mensajeros/foto/${encodeURIComponent(id)}`, { responseType: 'blob' })).data;
  },
  // Validar coherencia de la solicitud (lee varias tablas de Kea: puede tardar)
  async coherencia(force = false) {
    ensureBackend();
    return unwrap(await client.get('/mensajeros/coherencia', { params: force ? { force: 1 } : {}, timeout: 120000 }));
  },
};

export default adminApi;
