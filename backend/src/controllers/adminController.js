import { adminService } from '../services/adminService.js';
import { clinicService } from '../services/clinicService.js';
import {
  isAdminConfigured,
  isIpLocked,
  registerFailedAttempt,
  clearFailedAttempts,
  verifyAdminCredentials,
  issueAdminToken,
  issueStaffToken,
  createOtpChallenge,
  refreshOtpChallenge,
  verifyOtpChallenge,
} from '../middlewares/adminAuth.js';
import { adminOtpService } from '../services/adminOtpService.js';
import { staffCatalog } from '../services/staffPermissionsService.js';
import { internalUserService } from '../services/internalUserService.js';
import { adminPasswordResetService } from '../services/adminPasswordResetService.js';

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
  async login(req, res) {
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
    let valid;
    try {
      valid = await verifyAdminCredentials(email, password);
    } catch (err) {
      return res.status(err.status || 503).json({ success: false, message: err.message });
    }
    if (!valid) {
      registerFailedAttempt(ip);
      return res.status(401).json({ success: false, message: 'Credenciales de administrador inválidas.' });
    }
    clearFailedAttempts(ip);

    // Paso 2: código por SMS y por correo al administrador
    if (adminOtpService.isEnabled()) {
      const { challengeId, code, expiresAt } = createOtpChallenge(email);
      try {
        const channels = await adminOtpService.deliver(code);
        return res.json({ success: true, data: { requires2fa: true, challengeId, channels, expiresAt } });
      } catch (err) {
        return res.status(502).json({ success: false, message: err.message });
      }
    }

    const { token, expiresAt } = issueAdminToken(email);
    return res.json({ success: true, data: { token, expiresAt, email: String(email).trim().toLowerCase() } });
  },

  verifyLoginCode(req, res) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (isIpLocked(ip)) {
      return res.status(429).json({
        success: false,
        message: 'Demasiados intentos fallidos. Espera 15 minutos antes de intentar de nuevo.',
      });
    }
    const { challengeId, code } = req.body || {};
    const result = verifyOtpChallenge(challengeId, code);
    if (!result.ok) {
      registerFailedAttempt(ip);
      const message = result.reason === 'expired'
        ? 'El código venció. Inicia sesión de nuevo para recibir otro.'
        : result.reason === 'too_many'
          ? 'Demasiados códigos incorrectos. Inicia sesión de nuevo.'
          : `Código incorrecto. Te quedan ${result.remaining} intento${result.remaining === 1 ? '' : 's'}.`;
      return res.status(401).json({ success: false, message, reason: result.reason });
    }
    clearFailedAttempts(ip);
    const { token, expiresAt } = issueAdminToken(result.email);
    return res.json({ success: true, data: { token, expiresAt, email: result.email } });
  },

  async resendLoginCode(req, res) {
    const { challengeId } = req.body || {};
    const result = refreshOtpChallenge(challengeId);
    if (result.error === 'expired') {
      return res.status(401).json({ success: false, message: 'La verificación venció. Inicia sesión de nuevo.', reason: 'expired' });
    }
    if (result.error === 'cooldown') {
      return res.status(429).json({ success: false, message: `Espera ${result.waitSeconds} s para pedir otro código.` });
    }
    try {
      const channels = await adminOtpService.deliver(result.code);
      return res.json({ success: true, data: { expiresAt: result.expiresAt, channels } });
    } catch (err) {
      return res.status(502).json({ success: false, message: err.message });
    }
  },

  // Recuperación de la contraseña de administrador (sin sesión)
  passwordResetStatus: handle(async () => adminPasswordResetService.getStatus()),
  requestPasswordReset: handle(async (req) => adminPasswordResetService.requestCode(
    req.body?.email,
    req.ip || req.socket?.remoteAddress || 'unknown',
  )),
  confirmPasswordReset: handle(async (req) => {
    const { email, code, newPassword } = req.body || {};
    const result = await adminPasswordResetService.confirmReset(email, code, newPassword);
    clearFailedAttempts(req.ip || req.socket?.remoteAddress || 'unknown');
    return result;
  }),

  me: handle(async (req) => (req.staff
    ? {
      role: 'staff',
      usuario: req.staff.usuario,
      nombre: req.staff.nombre,
      cargo: req.staff.cargo,
      modulos: req.staff.permisos,
      exp: req.staff.exp,
    }
    : { email: req.admin.sub, role: 'admin', exp: req.admin.exp })),

  // El personal cambia su propia contraseña (con la actual); cierra sus otras sesiones
  changeOwnPassword: handle(async (req) => {
    if (!req.staff) throw Object.assign(new Error('Usa la recuperación de contraseña de administrador.'), { status: 400 });
    const user = internalUserService.changeOwnPassword(req.staff.id, req.body?.actual, req.body?.nueva);
    const { token, expiresAt } = issueStaffToken(user.id);
    return { token, expiresAt };
  }, 400),

  // Usuarios internos (solo administrador principal)
  staffCatalog: handle(async () => staffCatalog()),
  listInternalUsers: handle(async () => internalUserService.list()),
  createInternalUser: handle(async (req) => internalUserService.create(req.body, req.admin.sub), 400),
  updateInternalUser: handle(async (req) => internalUserService.update(req.params.id, req.body, req.admin.sub), 400),
  setInternalUserStatus: handle(async (req) => internalUserService.setEstado(req.params.id, req.body, req.admin.sub), 400),
  setInternalUserPassword: handle(async (req) => internalUserService.setPassword(req.params.id, req.body?.password, req.admin.sub), 400),

  catalog: handle(async () => adminService.getPermissionsCatalog()),

  overview: handle(async () => adminService.getOverview()),

  analytics: handle(async (req) => adminService.getSolicitudesAnalytics(req.query)),

  getResultados: handle(async (req) => adminService.getResultados(req.query)),

  getClinics: handle(async (req) => adminService.getClinics(req.query)),

  // Sincronización completa con Kea: el POST la lanza (o se une a la que ya corre) y espera su resultado
  syncClinics: handle(async () => clinicService.syncAllFromKea({ reason: 'manual' })),
  getClinicsSyncStatus: handle(async () => clinicService.getSyncStatus()),
  // Borra las veterinarias huérfanas (NIT que ya no existe en Kea) sin médicos ni pacientes
  purgeOrphanClinics: handle(async () => adminService.purgeOrphanClinics()),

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
