/**
 * Ingreso de supervisores y mensajeros con el usuario y PIN de la app de mensajeros.
 * Lo usan /api/logistica/login y el login único del portal (/api/auth/login).
 */
import { iniciarSesionUsuario, MensajerosError } from './mensajerosService.js';
import {
  issueLogisticaToken, rolesPortal, isLogisticaConfigured,
  ipBloqueada, registrarIntentoFallido, limpiarIntentos,
} from '../middlewares/logisticaAuth.js';

export const PIN_REGEX = /^\d{4,6}$/;

const httpError = (message, status, code) => Object.assign(new Error(message), { status, code });

/**
 * Valida usuario + PIN contra la app de mensajeros y devuelve la sesión del portal de logística.
 * Lanza un error con `status`, `code` y `message`.
 */
export async function loginLogistica(usuario, pin, ip) {
  if (!isLogisticaConfigured()) {
    throw httpError('El ingreso de logística no está configurado en el servidor.', 503, 'SIN_CONFIGURAR');
  }
  if (ipBloqueada(ip)) {
    throw httpError('Demasiados intentos. Espera 15 minutos e intenta de nuevo.', 429, 'DEMASIADOS');
  }
  const u = String(usuario || '').trim().toLowerCase();
  const p = String(pin || '').trim();
  if (!u || !PIN_REGEX.test(p)) {
    throw httpError('Escribe tu usuario y tu PIN de 4 a 6 dígitos.', 400, 'DATOS');
  }
  let datos;
  try {
    datos = await iniciarSesionUsuario(u, p);
  } catch (err) {
    if (err instanceof MensajerosError && ['CREDENCIALES', 'BLOQUEADO'].includes(err.code)) registrarIntentoFallido(ip);
    throw err;
  }
  const roles = rolesPortal(datos.roles || []);
  if (!roles.length) {
    throw httpError('Tu usuario no tiene acceso a logística en el portal (se necesita el rol supervisor o mensajero).', 403, 'PROHIBIDO');
  }
  limpiarIntentos(ip);
  const { token, expiresAt } = issueLogisticaToken({ ...datos, roles });
  return { token, expiresAt, usuario: datos.usuario, nombre: datos.nombre || datos.usuario, roles };
}
