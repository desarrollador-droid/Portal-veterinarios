import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resultsApi } from '../services/resultsApi.js';

const REFRESH_MS = 5 * 60 * 1000;

/**
 * Resultados emitidos por el laboratorio para la veterinaria activa, con el conteo de nuevos
 * (emitidos que este usuario aún no ha abierto). Se actualiza cada 5 minutos y al volver a la pestaña.
 */
export function useResultadosLaboratorio(nit) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [seenVersion, setSeenVersion] = useState(0);
  const lastLoadRef = useRef(0);

  const reload = useCallback(async (force = false) => {
    if (!nit || !resultsApi.isAvailable()) return;
    setLoading(true);
    try {
      const res = await resultsApi.getResultados(nit, { force });
      if (resultsApi.initSeen(nit, res.informes || [])) setSeenVersion((v) => v + 1);
      setData(res);
      setError('');
      lastLoadRef.current = Date.now();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [nit]);

  useEffect(() => {
    reload();
    const interval = setInterval(() => reload(), REFRESH_MS);
    const onFocus = () => { if (Date.now() - lastLoadRef.current > 60 * 1000) reload(); };
    const onSeen = () => setSeenVersion((v) => v + 1);
    window.addEventListener('focus', onFocus);
    window.addEventListener('vetlab:resultados-vistos', onSeen);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('vetlab:resultados-vistos', onSeen);
    };
  }, [reload]);

  const seen = useMemo(() => (nit ? resultsApi.getSeen(nit) : new Set()), [nit, seenVersion, data]);
  const informes = data?.informes || [];
  const newCount = informes.filter((i) => !seen.has(resultsApi.keyOf(i))).length;

  const markSeen = useCallback((informe) => resultsApi.markSeen(nit, informe), [nit]);
  const isNew = useCallback((informe) => !seen.has(resultsApi.keyOf(informe)), [seen]);

  return { data, informes, loading, error, reload, newCount, isNew, markSeen, available: resultsApi.isAvailable() };
}

export default useResultadosLaboratorio;
