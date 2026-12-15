import express from 'express';
import { clinicController } from '../controllers/clinicController.js';
import { requireSession, requireOwnClinic, requirePermission } from '../middlewares/sessionAuth.js';
import { sanitizeClinic, sanitizeVet } from '../utils/sanitize.js';

const router = express.Router();

/**
 * Ninguna respuesta de este router lleva contraseñas, PIN ni el código del QR.
 * (El código del QR solo sale por /:id/intake-code, que exige sesión de la propia veterinaria.)
 */
const isClinicLike = (o) => o && typeof o === 'object' && !Array.isArray(o) && ('veterinariosAsociados' in o || 'nombreVeterinaria' in o || 'nombreMedico' in o);
router.use((req, res, next) => {
  // La búsqueda pública ya responde solo datos mínimos (sin indicar si la cuenta tiene contraseña)
  if (req.path.startsWith('/public/')) return next();
  const json = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === 'object') {
      const out = { ...body };
      const clean = (c) => (isClinicLike(c) ? sanitizeClinic(c) : c);
      if (Array.isArray(out.data)) out.data = out.data.map(clean);
      else if (isClinicLike(out.data)) out.data = sanitizeClinic(out.data);
      else if (out.data && typeof out.data === 'object') {
        out.data = { ...out.data };
        if (out.data.clinic) out.data.clinic = clean(out.data.clinic);
        if (Array.isArray(out.data.clinics)) out.data.clinics = out.data.clinics.map(clean);
      }
      if (out.vet && typeof out.vet === 'object') out.vet = sanitizeVet(out.vet);
      return json(out);
    }
    return json(body);
  };
  next();
});

/** Límite simple por IP para las rutas públicas (evita recorrer NIT por fuerza bruta) */
const publicLimiter = (max, windowMs) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' });
    }
    return next();
  };
};

// --- Rutas públicas (sin sesión) ---
// Busca una veterinaria por NIT exacto para el autorregistro del médico: solo nombre, ciudad y sedes
router.get('/public/lookup', publicLimiter(40, 10 * 60 * 1000), clinicController.publicLookup);
// Registro de una veterinaria o médico independiente nuevo
router.post('/', publicLimiter(10, 60 * 60 * 1000), clinicController.registerPublic);
// Autorregistro de un médico asociado: queda pendiente de que la veterinaria le dé permisos
router.post('/:id/veterinarians/registro', publicLimiter(10, 60 * 60 * 1000), clinicController.selfRegisterVeterinarian);

// --- Desde aquí todo exige la sesión de la propia veterinaria ---
router.use(requireSession);

const own = requireOwnClinic();
const manage = requirePermission('gestionar_equipo');
const block = requirePermission('bloquear_usuarios', 'gestionar_equipo');

const forbidden = (res, message) => res.status(403).json({ success: false, code: 'PERMISSION_DENIED', message });

/**
 * Reglas sobre el médico de /:vetId cuando quien actúa es otro médico (no la cuenta de la veterinaria):
 * - nadie cambia sus propios permisos, rol, sedes ni estado (su ficha básica sí puede editarla);
 * - solo un director puede modificar a otro director o nombrar directores;
 * - sin permiso de bloqueo, la edición no puede cambiar el estado del médico.
 */
const DIRECTOR = 'director_medico';
const guardVetTarget = ({ selfAllowed = false } = {}) => (req, res, next) => {
  const { auth } = req;
  if (auth.isOwner) return next();
  const actorIsDirector = auth.vet?.rol === DIRECTOR;
  const target = (auth.clinic.veterinariosAsociados || []).find((v) => String(v.id) === String(req.params.vetId));
  if (!target) return res.status(404).json({ success: false, message: 'Veterinario asociado no encontrado' });

  const isSelf = String(target.id) === String(auth.vetId);
  if (isSelf && !selfAllowed) return forbidden(res, 'No puedes cambiar tus propios permisos, rol, sedes ni estado.');
  if (target.rol === DIRECTOR && !actorIsDirector && !isSelf) return forbidden(res, 'Solo un director médico puede modificar a otro director.');
  if (req.body?.rol === DIRECTOR && !actorIsDirector) return forbidden(res, 'Solo un director médico puede asignar el rol de director.');

  if (isSelf && req.body && typeof req.body === 'object') {
    // En su propia ficha no puede tocar lo que define su acceso
    ['rol', 'rolNombre', 'permisos', 'estado', 'bloqueadoPorAdmin', 'motivoBloqueo', 'fechaBloqueo', 'accesoPendiente', 'esDirector', 'tipoAsignacion', 'sedeId', 'sedeNombre', 'sedesRotativas', 'sedesRotativasNombres', 'diasRotacion']
      .forEach((k) => delete req.body[k]);
  } else if (req.body && typeof req.body === 'object' && !auth.permisos.bloquear_usuarios) {
    ['estado', 'bloqueadoPorAdmin', 'motivoBloqueo', 'fechaBloqueo'].forEach((k) => delete req.body[k]);
  }
  return next();
};

/** Al crear un médico, solo un director (o la veterinaria) puede crearlo como director */
const guardNewVetRole = (req, res, next) => {
  if (req.auth.isOwner || req.auth.vet?.rol === DIRECTOR) return next();
  if (req.body?.rol === DIRECTOR || req.body?.esDirector) return forbidden(res, 'Solo un director médico puede asignar el rol de director.');
  return next();
};

// Cualquier miembro del equipo puede ver los datos de su veterinaria
router.get('/', clinicController.getOwn);
router.get('/active', clinicController.getOwn);
router.get('/sync-kea', clinicController.syncKea);
router.get('/:id', own, clinicController.getById);
router.post('/active/:id', own, clinicController.getById);
router.put('/:id', own, manage, clinicController.update);

// Código del QR de pre-registro de tutores (consultar / regenerar)
router.get('/:id/intake-code', own, requirePermission('crear_pacientes'), clinicController.getIntakeCode);
router.post('/:id/intake-code/regenerate', own, manage, clinicController.regenerateIntakeCode);

// Rutas de Sedes
router.post('/:id/sedes', own, manage, clinicController.addSede);
router.put('/:id/sedes/:sedeId', own, manage, clinicController.updateSede);
router.delete('/:id/sedes/:sedeId', own, manage, clinicController.deleteSede);

// Rutas de Veterinarios Asociados
router.get('/:id/veterinarians/sync-kea', own, clinicController.syncVeterinarians);
router.post('/:id/veterinarians', own, manage, guardNewVetRole, clinicController.addVeterinarian);
// Cada médico puede actualizar su propia ficha (correo, teléfono...) aunque no administre el equipo
const manageOrSelf = (req, res, next) => (String(req.params.vetId) === String(req.auth.vetId) ? next() : manage(req, res, next));
router.put('/:id/veterinarians/:vetId', own, manageOrSelf, guardVetTarget({ selfAllowed: true }), clinicController.updateVeterinarian);
router.patch('/:id/veterinarians/:vetId/toggle-status', own, block, guardVetTarget(), clinicController.toggleVeterinarianStatus);
router.patch('/:id/veterinarians/:vetId/block', own, block, guardVetTarget(), clinicController.blockVeterinarian);
router.patch('/:id/veterinarians/:vetId/unblock', own, block, guardVetTarget(), clinicController.unblockVeterinarian);
router.put('/:id/veterinarians/:vetId/permissions', own, manage, guardVetTarget(), clinicController.updateVeterinarianPermissions);
router.put('/:id/veterinarians/:vetId/sedes', own, manage, guardVetTarget(), clinicController.assignVeterinarianSedes);
router.delete('/:id/veterinarians/:vetId', own, manage, guardVetTarget(), clinicController.deleteVeterinarian);

export default router;
