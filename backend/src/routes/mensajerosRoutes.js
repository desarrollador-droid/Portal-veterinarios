/**
 * /api/admin/mensajeros/* — se monta dentro de adminRoutes, así que ya exige token de administrador.
 */
import { Router } from 'express';
import { administrarUsuarios, supervisar, obtenerFoto, MensajerosError } from '../services/mensajerosService.js';
import { bandejaCoherencia } from '../services/coherenciaService.js';

const ACCIONES_USUARIOS = ['estado', 'alta', 'rol', 'pin', 'desbloquear', 'desactivar', 'activar', 'registro'];
const ACCIONES_LOGISTICA = [
  'tablero', 'reasignar', 'quitar', 'historial', 'validar-foto',
  'rutas/optimizar', 'rutas/ubicacion', 'rutas/aplicar', 'rutas/fijar', 'rutas/pausar',
];

const responderError = (res, err) => {
  if (!(err instanceof MensajerosError)) console.error('[Mensajeros]', err.message);
  // Nunca 401: el panel lo interpretaría como sesión de administrador vencida
  res.status(err instanceof MensajerosError ? err.status : 500).json({
    success: false,
    code: err.code || 'INTERNO',
    message: err instanceof MensajerosError ? err.message : 'Error interno al hablar con la app de mensajeros.',
  });
};

const reenviar = (permitidas, ejecutar) => async (req, res) => {
  const accion = req.params[0];
  if (!permitidas.includes(accion)) return res.status(404).json({ success: false, message: 'Acción no encontrada.' });
  try {
    res.json({ success: true, data: await ejecutar(accion, req.body || {}) });
  } catch (err) {
    responderError(res, err);
  }
};

const router = Router();

router.post('/usuarios/*', reenviar(ACCIONES_USUARIOS, administrarUsuarios));
router.post('/logistica/*', reenviar(ACCIONES_LOGISTICA, supervisar));

// Validar coherencia de la solicitud (solo lectura en Kea)
router.get('/coherencia', async (req, res) => {
  try {
    res.json({ success: true, data: await bandejaCoherencia({ force: req.query.force === '1' }) });
  } catch (err) {
    console.error('[Coherencia]', err.message);
    res.status(502).json({ success: false, code: 'KEA', message: 'No se pudieron leer las solicitudes de Kea.' });
  }
});

router.get('/foto/:id', async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'Foto no válida.' });
  try {
    const { tipo, contenido } = await obtenerFoto(req.params.id);
    res.set({ 'Content-Type': tipo, 'Cache-Control': 'private, no-store' }).send(contenido);
  } catch (err) {
    responderError(res, err);
  }
});

export default router;
