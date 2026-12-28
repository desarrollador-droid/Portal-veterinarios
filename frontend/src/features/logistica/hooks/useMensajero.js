import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { logisticaApi } from '../services/logisticaApi.js';
import { cargarEnvios, guardarEnvio, borrarEnvio, nuevoId, hoyLocal, blobABase64 } from '../utils/colaEnvios.js';

const MAX_INTENTOS = 10;
const REVISAR_COLA_MS = 30000;
const REFRESCO_SUAVE_MS = 15000;

const claveLista = (usuario) => `vetlab_men_lista_${usuario}`;

const leerListaGuardada = (usuario) => {
  try { return JSON.parse(localStorage.getItem(claveLista(usuario)) || 'null'); } catch (_) { return null; }
};

/**
 * Estado del mensajero: su lista del día (guardada para verla sin señal) y la cola de envíos.
 * Lo que está en la cola se oculta de la lista para no registrarlo dos veces.
 */
export function useMensajero(usuario, onNotify) {
  const [lista, setLista] = useState(() => leerListaGuardada(usuario)); // { at, data }
  const [cola, setCola] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [enLinea, setEnLinea] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const procesando = useRef(false);
  const colaRef = useRef([]);
  const ultimaCarga = useRef(0);
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;

  const ponerCola = (items) => { colaRef.current = items; setCola(items); };
  const actualizarItem = async (item) => {
    await guardarEnvio(item);
    ponerCola(colaRef.current.map((i) => (i.id === item.id ? item : i)));
  };

  const cargarLista = useCallback(async ({ silencioso = false } = {}) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    setCargando(true);
    try {
      const data = await logisticaApi.lista();
      const nueva = { at: new Date().toISOString(), data };
      setLista(nueva);
      setError('');
      ultimaCarga.current = Date.now();
      try { localStorage.setItem(claveLista(usuario), JSON.stringify(nueva)); } catch (_) { /* almacenamiento lleno */ }
      return data;
    } catch (err) {
      if (err.status === 401) return null; // la app vuelve al ingreso
      setError(err.message);
      if (!silencioso) notifyRef.current?.(err.message, 'error');
      return null;
    } finally {
      setCargando(false);
    }
  }, [usuario]);

  const procesarCola = useCallback(async () => {
    if (procesando.current) return;
    procesando.current = true;
    let huboEnvios = false;
    try {
      for (const original of colaRef.current.filter((i) => i.estado === 'cola')) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        let item = { ...original, estado: 'enviando' };
        await actualizarItem(item);
        try {
          const foto = item.foto
            ? { base64: await blobABase64(item.foto), mime: 'image/jpeg', nombre: `${item.tarea}_${item.instancia}.jpg`.slice(0, 80) }
            : null;
          await logisticaApi.enviar({
            envioId: item.id,
            tarea: item.tarea,
            instancia: item.instancia,
            datos: item.datos,
            horaDispositivo: item.hora,
            foto,
          });
          item = { ...item, estado: 'enviado', error: '', intentos: item.intentos + 1 };
          huboEnvios = true;
        } catch (err) {
          const intentos = item.intentos + 1;
          if (err.status === 401) {
            // Sesión vencida: el envío sigue guardado y sale al volver a entrar
            await actualizarItem({ ...item, estado: 'cola', intentos: item.intentos });
            break;
          }
          if (err.retry && intentos < MAX_INTENTOS) item = { ...item, estado: 'cola', error: err.message, intentos };
          else item = { ...item, estado: 'error', error: err.message || 'No se pudo enviar', intentos };
        }
        await actualizarItem(item);
        if (item.estado === 'cola') break; // sin conexión: se intenta en el siguiente ciclo
      }
    } finally {
      procesando.current = false;
    }
    if (huboEnvios) cargarLista({ silencioso: true });
  }, [cargarLista]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Guarda un envío en el celular y lo intenta mandar de una vez */
  const encolar = useCallback(async ({ tarea, instancia, datos, foto, etiqueta }) => {
    const item = {
      id: nuevoId(),
      usuario,
      tarea,
      instancia,
      datos: datos || {},
      foto: foto || null,
      etiqueta,
      estado: 'cola',
      error: '',
      intentos: 0,
      ts: Date.now(),
      dia: hoyLocal(),
      hora: new Date().toISOString(),
    };
    await guardarEnvio(item);
    ponerCola([...colaRef.current, item]);
    procesarCola();
  }, [usuario, procesarCola]);

  const reintentar = useCallback(async (id) => {
    const item = colaRef.current.find((i) => i.id === id);
    if (!item) return;
    await actualizarItem({ ...item, estado: 'cola', error: '', intentos: 0 });
    procesarCola();
  }, [procesarCola]); // eslint-disable-line react-hooks/exhaustive-deps

  const descartar = useCallback(async (id) => {
    await borrarEnvio(id);
    ponerCola(colaRef.current.filter((i) => i.id !== id));
  }, []);

  // Arranque: cola guardada + lista; luego revisión periódica, al volver la señal y al volver a la app
  useEffect(() => {
    let vigente = true;
    cargarEnvios(usuario)
      .then((items) => {
        if (!vigente) return;
        // Un envío que quedó "enviando" (se cerró la app a mitad) vuelve a la cola: el id evita duplicados
        const arreglados = items.map((i) => (i.estado === 'enviando' ? { ...i, estado: 'cola' } : i));
        ponerCola(arreglados);
        procesarCola();
      })
      .catch((err) => notifyRef.current?.(err.message, 'error'));
    cargarLista({ silencioso: true });

    const alVolverSenal = () => { setEnLinea(true); procesarCola(); cargarLista({ silencioso: true }); };
    const alPerderSenal = () => setEnLinea(false);
    const alVolverApp = () => {
      if (document.visibilityState === 'visible' && Date.now() - ultimaCarga.current > REFRESCO_SUAVE_MS) {
        cargarLista({ silencioso: true });
        procesarCola();
      }
    };
    const t = setInterval(() => procesarCola(), REVISAR_COLA_MS);
    window.addEventListener('online', alVolverSenal);
    window.addEventListener('offline', alPerderSenal);
    document.addEventListener('visibilitychange', alVolverApp);
    return () => {
      vigente = false;
      clearInterval(t);
      window.removeEventListener('online', alVolverSenal);
      window.removeEventListener('offline', alPerderSenal);
      document.removeEventListener('visibilitychange', alVolverApp);
    };
  }, [usuario, cargarLista, procesarCola]);

  const { porRecoger, porEntregar, porConsignar, yaRecogidas } = useMemo(() => {
    const ocupadas = new Set(cola.filter((i) => i.estado !== 'error').map((i) => `${i.tarea}:${i.instancia}`));
    const enCola = (tarea, instancia) => ocupadas.has(`${tarea}:${instancia}`);
    const items = lista?.data?.items || [];
    return {
      porRecoger: items.filter((i) => i.tipo === 'recoger' && !enCola('recolectar', i.instancia)),
      porEntregar: items.filter((i) => i.tipo === 'entregar' && !enCola('entregar', i.instancia)),
      porConsignar: items.filter((i) => i.tipo === 'consignar' && !enCola('comprobante', i.instanciaConciliacion || i.instancia)),
      // Para el mapa: lo recogido hoy (ya entregable o recién enviado)
      yaRecogidas: [
        ...items.filter((i) => i.tipo === 'entregar'),
        ...items.filter((i) => i.tipo === 'recoger' && enCola('recolectar', i.instancia)),
      ],
    };
  }, [lista, cola]);

  return {
    lista,
    cola,
    cargando,
    error,
    enLinea,
    porRecoger,
    porEntregar,
    porConsignar,
    yaRecogidas,
    pendientesEnvio: cola.filter((i) => i.estado === 'cola' || i.estado === 'enviando').length,
    conError: cola.filter((i) => i.estado === 'error').length,
    cargarLista,
    encolar,
    reintentar,
    descartar,
  };
}
