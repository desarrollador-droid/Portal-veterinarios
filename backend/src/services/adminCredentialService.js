import crypto from 'crypto';
import { fetchAllKeaRecords } from './keaService.js';

/**
 * Contraseña del administrador de plataforma guardada en Kea (tabla ADMIN_ACCESO).
 *
 * Columnas de la tabla: EMAIL (texto), PASSWORD_HASH (texto largo), ACTUALIZADO (texto o fecha).
 * Solo se guarda el hash (scrypt con sal aleatoria), nunca la contraseña.
 *
 * Mientras no exista un registro para ADMIN_EMAIL, la contraseña válida es ADMIN_PASSWORD del .env.
 * Cuando el administrador la restablece, el hash de Kea pasa a ser la única contraseña válida.
 */

const CACHE_TTL_MS = 60 * 1000;
const SCRYPT_KEYLEN = 64;

let cache = { ts: 0, record: undefined };
// Momento del último cambio de contraseña: las sesiones de admin emitidas antes dejan de valer
let passwordChangedAt = 0;

const noteChangedAt = (record) => {
  const t = Date.parse(record?.ACTUALIZADO || '');
  if (Number.isFinite(t) && t > passwordChangedAt) passwordChangedAt = t;
};

/** Lectura síncrona (para validar tokens): 0 si nunca se ha restablecido o aún no se ha leído Kea */
export const getAdminPasswordChangedAt = () => passwordChangedAt;

const getUrl = () => String(process.env.KEA_ADMIN_ACCESO_URL || '').trim().replace(/\/$/, '');
const getToken = () => String(process.env.KEA_ADMIN_ACCESO_TOKEN || '').trim();
const adminEmail = () => String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();

const httpError = (message, status) => Object.assign(new Error(message), { status });

export const hashPassword = (password) => {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
};

export const verifyPasswordHash = (password, stored) => {
  const [algo, saltB64, hashB64] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(String(password || ''), Buffer.from(saltB64, 'base64'), expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

export const adminCredentialService = {
  /** true si la tabla ADMIN_ACCESO de Kea está configurada en el .env */
  isConfigured() {
    return Boolean(getUrl() && getToken());
  },

  /**
   * Registro de Kea del administrador (o null si aún no se ha restablecido nunca).
   * Si Kea no responde se usa el último valor leído; sin él, se lanza error (no se adivina la contraseña).
   */
  async getRecord({ force = false } = {}) {
    if (!this.isConfigured()) return null;
    if (!force && cache.record !== undefined && Date.now() - cache.ts < CACHE_TTL_MS) return cache.record;
    try {
      const rows = await fetchAllKeaRecords(getUrl(), getToken(), 'ADMIN_ACCESO');
      const record = rows.find((r) => String(r.EMAIL || '').trim().toLowerCase() === adminEmail()) || null;
      cache = { ts: Date.now(), record };
      noteChangedAt(record);
      return record;
    } catch (err) {
      if (cache.record !== undefined) {
        console.warn('[Admin] Kea no respondió al leer ADMIN_ACCESO; se usa el último valor leído:', err.message);
        return cache.record;
      }
      throw httpError('No se pudo verificar la contraseña de administrador en Kea. Intenta de nuevo en unos minutos.', 503);
    }
  },

  /** Valida la contraseña: el hash de Kea si existe; si no, ADMIN_PASSWORD del .env */
  async verifyPassword(password) {
    const record = await this.getRecord();
    if (record?.PASSWORD_HASH) return verifyPasswordHash(password, record.PASSWORD_HASH);
    const envPassword = String(process.env.ADMIN_PASSWORD || '');
    if (!envPassword) return false;
    const a = Buffer.from(String(password || ''));
    const b = Buffer.from(envPassword);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  /** Guarda la contraseña nueva (solo su hash) en Kea, creando el registro si no existe */
  async setPassword(newPassword) {
    if (!this.isConfigured()) {
      throw httpError('Falta configurar la tabla ADMIN_ACCESO de Kea (KEA_ADMIN_ACCESO_URL y KEA_ADMIN_ACCESO_TOKEN).', 503);
    }
    const record = await this.getRecord({ force: true });
    const changedAt = Date.now();
    const fields = { PASSWORD_HASH: hashPassword(newPassword), ACTUALIZADO: new Date(changedAt).toISOString() };
    const url = record?.id ? `${getUrl()}/records/${record.id}` : `${getUrl()}/records`;
    const body = record?.id ? fields : { EMAIL: adminEmail(), ...fields };

    const response = await fetch(url, {
      method: record?.id ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === 'error' || data.status === 'fail') {
      console.warn('[Admin] Kea rechazó el cambio de contraseña en ADMIN_ACCESO:', response.status, data?.message || '');
      throw httpError('No se pudo guardar la nueva contraseña en Kea. Intenta de nuevo en unos minutos.', 502);
    }
    cache = { ts: 0, record: undefined }; // la próxima lectura trae el registro nuevo
    passwordChangedAt = Math.max(passwordChangedAt, changedAt);
    return true;
  },
};

export default adminCredentialService;
