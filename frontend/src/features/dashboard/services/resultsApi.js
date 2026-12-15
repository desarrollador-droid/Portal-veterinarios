import axios from 'axios';

/**
 * Resultados qPCR emitidos por el laboratorio (Kea RESULTADO_AGENTE), vía backend /api/results.
 */
const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/results`
  : (isLocalhost ? 'http://localhost:5000/api/results' : null);

const SEEN_PREFIX = 'vetlab_resultados_vistos_';

// Una solicitud puede tener varias muestras: cada informe (muestra) se marca como visto por separado
const keyOf = (informe) => [informe?.solicitud, informe?.muestra].map((v) => String(v || '').trim()).filter(Boolean).join('|');
const cleanNit = (nit) => String(nit || '').replace(/[^0-9]/g, '');

export const resultsApi = {
  isAvailable: () => Boolean(API_URL),

  /** { resumen, informes } de la veterinaria (solo resultados ya emitidos) */
  async getResultados(nit, { force = false } = {}) {
    if (!API_URL) {
      throw new Error('Los resultados del laboratorio requieren conexión con el servidor.');
    }
    if (!cleanNit(nit)) throw new Error('No se encontró el NIT de la veterinaria para consultar sus resultados.');
    try {
      const res = await axios.get(API_URL, { params: { nit: cleanNit(nit), ...(force ? { force: true } : {}) }, timeout: 45000 });
      return res.data?.data || { resumen: null, informes: [] };
    } catch (err) {
      throw new Error(err.response?.data?.message || 'No fue posible consultar los resultados del laboratorio. Intenta de nuevo en unos minutos.');
    }
  },

  keyOf,

  /** Resultados ya abiertos por este usuario en este navegador */
  getSeen(nit) {
    try {
      return new Set(JSON.parse(localStorage.getItem(SEEN_PREFIX + cleanNit(nit)) || '[]'));
    } catch (_) {
      return new Set();
    }
  },

  markSeen(nit, informe) {
    const key = keyOf(informe);
    if (!key) return;
    const seen = this.getSeen(nit);
    if (seen.has(key)) return;
    seen.add(key);
    try {
      localStorage.setItem(SEEN_PREFIX + cleanNit(nit), JSON.stringify([...seen].slice(-2000)));
    } catch (_) { /* almacenamiento lleno o bloqueado */ }
    window.dispatchEvent(new CustomEvent('vetlab:resultados-vistos'));
  },

  /**
   * La primera vez que la veterinaria abre el portal con esta función, los resultados que ya existían
   * se dan por vistos: el contador de "nuevos" empieza desde hoy.
   */
  initSeen(nit, informes) {
    const storageKey = SEEN_PREFIX + cleanNit(nit);
    if (localStorage.getItem(storageKey) !== null) return false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(informes.map(keyOf).filter(Boolean)));
    } catch (_) { /* sin almacenamiento */ }
    return true;
  },
};

export default resultsApi;
