/**
 * Cola de envíos del mensajero, guardada en el celular (IndexedDB) con la foto incluida.
 * Si no hay señal, lo registrado queda guardado y sale solo al volver la conexión.
 * Cada envío lleva un id único: la app de mensajeros no lo registra dos veces aunque se reintente.
 */
const DB_NOMBRE = 'vetlab-logistica';
const STORE = 'cola';
const DIAS_CONSERVAR_ENVIADOS = 3;

let dbPromesa = null;

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Este navegador no permite guardar envíos sin señal.')); return; }
    const rq = indexedDB.open(DB_NOMBRE, 1);
    rq.onupgradeneeded = () => {
      if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    rq.onsuccess = () => {
      const db = rq.result;
      db.onversionchange = () => { db.close(); dbPromesa = null; };
      db.onclose = () => { dbPromesa = null; };
      resolve(db);
    };
    rq.onerror = () => { dbPromesa = null; reject(rq.error || new Error('No se pudo abrir el almacenamiento del celular.')); };
    rq.onblocked = () => { dbPromesa = null; reject(new Error('El almacenamiento del celular está ocupado. Cierra otras pestañas del portal.')); };
  });
  return dbPromesa;
}

async function transaccion(modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, modo);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error || new Error('Error guardando en el celular.'));
    t.onabort = () => reject(t.error || new Error('Error guardando en el celular.'));
  });
}

export const guardarEnvio = (item) => transaccion('readwrite', (s) => s.put(item));
export const borrarEnvio = (id) => transaccion('readwrite', (s) => s.delete(id));

/** Envíos de este mensajero; borra los enviados hace más de unos días */
export async function cargarEnvios(usuario) {
  const todos = (await transaccion('readonly', (s) => s.getAll())) || [];
  const limite = Date.now() - DIAS_CONSERVAR_ENVIADOS * 86400000;
  const viejos = todos.filter((i) => i.estado === 'enviado' && i.ts < limite);
  await Promise.all(viejos.map((i) => borrarEnvio(i.id).catch(() => {})));
  return todos.filter((i) => i.usuario === usuario && !viejos.includes(i)).sort((a, b) => a.ts - b.ts);
}

export const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------------- Fotos ---------------- */

const MAX_PX = 1920;
const CALIDAD = 0.82;
const MAX_BYTES = 450 * 1024;

/** Reduce la foto de la cámara a JPEG de máximo ~450 KB, igual que la app de mensajeros */
export function comprimirFoto(file) {
  const aBlob = (canvas, calidad) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo procesar la foto'))), 'image/jpeg', calidad));
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const k = Math.min(1, MAX_PX / Math.max(img.width, img.height));
        let w = Math.max(1, Math.round(img.width * k));
        let h = Math.max(1, Math.round(img.height * k));
        const canvas = document.createElement('canvas');
        let calidad = CALIDAD;
        let blob = null;
        for (let i = 0; i < 8; i += 1) {
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          blob = await aBlob(canvas, calidad);
          if (blob.size <= MAX_BYTES) break;
          if (calidad > 0.44) calidad = Math.max(0.42, Number((calidad - 0.1).toFixed(2)));
          else { w = Math.max(640, Math.round(w * 0.85)); h = Math.max(640, Math.round(h * 0.85)); }
        }
        resolve(blob);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto. Intenta tomarla de nuevo.')); };
    img.src = url;
  });
}

export const blobABase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = () => reject(r.error || new Error('No se pudo leer la foto guardada.'));
  r.readAsDataURL(blob);
});
