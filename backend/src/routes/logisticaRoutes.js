/**
 * /api/logistica/* — portal de logística para supervisores y mensajeros.
 * Cada persona entra con su usuario y PIN de la app de mensajeros; lo que hace queda a su nombre.
 */
import { Router } from 'express';
import {
  iniciarSesionUsuario, supervisarComo, obtenerFotoComo, mensajeroComo, clavePublicaAvisos, MensajerosError,
} from '../services/mensajerosService.js';
import {
  requireLogistica, issueLogisticaToken, rolesPortal, isLogisticaConfigured,
  ipBloqueada, registrarIntentoFallido, limpiarIntentos,
} from '../middlewares/logisticaAuth.js';

const ACCIONES_SUPERVISOR = [
  'tablero', 'reasignar', 'quitar', 'historial', 'validar-foto',
  'rutas/optimizar', 'rutas/ubicacion', 'rutas/aplicar', 'rutas/fijar', 'rutas/pausar',
];

const responderError = (res, err) => {
  if (!(err instanceof MensajerosError)) console.error('[Logística]', err.message);
  // La sesión de la app venció o el usuario fue desactivado: el portal pide entrar de nuevo
  if (err instanceof MensajerosError && err.code === 'SESION') {
    return res.status(401).json({ success: false, code: 'SESSION_EXPIRED', message: 'Tu sesión venció. Ingresa de nuevo con tu usuario y PIN.' });
  }
  // Sin conexión con la app o respuesta rara: el celular puede reintentar
  const retry = err instanceof MensajerosError ? Boolean(err.retry) || ['RED', 'RESPUESTA'].includes(err.code) : true;
  return res.status(err instanceof MensajerosError ? err.status : 500).json({
    success: false,
    code: err.code || 'INTERNO',
    retry,
    message: err instanceof MensajerosError ? err.message : 'Error interno al hablar con la app de mensajeros.',
  });
};

const TAREAS_MENSAJERO = ['recolectar', 'entregar', 'comprobante'];
const MAX_FOTO_BASE64 = 9 * 1024 * 1024;

const router = Router();

router.post('/login', async (req, res) => {
  const ip = req.ip;
  if (!isLogisticaConfigured()) {
    return res.status(503).json({ success: false, message: 'El ingreso de logística no está configurado en el servidor.' });
  }
  if (ipBloqueada(ip)) {
    return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera 15 minutos e intenta de nuevo.' });
  }
  const usuario = String(req.body?.usuario || '').trim().toLowerCase();
  const pin = String(req.body?.pin || '').trim();
  if (!usuario || !/^\d{4,6}$/.test(pin)) {
    return res.status(400).json({ success: false, message: 'Escribe tu usuario y tu PIN de 4 a 6 dígitos.' });
  }
  try {
    const datos = await iniciarSesionUsuario(usuario, pin);
    const roles = rolesPortal(datos.roles || []);
    if (!roles.length) {
      return res.status(403).json({ success: false, message: 'Tu usuario no tiene acceso a logística en el portal (se necesita el rol supervisor o mensajero).' });
    }
    limpiarIntentos(ip);
    const { token, expiresAt } = issueLogisticaToken({ ...datos, roles });
    return res.json({ success: true, data: { token, expiresAt, usuario: datos.usuario, nombre: datos.nombre || datos.usuario, roles } });
  } catch (err) {
    if (err instanceof MensajerosError && ['CREDENCIALES', 'BLOQUEADO'].includes(err.code)) registrarIntentoFallido(ip);
    return responderError(res, err);
  }
});

router.get('/me', requireLogistica(), (req, res) => {
  const { usuario, nombre, roles, exp } = req.logistica;
  res.json({ success: true, data: { usuario, nombre, roles, expiresAt: exp } });
});

router.post('/sup/*', requireLogistica('supervisor'), async (req, res) => {
  const accion = req.params[0];
  if (!ACCIONES_SUPERVISOR.includes(accion)) return res.status(404).json({ success: false, message: 'Acción no encontrada.' });
  try {
    res.json({ success: true, data: await supervisarComo(req.logistica.workerToken, accion, req.body || {}) });
  } catch (err) {
    responderError(res, err);
  }
});

router.get('/sup/foto/:id', requireLogistica('supervisor'), async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'Foto no válida.' });
  try {
    const { tipo, contenido } = await obtenerFotoComo(req.logistica.workerToken, req.params.id);
    res.set({ 'Content-Type': tipo, 'Cache-Control': 'private, no-store' }).send(contenido);
  } catch (err) {
    responderError(res, err);
  }
});

/* ---------------- Mensajero ---------------- */

router.post('/men/lista', requireLogistica('mensajero'), async (req, res) => {
  try {
    res.json({ success: true, data: await mensajeroComo(req.logistica.workerToken, 'lista') });
  } catch (err) {
    responderError(res, err);
  }
});

router.post('/men/enviar', requireLogistica('mensajero'), async (req, res) => {
  const { envioId, tarea, instancia, datos, horaDispositivo, foto } = req.body || {};
  const fallo = (message) => res.status(400).json({ success: false, code: 'DATOS', retry: false, message });
  if (typeof envioId !== 'string' || !envioId || envioId.length > 80) return fallo('Identificador de envío inválido.');
  if (!TAREAS_MENSAJERO.includes(tarea)) return fallo('Tarea no válida.');
  if (typeof instancia !== 'string' || !instancia || instancia.length > 100) return fallo('Falta la tarea a completar.');
  if (datos !== undefined && (typeof datos !== 'object' || datos === null || Array.isArray(datos))) return fallo('Datos inválidos.');
  if (foto != null) {
    if (typeof foto !== 'object' || typeof foto.base64 !== 'string') return fallo('Foto inválida.');
    if (foto.base64.length > MAX_FOTO_BASE64) return fallo('La foto es demasiado grande.');
    if (foto.mime && !/^image\/(jpeg|png|webp)$/.test(foto.mime)) return fallo('La foto debe ser una imagen.');
  }
  try {
    const data = await mensajeroComo(req.logistica.workerToken, 'enviar', {
      envioId,
      tarea,
      instancia,
      datos: datos || {},
      horaDispositivo: String(horaDispositivo || '').slice(0, 40),
      foto: foto ? { base64: foto.base64, mime: foto.mime || 'image/jpeg', nombre: String(foto.nombre || '').slice(0, 80) } : null,
    });
    res.json({ success: true, data });
  } catch (err) {
    responderError(res, err);
  }
});

/* ---------- Avisos al celular (Web Push): la app de mensajeros los envía cuando le programan una recogida ---------- */

const endpointPush = (v) => typeof v === 'string' && v.startsWith('https://') && v.length <= 1000;

router.get('/men/push/clave', requireLogistica('mensajero'), async (req, res) => {
  try {
    res.json({ success: true, data: { publicKey: await clavePublicaAvisos() } });
  } catch (err) {
    responderError(res, err);
  }
});

router.post('/men/push/suscribir', requireLogistica('mensajero'), async (req, res) => {
  const s = req.body?.subscription;
  if (!s || !endpointPush(s.endpoint) || typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string'
    || s.keys.p256dh.length > 200 || s.keys.auth.length > 100) {
    return res.status(400).json({ success: false, code: 'PUSH', retry: false, message: 'Suscripción de avisos inválida.' });
  }
  try {
    const subscription = { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
    res.json({ success: true, data: await mensajeroComo(req.logistica.workerToken, 'push/suscribir', { subscription }) });
  } catch (err) {
    responderError(res, err);
  }
});

router.post('/men/push/cancelar', requireLogistica('mensajero'), async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpointPush(endpoint)) return res.status(400).json({ success: false, code: 'PUSH', retry: false, message: 'Suscripción de avisos inválida.' });
  try {
    res.json({ success: true, data: await mensajeroComo(req.logistica.workerToken, 'push/cancelar', { endpoint }) });
  } catch (err) {
    responderError(res, err);
  }
});

export default router;
