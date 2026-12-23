import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/voice`
  : (isLocalhost ? 'http://localhost:5000/api/voice' : null);

const toError = (err) => new Error(
  err.response?.data?.message ||
  (err.code === 'ERR_NETWORK' ? 'No hay conexión con el servidor de VetLab.' : err.message)
);

export const voiceApi = {
  isAvailable: () => Boolean(API_BASE_URL),

  async getStatus() {
    if (!API_BASE_URL) return { configured: false, unavailable: true };
    try {
      const res = await axios.get(`${API_BASE_URL}/status`, { timeout: 5000 });
      return res.data?.data || { configured: false };
    } catch (err) {
      return { configured: false, unavailable: true, message: toError(err).message };
    }
  },

  async transcribe(blob, prompt = '') {
    try {
      const res = await axios.post(`${API_BASE_URL}/transcribe`, blob, {
        headers: { 'Content-Type': blob.type || 'audio/webm' },
        params: prompt ? { prompt: String(prompt).slice(-500) } : undefined,
        timeout: 120000,
      });
      return res.data?.data?.transcript || '';
    } catch (err) {
      throw toError(err);
    }
  },

  /** Guarda el audio completo de un dictado en el paciente (Cloudinary + enlace en Kea). */
  async saveRecording({ patientId, blob, transcript, durationSec, context }) {
    if (!API_BASE_URL) throw new Error('No hay conexión con el servidor de VetLab.');
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('No se pudo leer el audio del dictado.'));
      reader.readAsDataURL(blob);
    });
    try {
      const res = await axios.post(`${API_BASE_URL}/recordings`, {
        patientId, dataUrl, transcript, durationSec, context,
      }, { timeout: 180000 });
      return res.data?.data?.recording || null;
    } catch (err) {
      throw toError(err);
    }
  },

  async extract(transcript, currentSection, scope) {
    try {
      const res = await axios.post(`${API_BASE_URL}/extract`, { transcript, currentSection, scope }, { timeout: 120000 });
      return res.data?.data;
    } catch (err) {
      throw toError(err);
    }
  },
};

export default voiceApi;
