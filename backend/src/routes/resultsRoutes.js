import { Router } from 'express';
import { adminService } from '../services/adminService.js';

/**
 * Resultados qPCR emitidos para el portal del médico veterinario (tabla RESULTADO_AGENTE de Kea).
 * Igual que las rutas de pacientes, la veterinaria se identifica por su NIT.
 */
const router = Router();

router.get('/', async (req, res) => {
  try {
    const data = await adminService.getResultadosVeterinaria({ nit: req.query.nit, force: req.query.force });
    res.json({ success: true, data });
  } catch (error) {
    console.error('[Resultados API]', error.message);
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    res.status(status).json({ success: false, message: error.message || 'No fue posible consultar los resultados.' });
  }
});

export default router;
