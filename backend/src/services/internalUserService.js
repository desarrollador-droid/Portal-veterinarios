import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizePermisos, cargoPorId } from './staffPermissionsService.js';

/**
 * Usuarios internos de OSD (personal) con acceso al panel de administración.
 *
 * Cuentas propias del portal (independientes de la app de mensajeros): usuario, correo, contraseña
 * (solo se guarda el hash scrypt), cargo, permisos por módulo, estado y bloqueo.
 * Se guardan en data/internal_users.json (fuera de git).
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.resolve(__dirname, '../data/internal_users.json');

const MIN_PASSWORD = 8;
const MAX_INTENTOS = 5;
const BLOQUEO_TEMPORAL_MS = 15 * 60 * 1000;
export const ESTADOS = ['activo', 'inactivo', 'bloqueado'];

let store = null; // { usuarios: [] }

const httpError = (message, status = 400) => Object.assign(new Error(message), { status, statusCode: status });
const clean = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const normUsuario = (v) => String(v || '').trim().toLowerCase();
const normEmail = (v) => String(v || '').trim().toLowerCase();

function load() {
  if (store) return store;
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf-8').replace(/^\uFEFF/, ''));
    store = { usuarios: Array.isArray(raw.usuarios) ? raw.usuarios : [] };
  } catch (_) {
    store = { usuarios: [] };
  }
  return store;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmp, FILE);
  } catch (err) {
    console.warn('[Usuarios internos] No se pudo guardar:', err.message);
    throw httpError('No se pudo guardar el usuario en el servidor.', 500);
  }
}

/* ---------------- Contraseñas ---------------- */

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('base64url');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('base64url');
  return `scrypt$${salt}$${hash}`;
};

const verifyHash = (password, stored) => {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const calc = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'base64url');
  return expected.length === calc.length && crypto.timingSafeEqual(calc, expected);
};

function validarPassword(password) {
  const p = String(password || '');
  if (p.length < MIN_PASSWORD) throw httpError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(p) || !/\d/.test(p)) throw httpError('La contraseña debe combinar letras y números.');
  if (p.length > 200) throw httpError('La contraseña es demasiado larga.');
  return p;
}

/* ---------------- Vista pública (nunca sale el hash) ---------------- */

export function publicUser(u) {
  if (!u) return null;
  const { passwordHash, intentosFallidos, bloqueoTemporalHasta, ...rest } = u;
  return {
    ...rest,
    bloqueoTemporal: Boolean(bloqueoTemporalHasta && bloqueoTemporalHasta > Date.now()),
    tieneContrasena: Boolean(passwordHash),
  };
}

const findById = (id) => load().usuarios.find((u) => u.id === id) || null;

function exigir(id) {
  const u = findById(id);
  if (!u) throw httpError('Usuario no encontrado.', 404);
  return u;
}

function validarUnicos({ usuario, email }, excluirId = null) {
  const lista = load().usuarios.filter((u) => u.id !== excluirId);
  if (usuario && lista.some((u) => u.usuario === usuario)) throw httpError(`El usuario "${usuario}" ya existe.`);
  if (email && lista.some((u) => u.email && u.email === email)) throw httpError(`Ya hay un usuario con el correo ${email}.`);
}

function datosBasicos(input, actual = {}) {
  const usuario = input.usuario !== undefined ? normUsuario(input.usuario) : actual.usuario;
  const email = input.email !== undefined ? normEmail(input.email) : actual.email;
  const nombre = input.nombre !== undefined ? clean(input.nombre) : actual.nombre;
  if (!nombre) throw httpError('El nombre es obligatorio.');
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario || '')) throw httpError('El usuario debe tener de 3 a 30 caracteres: letras, números, punto, guion o guion bajo.');
  if (/^\d+$/.test(usuario)) throw httpError('El usuario no puede ser solo números (se confundiría con un NIT o cédula).');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError('El correo no es válido.');
  const cargo = input.cargo !== undefined ? (cargoPorId(input.cargo) ? input.cargo : 'otro') : (actual.cargo || 'otro');
  return {
    usuario,
    email: email || '',
    nombre,
    telefono: input.telefono !== undefined ? clean(input.telefono, 30) : (actual.telefono || ''),
    cargo,
    notas: input.notas !== undefined ? clean(input.notas, 500) : (actual.notas || ''),
  };
}

/* ---------------- Servicio ---------------- */

export const internalUserService = {
  list() {
    return load().usuarios.map(publicUser).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  },

  get(id) {
    return publicUser(exigir(id));
  },

  create(input = {}, by = '') {
    const basicos = datosBasicos(input);
    validarUnicos(basicos);
    const password = validarPassword(input.password);
    const permisos = input.permisos ? normalizePermisos(input.permisos) : normalizePermisos(cargoPorId(basicos.cargo)?.permisos);
    const ahora = new Date().toISOString();
    const u = {
      id: `usr-${crypto.randomBytes(6).toString('hex')}`,
      ...basicos,
      permisos,
      estado: 'activo',
      motivoBloqueo: null,
      passwordHash: hashPassword(password),
      sesionesDesde: Date.now(),
      creadoPor: by,
      creadoEn: ahora,
      actualizadoEn: ahora,
      actualizadoPor: by,
      ultimoAcceso: null,
      intentosFallidos: 0,
      bloqueoTemporalHasta: 0,
    };
    load().usuarios.push(u);
    persist();
    return publicUser(u);
  },

  /** Datos y permisos (no contraseña ni estado) */
  update(id, input = {}, by = '') {
    const u = exigir(id);
    const basicos = datosBasicos(input, u);
    validarUnicos(basicos, id);
    Object.assign(u, basicos);
    if (input.permisos !== undefined) u.permisos = normalizePermisos(input.permisos);
    u.actualizadoEn = new Date().toISOString();
    u.actualizadoPor = by;
    persist();
    return publicUser(u);
  },

  /** activo / inactivo / bloqueado (con motivo). Bloquear o inactivar cierra sus sesiones abiertas. */
  setEstado(id, { estado, motivo } = {}, by = '') {
    const u = exigir(id);
    if (!ESTADOS.includes(estado)) throw httpError('Estado no válido.');
    u.estado = estado;
    if (estado === 'bloqueado') {
      u.motivoBloqueo = clean(motivo, 300) || 'Bloqueado por el administrador';
      u.bloqueadoPor = by;
      u.fechaBloqueo = new Date().toISOString();
    } else {
      u.motivoBloqueo = null;
      u.bloqueadoPor = null;
      u.fechaBloqueo = null;
    }
    if (estado !== 'activo') u.sesionesDesde = Date.now();
    // Reactivar también quita el bloqueo temporal por intentos fallidos
    if (estado === 'activo') { u.intentosFallidos = 0; u.bloqueoTemporalHasta = 0; }
    u.actualizadoEn = new Date().toISOString();
    u.actualizadoPor = by;
    persist();
    return publicUser(u);
  },

  /** El administrador asigna una contraseña nueva: cierra las sesiones abiertas del usuario */
  setPassword(id, password, by = '') {
    const u = exigir(id);
    u.passwordHash = hashPassword(validarPassword(password));
    u.sesionesDesde = Date.now();
    u.intentosFallidos = 0;
    u.bloqueoTemporalHasta = 0;
    u.passwordCambiadaEn = new Date().toISOString();
    u.passwordCambiadaPor = by;
    u.actualizadoEn = u.passwordCambiadaEn;
    persist();
    return publicUser(u);
  },

  /** El propio usuario cambia su contraseña (con la actual) */
  changeOwnPassword(id, actual, nueva) {
    const u = exigir(id);
    if (!verifyHash(actual, u.passwordHash)) throw httpError('La contraseña actual no es correcta.', 400);
    if (String(actual) === String(nueva)) throw httpError('La contraseña nueva debe ser distinta de la actual.');
    u.passwordHash = hashPassword(validarPassword(nueva));
    u.sesionesDesde = Date.now();
    u.passwordCambiadaEn = new Date().toISOString();
    u.passwordCambiadaPor = u.usuario;
    persist();
    return publicUser(u);
  },

  /** ¿Lo escrito en el login corresponde a un usuario interno? (por usuario o correo) */
  findByIdentifier(identifier) {
    const q = String(identifier || '').trim().toLowerCase();
    if (!q) return null;
    return load().usuarios.find((u) => u.usuario === q || (u.email && u.email === q)) || null;
  },

  /** Valida usuario/correo + contraseña. Devuelve el usuario o lanza un error con mensaje para el login. */
  authenticate(identifier, password) {
    const u = this.findByIdentifier(identifier);
    if (!u) throw httpError('Usuario o contraseña incorrectos.', 401);
    if (u.estado === 'bloqueado') throw httpError(`Tu usuario está bloqueado${u.motivoBloqueo ? `: ${u.motivoBloqueo}` : ''}. Comunícate con el administrador de OSD.`, 403);
    if (u.estado === 'inactivo') throw httpError('Tu usuario está inactivo. Comunícate con el administrador de OSD.', 403);
    if (u.bloqueoTemporalHasta && u.bloqueoTemporalHasta > Date.now()) {
      const min = Math.ceil((u.bloqueoTemporalHasta - Date.now()) / 60000);
      throw httpError(`Demasiados intentos fallidos. Intenta de nuevo en ${min} minuto${min === 1 ? '' : 's'} o pide al administrador que te desbloquee.`, 429);
    }
    if (!verifyHash(password, u.passwordHash)) {
      u.intentosFallidos = (u.intentosFallidos || 0) + 1;
      if (u.intentosFallidos >= MAX_INTENTOS) {
        u.bloqueoTemporalHasta = Date.now() + BLOQUEO_TEMPORAL_MS;
        u.intentosFallidos = 0;
      }
      persist();
      throw httpError('Usuario o contraseña incorrectos.', 401);
    }
    u.intentosFallidos = 0;
    u.bloqueoTemporalHasta = 0;
    u.ultimoAcceso = new Date().toISOString();
    persist();
    return u;
  },

  /** Usuario de una sesión: solo si sigue activo y la sesión es posterior al último cierre forzado */
  sessionUser(id, iat) {
    const u = findById(id);
    if (!u || u.estado !== 'activo') return null;
    if (!iat || iat < (u.sesionesDesde || 0)) return null;
    return u;
  },
};

export default internalUserService;
