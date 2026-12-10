/**
 * Resultados qPCR por agente (tabla RESULTADO_AGENTE de Kea).
 * Cada fila es el resultado de un agente en una muestra:
 *   MUESTRA, AGENTE, VALOR (detectado | no_detectado | pendiente), CT, COPIAS_UL,
 *   VETERINARIO, VETERINARIA (NIT), SOLICITUD, EXAMEN, VERSION_INFORME, OBSERVACIONES.
 * El token se lee solo de KEA_RESULTADO_AGENTE_TOKEN (.env).
 */

const DEFAULT_URL = 'https://osd.kea.tools/api/v1/databases/RESULTADO_AGENTE';
const CACHE_TTL_MS = 60 * 1000;

let cache = { ts: 0, data: null, promise: null };

const getUrl = () => (process.env.KEA_RESULTADO_AGENTE_URL || DEFAULT_URL).replace(/\/$/, '');
const getToken = () => process.env.KEA_RESULTADO_AGENTE_TOKEN || '';

/** Normaliza VALOR a positivo / negativo / pendiente */
export const normalizeValor = (valor) => {
  const v = String(valor || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (v === 'detectado' || v === 'positivo') return 'positivo';
  if (v === 'no_detectado' || v === 'negativo') return 'negativo';
  return 'pendiente';
};

const toNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const mapResultado = (r) => {
  const resultado = normalizeValor(r.VALOR);
  const ct = toNumber(r.CT);
  const copias = toNumber(r.COPIAS_UL);
  return {
    id: r.id ?? null,
    muestra: String(r.MUESTRA || '').trim(),
    agente: String(r.AGENTE || '').trim(),
    valor: r.VALOR || 'pendiente',
    resultado,
    // En los negativos Kea guarda 0: se muestran como vacíos
    ct: resultado === 'positivo' && ct ? ct : null,
    copiasUl: resultado === 'positivo' && copias ? copias : null,
    veterinario: r.VETERINARIO || '',
    veterinariaNit: String(r.VETERINARIA || '').replace(/[^0-9]/g, ''),
    solicitud: r.SOLICITUD || '',
    examen: r.EXAMEN || '',
    versionInforme: r.VERSION_INFORME || '',
    observaciones: r.OBSERVACIONES || '',
  };
};

export const resultadosService = {
  isConfigured() {
    return Boolean(getToken());
  },

  /** Todas las filas de RESULTADO_AGENTE (paginado, con caché corta) */
  async fetchAll(force = false) {
    if (!this.isConfigured()) {
      const err = new Error('Falta KEA_RESULTADO_AGENTE_TOKEN en backend/.env para consultar los resultados.');
      err.status = 503;
      throw err;
    }
    const now = Date.now();
    if (!force && cache.data && now - cache.ts < CACHE_TTL_MS) return cache.data;
    if (cache.promise) return cache.promise;

    cache.promise = (async () => {
      const rows = [];
      const limit = 100;
      try {
        for (let offset = 0; offset < 20000; offset += limit) {
          const res = await fetch(`${getUrl()}/records?limit=${limit}&offset=${offset}`, {
            headers: { Authorization: `Bearer ${getToken()}`, Accept: 'application/json' },
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            const err = new Error(body.message || `Kea respondió HTTP ${res.status} al consultar resultados.`);
            err.status = res.status === 429 ? 503 : 502;
            throw err;
          }
          const json = await res.json();
          const page = Array.isArray(json) ? json : (json.data || []);
          rows.push(...page);
          const total = json.meta?.total ?? rows.length;
          if (page.length < limit || rows.length >= total) break;
        }
        const data = rows.map(mapResultado).filter((r) => r.muestra || r.agente);
        cache = { ts: Date.now(), data, promise: null };
        return data;
      } catch (err) {
        cache.promise = null;
        if (cache.data) {
          console.warn('[Resultados] Kea no respondió; se usan los últimos resultados en caché:', err.message);
          return cache.data;
        }
        throw err;
      }
    })();
    return cache.promise;
  },

  /** Conteo de pruebas (una prueba = un agente en una muestra) */
  summarize(rows) {
    const positivos = rows.filter((r) => r.resultado === 'positivo').length;
    const negativos = rows.filter((r) => r.resultado === 'negativo').length;
    const pendientes = rows.filter((r) => r.resultado === 'pendiente').length;
    const concluyentes = positivos + negativos;
    const pct = (n) => (concluyentes ? Math.round((n / concluyentes) * 1000) / 10 : 0);

    const porAgenteMap = new Map();
    for (const r of rows) {
      const key = r.agente || 'Sin agente';
      const a = porAgenteMap.get(key) || { agente: key, positivos: 0, negativos: 0, pendientes: 0 };
      if (r.resultado === 'positivo') a.positivos += 1;
      else if (r.resultado === 'negativo') a.negativos += 1;
      else a.pendientes += 1;
      porAgenteMap.set(key, a);
    }
    const porAgente = [...porAgenteMap.values()]
      .map((a) => {
        const c = a.positivos + a.negativos;
        return { ...a, total: c + a.pendientes, porcentajePositivos: c ? Math.round((a.positivos / c) * 1000) / 10 : 0 };
      })
      .sort((a, b) => b.total - a.total);

    return {
      totalPruebas: rows.length,
      muestras: new Set(rows.map((r) => r.muestra).filter(Boolean)).size,
      positivos,
      negativos,
      pendientes,
      concluyentes,
      porcentajePositivos: pct(positivos),
      porcentajeNegativos: pct(negativos),
      porAgente,
    };
  },
};

export default resultadosService;
