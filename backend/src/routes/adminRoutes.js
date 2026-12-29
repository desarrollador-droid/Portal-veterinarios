import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { requireAdmin, requireMainAdmin } from '../middlewares/adminAuth.js';
import { requireStaffAccess } from '../middlewares/staffAccess.js';
import mensajerosRoutes from './mensajerosRoutes.js';

const router = Router();

// Público: inicio de sesión del administrador de plataforma
router.post('/login', adminController.login);
router.post('/login/verify', adminController.verifyLoginCode);
router.post('/login/resend', adminController.resendLoginCode);

// Público: recuperación de la contraseña de administrador (código por correo/SMS)
router.get('/password-reset/status', adminController.passwordResetStatus);
router.post('/password-reset/request', adminController.requestPasswordReset);
router.post('/password-reset/confirm', adminController.confirmPasswordReset);

// Todo lo demás exige token de administrador o de personal interno (este, solo en los módulos de su rol)
router.use(requireAdmin);
router.use(requireStaffAccess);

router.get('/me', adminController.me);

router.put('/me/password', adminController.changeOwnPassword);

// Usuarios internos de OSD: cuentas, permisos, bloqueo y contraseñas (solo administrador principal)
router.get('/internal-users/catalog', requireMainAdmin, adminController.staffCatalog);
router.get('/internal-users', requireMainAdmin, adminController.listInternalUsers);
router.post('/internal-users', requireMainAdmin, adminController.createInternalUser);
router.put('/internal-users/:id', requireMainAdmin, adminController.updateInternalUser);
router.patch('/internal-users/:id/status', requireMainAdmin, adminController.setInternalUserStatus);
router.put('/internal-users/:id/password', requireMainAdmin, adminController.setInternalUserPassword);
router.get('/catalog', adminController.catalog);
router.get('/overview', adminController.overview);
router.get('/analytics', adminController.analytics);

router.get('/clinics', adminController.getClinics);
// Antes de /clinics/:id para que "sync" no se tome como un id
router.get('/clinics/sync', adminController.getClinicsSyncStatus);
router.post('/clinics/sync', adminController.syncClinics);
router.delete('/clinics/orphans', adminController.purgeOrphanClinics);
router.get('/clinics/:id', adminController.getClinicDetail);
router.put('/clinics/:id', adminController.updateClinic);
router.patch('/clinics/:id/status', adminController.setClinicStatus);
router.put('/clinics/:id/access', adminController.setClinicAccess);

router.get('/veterinarians', adminController.getVeterinarians);
router.patch('/veterinarians', adminController.updateVeterinarian);

router.get('/patients', adminController.getPatients);

router.get('/solicitudes', adminController.getSolicitudes);
router.patch('/solicitudes/:keaId/estado', adminController.updateSolicitudEstado);

router.get('/qpcr-profiles', adminController.getQpcrProfiles);

router.get('/resultados', adminController.getResultados);

// App de mensajeros: usuarios y Logística
router.use('/mensajeros', mensajerosRoutes);

export default router;
