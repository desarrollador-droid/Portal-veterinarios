// Función serverless de Vercel: sirve el backend Express bajo /api/* (mismo dominio que el frontend).
// Los tokens de Kea se leen de las variables de entorno del proyecto en Vercel; nunca llegan al navegador.
import app, { syncInicialKea } from '../backend/src/app.js';

// En Vercel no hay app.listen(): la sincronización inicial con Kea se hace una vez por instancia,
// antes de atender la primera petición (igual que hace server.js al arrancar en local).
let syncInicial = null;

export default async function handler(req, res) {
  if (!syncInicial) syncInicial = syncInicialKea();
  await syncInicial;
  return app(req, res);
}
