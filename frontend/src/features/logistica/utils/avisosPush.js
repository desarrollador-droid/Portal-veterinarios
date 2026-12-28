import { logisticaApi } from '../services/logisticaApi.js';

/**
 * Avisos al celular del mensajero (Web Push). La app de mensajeros los envía cuando Logística le
 * programa una recogida; el portal solo registra el celular para recibirlos.
 * Nunca se pide permiso al cargar: solo cuando la persona toca «Activar avisos».
 */
export const MENSAJE_SW = 'vetlab-avisos';

const soportaPush = () => typeof window !== 'undefined'
  && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const esIOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
export const estaInstalada = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);

const b64uABytes = (s) => {
  let t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (t.length % 4) t += '=';
  return Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
};

let registro = null;
async function registrarSW() {
  if (!registro) registro = navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  try {
    return await registro;
  } catch (err) {
    registro = null;
    throw err;
  }
}

/** 'si' | 'no' | 'bloqueado' | 'ios' (falta instalar en iPhone) | 'nosoportado' */
export async function estadoAvisos() {
  if (!soportaPush()) return esIOS() && !estaInstalada() ? 'ios' : 'nosoportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  if (Notification.permission !== 'granted') return 'no';
  try {
    const reg = await registrarSW();
    return (await reg.pushManager.getSubscription()) ? 'si' : 'no';
  } catch (_) {
    return 'no';
  }
}

/** Con permiso ya dado: crea (o renueva) la suscripción y la asocia al mensajero de la sesión. */
export async function sincronizarAvisos() {
  if (!soportaPush() || Notification.permission !== 'granted') return false;
  const reg = await registrarSW();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const clave = await logisticaApi.clavePush();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uABytes(clave) });
  }
  await logisticaApi.suscribirPush(sub.toJSON());
  return true;
}

/** Solo desde el botón «Activar avisos» */
export async function activarAvisos() {
  if (!soportaPush()) throw new Error(esIOS() ? 'En iPhone primero instala el portal en la pantalla de inicio.' : 'Este navegador no permite avisos.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    throw new Error(permiso === 'denied' ? 'Los avisos quedaron bloqueados en el navegador.' : 'No se activaron los avisos.');
  }
  await sincronizarAvisos();
}

/** Al cerrar sesión: este celular deja de recibir los avisos de este mensajero */
export async function cancelarAvisos() {
  if (!soportaPush()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await logisticaApi.cancelarPush(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
  } catch (_) {
    // Sin señal: la app borra la suscripción sola cuando el aviso deje de llegar
  }
}

/** Escucha los avisos que llegan con el portal abierto (o al tocar la notificación) */
export function escucharAvisos(fn) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const onMsg = (ev) => { if (ev.data?.origen === MENSAJE_SW) fn(ev.data); };
  navigator.serviceWorker.addEventListener('message', onMsg);
  return () => navigator.serviceWorker.removeEventListener('message', onMsg);
}
