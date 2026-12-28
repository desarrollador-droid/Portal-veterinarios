/**
 * Puente con la API de la app de mensajeros (Cloudflare Worker).
 *
 * Las claves viven solo aquí, en variables de entorno: el navegador nunca las ve.
 *  - MENSAJEROS_ADMIN_SECRET: administración de usuarios (cabecera X-Admin-Secret).
 *  - MENSAJEROS_SUP_USER / MENSAJEROS_SUP_PIN: usuario con rol supervisor para Logística.
 *
 * El Worker bloquea al usuario (5 PIN malos) y la administración (10 claves malas),
 * así que una credencial rechazada no se vuelve a enviar hasta que cambie o pasen 15 minutos.
 */

const DEFAULT_API_URL = 'https://osd-mensajeros.osdiagnostic.workers.dev';
const BLOQUEO_REINTENTO_MS = 15 * 60 * 1000;

export class MensajerosError extends Error {
  constructor(message, status = 400, code = 'DATOS') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const rechazos = new Map(); // credencial rechazada -> { hasta, error }
let sesion = null; // { clave, token, exp }
let loginEnCurso = null;

const apiUrl = () => String(process.env.MENSAJEROS_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

const exigir = (nombre) => {
  const v = String(process.env[nombre] || '').trim();
  if (!v) throw new MensajerosError(`Falta configurar ${nombre} en el archivo .env del backend.`, 503, 'SIN_CONFIGURAR');
  return v;
};

const revisarRechazo = (clave) => {
  const r = rechazos.get(clave);
  if (r && r.hasta > Date.now()) throw r.error;
};

const recordarRechazo = (clave, error) => {
  rechazos.set(clave, { hasta: Date.now() + BLOQUEO_REINTENTO_MS, error });
  return error;
};

async function llamar(ruta, { method = 'POST', headers = {}, body, timeout = 90000 } = {}) {
  try {
    return await fetch(apiUrl() + ruta, {
      method,
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    const lento = err?.name === 'TimeoutError';
    throw new MensajerosError(
      lento ? 'La API de mensajeros tardó demasiado en responder.' : 'No hay conexión con la API de mensajeros.',
      504,
      'RED',
    );
  }
}

async function leerJson(res) {
  const json = await res.json().catch(() => null);
  if (!json || typeof json !== 'object') {
    throw new MensajerosError(`La API de mensajeros respondió con un error (HTTP ${res.status}).`, 502, 'RESPUESTA');
  }
  return json;
}

export async function administrarUsuarios(accion, datos = {}) {
  const secreto = exigir('MENSAJEROS_ADMIN_SECRET');
  const clave = `admin:${secreto}`;
  revisarRechazo(clave);

  const json = await leerJson(await llamar(`/admin/api/${accion}`, {
    headers: { 'X-Admin-Secret': secreto },
    body: datos,
  }));
  if (json.ok) return json.data;

  if (json.code === 'NO_AUTORIZADO' || json.code === 'DEMASIADOS') {
    throw recordarRechazo(clave, new MensajerosError(
      `La API de mensajeros rechazó MENSAJEROS_ADMIN_SECRET: ${json.error}`,
      502,
      json.code,
    ));
  }
  throw new MensajerosError(json.error || 'No se pudo completar la acción.', 400, json.code);
}

async function iniciarSesion() {
  const usuario = exigir('MENSAJEROS_SUP_USER');
  const pin = exigir('MENSAJEROS_SUP_PIN');
  const clave = `sup:${usuario}:${pin}`;
  if (sesion && sesion.clave === clave && sesion.exp > Date.now() + 60000) return sesion.token;
  revisarRechazo(clave);

  // Una sola petición de login aunque lleguen varias a la vez
  loginEnCurso ||= (async () => {
    const json = await leerJson(await llamar('/api/login', { body: { usuario, pin } }));
    if (!json.ok) {
      throw recordarRechazo(clave, new MensajerosError(
        `No se pudo entrar con el usuario de supervisión (${usuario}): ${json.error}`,
        502,
        json.code,
      ));
    }
    if (!json.data.roles?.includes('supervisor')) {
      throw recordarRechazo(clave, new MensajerosError(`El usuario ${usuario} no tiene el rol supervisor.`, 502, 'PROHIBIDO'));
    }
    sesion = { clave, token: json.data.token, exp: json.data.exp };
    return sesion.token;
  })().finally(() => { loginEnCurso = null; });

  return loginEnCurso;
}

/** Ejecuta `peticion(token)`; si la sesión venció, entra de nuevo y repite una vez. */
async function conSesion(peticion) {
  for (let intento = 0; ; intento += 1) {
    const resultado = await peticion(await iniciarSesion());
    if (resultado.sesionVencida && intento === 0) {
      sesion = null;
      continue;
    }
    if (resultado.error) throw resultado.error;
    return resultado.data;
  }
}

const errorSupervision = (json) => ({
  sesionVencida: json.code === 'SESION',
  error: new MensajerosError(
    json.error || 'No se pudo completar la acción.',
    json.code === 'SESION' || json.code === 'PROHIBIDO' ? 502 : 400,
    json.code,
  ),
});

async function pedirSupervision(token, accion, datos) {
  const json = await leerJson(await llamar(`/api/sup/${accion}`, { body: { ...datos, token } }));
  return json.ok ? { data: json.data } : errorSupervision(json);
}

async function pedirFoto(token, id) {
  const res = await llamar(`/api/sup/foto?id=${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const tipo = res.headers.get('content-type') || '';
  if (!res.ok || tipo.includes('application/json')) return errorSupervision(await leerJson(res));
  return { data: { tipo, contenido: Buffer.from(await res.arrayBuffer()) } };
}

/** Panel de admin: usa el usuario de supervisión del .env */
export function supervisar(accion, datos = {}) {
  return conSesion((token) => pedirSupervision(token, accion, datos));
}

export function obtenerFoto(id) {
  return conSesion((token) => pedirFoto(token, id));
}

/* ---------- Portal de logística: cada persona entra con su propio usuario y PIN ---------- */

/** Resultado de una petición con la sesión de una persona: si venció, el portal le pide entrar de nuevo */
const conSesionPropia = async (peticion) => {
  const r = await peticion;
  if (r.error) throw r.error;
  return r.data;
};

export async function iniciarSesionUsuario(usuario, pin) {
  const json = await leerJson(await llamar('/api/login', {
    body: { usuario: String(usuario || '').trim().toLowerCase(), pin: String(pin || '').trim() },
    timeout: 30000,
  }));
  if (!json.ok) {
    const bloqueado = json.code === 'BLOQUEADO';
    throw new MensajerosError(
      json.error || 'Usuario o PIN incorrectos.',
      bloqueado ? 423 : json.code === 'CREDENCIALES' ? 401 : 400,
      json.code || 'CREDENCIALES',
    );
  }
  return json.data; // { token, exp, usuario, nombre, rol, roles }
}

export const supervisarComo = (token, accion, datos = {}) => conSesionPropia(pedirSupervision(token, accion, datos));

/** Clave pública (VAPID) de los avisos de la app: con ella el celular se suscribe */
export async function clavePublicaAvisos() {
  const json = await leerJson(await llamar('/api/push/vapid', { method: 'GET', timeout: 20000 }));
  const clave = json.ok && json.data?.publicKey;
  if (!clave) throw new MensajerosError('La app de mensajeros no entregó la clave de avisos.', 502, 'RESPUESTA');
  return clave;
}

/**
 * Mensajero: su lista del día y sus envíos (recolectar, entregar, comprobante).
 * La app solo deja ver y completar lo asignado al mensajero de la sesión.
 */
export async function mensajeroComo(token, accion, datos = {}) {
  const json = await leerJson(await llamar(`/api/${accion}`, {
    body: { ...datos, token },
    timeout: accion === 'enviar' ? 100000 : 60000,
  }));
  if (json.ok) return json.data;
  const err = new MensajerosError(
    json.error || 'No se pudo completar la acción.',
    json.code === 'PROHIBIDO' ? 403 : json.code === 'INTERNO' ? 502 : 400,
    json.code || 'DATOS',
  );
  // La cola del celular usa esto para saber si debe reintentar o mostrar el error
  err.retry = Boolean(json.retry);
  throw err;
}
export const obtenerFotoComo = (token, id) => conSesionPropia(pedirFoto(token, id));
