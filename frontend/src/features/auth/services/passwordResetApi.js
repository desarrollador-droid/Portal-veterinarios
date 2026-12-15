import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/auth/password-reset`
  : (isLocalhost ? 'http://localhost:5000/api/auth/password-reset' : null);

const UNAVAILABLE = 'La recuperación de contraseña no está disponible en este momento. Comunícate con On Site Diagnostic.';

const toError = (err) => new Error(
  err.response?.data?.message ||
  (err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED' ? 'No hay conexión con el servidor. Intenta de nuevo en unos minutos.' : err.message)
);

export const passwordResetApi = {
  async getStatus() {
    if (!API_BASE_URL) return { emailConfigured: false, unavailable: true };
    try {
      const res = await axios.get(`${API_BASE_URL}/status`, { timeout: 5000 });
      return res.data?.data || { emailConfigured: false };
    } catch (_) {
      return { emailConfigured: false, unavailable: true };
    }
  },

  /**
   * Envía el código al correo registrado. Devuelve { maskedEmail, expiresInMinutes }.
   * purpose: 'reset' (olvidé mi contraseña) o 'create' (cuenta que aún no tiene contraseña).
   */
  async requestCode(identifier, purpose = 'reset') {
    if (!API_BASE_URL) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.post(`${API_BASE_URL}/request`, { identifier, purpose }, { timeout: 30000 });
      return res.data?.data;
    } catch (err) {
      throw toError(err);
    }
  },

  async confirm({ identifier, code, newPassword }) {
    if (!API_BASE_URL) throw new Error(UNAVAILABLE);
    try {
      const res = await axios.post(`${API_BASE_URL}/confirm`, { identifier, code, newPassword }, { timeout: 30000 });
      return res.data?.data;
    } catch (err) {
      throw toError(err);
    }
  },
};
