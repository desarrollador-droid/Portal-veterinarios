import { adminService } from '../services/adminService.js';
import {
  isAdminConfigured,
  isIpLocked,
  registerFailedAttempt,
  clearFailedAttempts,
  verifyAdminCredentials,
  issueAdminToken,
} from '../middlewares/adminAuth.js';

const handle = (fn, status = 500) => async (req, res) => {
  try {
    const data = await fn(req, res);
    if (!res.headersSent) res.json({ success: true, data });
  } catch (error) {
    console.error('[Admin API]', error.message);
    if (!res.headersSent) {
      res.status(error.status && error.status >= 400 && error.status < 600 ? error.status : status).json({
        success: false,
        message: error.message || 'Error en la operación administrativa',
      });
    }
  }
};

export const adminController = {
  login(req, res) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!isAdminConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'El acceso de administrador no está configurado. Define ADMIN_EMAIL, ADMIN_PASSWORD y JWT_SECRET en backend/.env.',
      });
    }
    if (isIpLocked(ip)) {
      return res.status(429).json({
        success: false,
        message: 'Demasiados intentos fallidos. Espera 15 minutos antes de intentar de nuevo.',
      });
    }
    const { email, password } = req.body || {};
    if (!verifyAdminCredentials(email, password)) {
      registerFailedAttempt(ip);
      return res.status(401).json({ success: false, message: 'Credenciales de administrador inválidas.' });
    }
    clearFailedAttempts(ip);
    const { token, expiresAt } = issueAdminToken(email);
    return res.json({ success: true, data: { token, expiresAt, email: String(email).trim().toLowerCase() } });
  },

  me: handle(async (req) => ({ email: req.admin.sub, role: 'admin', exp: req.admin.exp })),

  catalog: handle(async () => adminService.getPermissionsCatalog()),

  overview: handle(async () => adminService.getOverview()),

  analytics: handle(async (req) => adminService.getSolicitudesAnalytics(req.query)),

  getClinics: handle(async (req) => adminService.getClinics(req.query)),

  getClinicDetail: handle(async (req) => {
    const detail = await adminService.getClinicDetail(req.params.id);
    if (!detail) {
      const err = new Error(`Veterinaria con ID '${req.params.id}' no encontrada`);
      err.status = 404;
      throw err;
    }
    return detail;
  }),

  updateClinic: handle(async (req) => adminService.updateClinic(req.params.id, req.body, req.admin.sub), 400),

  setClinicStatus: handle(async (req) => adminService.setClinicStatus(req.params.id, req.body, req.admin.sub), 400),

  setClinicAccess: handle(async (req) => adminService.setClinicAccess(req.params.id, req.body, req.admin.sub), 400),

  getVeterinarians: handle(async (req) => adminService.getVeterinarians(req.query)),

  updateVeterinarian: handle(async (req) => adminService.updateVeterinarian(req.body, req.admin.sub), 400),

  getPatients: handle(async (req) => adminService.getPatients(req.query)),

  getSolicitudes: handle(async (req) => adminService.getSolicitudes(req.query)),

  updateSolicitudEstado: handle(async (req) => adminService.updateSolicitudEstado(req.params.keaId, req.body?.estado), 400),

  getQpcrProfiles: handle(async (req) => adminService.getQpcrProfiles(req.query)),
};
