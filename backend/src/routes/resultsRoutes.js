import { Router } from 'express';
import { adminService } from '../services/adminService.js';
import { requireSession, requirePermission } from '../middlewares/sessionAuth.js';

/**
 * Resultados qPCR emitidos para el portal del mÃ©dico veterinario (tabla RESULTADO_AGENTE de Kea).
 * Solo se entregan los de la veterinaria de la sesión.
 */
const router = Router();

router.get('/', requireSession, requirePermission('ver_resultados'), async (req, res) => {
  try {
    const data = await adminService.getResultadosVeterinaria({ nit: req.auth.nit, force: req.query.force });
    res.json({ success: true, data });
  } catch (error) {
    console.error('[Resultados API]', error.message);
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    res.status(status).json({ success: false, message: error.message || 'No fue posible consultar los resultados.' });
  }
});

export default router;
