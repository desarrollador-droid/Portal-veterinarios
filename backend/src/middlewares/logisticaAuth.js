/**
 * Sesión del portal de logística (supervisores y mensajeros).
 *
 * La persona entra con el usuario y PIN de la app de mensajeros. El backend guarda el token que
 * devuelve la app CIFRADO dentro del token del portal (AES-256-GCM), así el navegador nunca lo ve
 * y la sesión sobrevive a reinicios del backend. El token del portal va firmado (HMAC-SHA256).
 */
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export const ROLES_PORTAL_LOGISTICA = ['supervisor', 'mensajero'];

const getSecret = () => process.env.LOGISTICA_TOKEN_SECRET || process.env.ADMIN_TOKEN_SECRET || process.env.JWT_SECRET || '';
export const isLogisticaConfigured = () => Boolean(getSecret());

const claveCifrado = () => crypto.createHash('sha256').update(`logistica-cifrado:${getSecret()}`).digest();
const firmar = (payloadB64) => crypto.createHmac('sha256', `logistica-firma:${getSecret()}`).update(payloadB64).digest('base64url');

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const cifrar = (texto) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', claveCifrado(), iv);
  const datos = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64url');
};

const descifrar = (b64) => {
  const buf = Buffer.from(String(b64), 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', claveCifrado(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
};

/** Roles de la app que pueden usar el portal de logística */
export const rolesPortal = (roles = []) => roles.filter((r) => ROLES_PORTAL_LOGISTICA.includes(r));

export const issueLogisticaToken = ({ token, exp, usuario, nombre, roles }) => {
  const payload = {
    role: 'logistica',
    sub: String(usuario).toLowerCase(),
    nombre: nombre || usuario,
    roles: rolesPortal(roles),
    iat: Date.now(),
    exp: Number(exp) || Date.now() + 12 * 60 * 60 * 1000,
    wt: cifrar(token),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${payloadB64}.${firmar(payloadB64)}`, expiresAt: payload.exp };
};

export const verifyLogisticaToken = (token) => {
  if (!token || !getSecret()) return null;
  const [payloadB64, firma] = String(token).split('.');
  if (!payloadB64 || !firma || !safeEqual(firma, firmar(payloadB64))) return null;
  try {
    const p = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (p.role !== 'logistica' || !p.exp || p.exp < Date.now() || !Array.isArray(p.roles)) return null;
    return { usuario: p.sub, nombre: p.nombre, roles: p.roles, exp: p.exp, workerToken: descifrar(p.wt) };
  } catch (_) {
    return null;
  }
};

/** Exige sesión de logística; con roles, además exige alguno de ellos */
export const requireLogistica = (...roles) => (req, res, next) => {
  const header = req.headers.authorization || '';
  const sesion = verifyLogisticaToken(header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!sesion) {
    return res.status(401).json({ success: false, code: 'SESSION_EXPIRED', message: 'Tu sesión venció. Ingresa de nuevo con tu usuario y PIN.' });
  }
  if (roles.length && !roles.some((r) => sesion.roles.includes(r))) {
    return res.status(403).json({ success: false, code: 'PROHIBIDO', message: 'Tu usuario no tiene permiso para esta sección.' });
  }
  req.logistica = sesion;
  return next();
};

/* Límite de intentos por IP (además del bloqueo por usuario que hace la app a los 5 PIN errados) */
const MAX_INTENTOS_IP = 10;
const VENTANA_MS = 15 * 60 * 1000;
const intentos = new Map(); // ip -> { n, desde }

export const ipBloqueada = (ip) => {
  const e = intentos.get(ip);
  if (!e) return false;
  if (Date.now() - e.desde > VENTANA_MS) { intentos.delete(ip); return false; }
  return e.n >= MAX_INTENTOS_IP;
};

export const registrarIntentoFallido = (ip) => {
  const e = intentos.get(ip);
  if (!e || Date.now() - e.desde > VENTANA_MS) intentos.set(ip, { n: 1, desde: Date.now() });
  else e.n += 1;
};

export const limpiarIntentos = (ip) => intentos.delete(ip);
