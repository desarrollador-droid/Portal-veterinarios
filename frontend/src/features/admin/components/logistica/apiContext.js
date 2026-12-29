import { createContext, useContext } from 'react';
import { adminApi } from '../../services/adminApi.js';

/**
 * Cliente de Logística que usan las vistas compartidas (tablero, fotos, rutas).
 * Por defecto el del panel de admin; el portal de logística da el suyo, con la sesión del supervisor.
 */
export const LogisticaApiContext = createContext({
  logistica: (accion, data) => adminApi.logistica(accion, data),
  logisticaFoto: (id) => adminApi.logisticaFoto(id),
  coherencia: (force) => adminApi.coherencia(force),
});

export const useLogisticaApi = () => useContext(LogisticaApiContext);
