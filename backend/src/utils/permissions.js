/**
 * Catálogo único de permisos del portal veterinario y permisos de cada rol.
 *
 * - La cuenta de la veterinaria (sesión sin médico) es la administradora: tiene todos los permisos.
 * - Un médico asociado tiene los permisos que le asignó su veterinaria. Si nunca se le asignaron
 *   (médicos traídos de Kea o registros antiguos), recibe los de su rol.
 * - Un asociado pendiente de aprobación no tiene ninguno.
 *
 * El mismo catálogo está en frontend/src/features/dashboard/utils/permissions.js: si se cambia uno,
 * se cambia el otro.
 */

export const PERMISSION_IDS = [
  'solicitar_examenes', // qPCR
  'solicitar_clinicas', // catálogo de pruebas clínicas
  'solicitar_microbiota',
  'solicitar_control', // exámenes de control sobre agentes positivos
  'ver_resultados',
  'descargar_reportes',
  'crear_pacientes', // incluye el QR de pre-registro de tutores
  'editar_pacientes',
  'registrar_consultas',
  'acceso_todas_sedes',
  'ver_trazabilidad', // seguimiento de muestras
  'gestionar_equipo', // datos de la veterinaria, sedes, médicos, roles y permisos
  'bloquear_usuarios', // bloquear, desbloquear, activar o desactivar médicos
];

const ALL = Object.fromEntries(PERMISSION_IDS.map((p) => [p, true]));
const only = (list) => Object.fromEntries(PERMISSION_IDS.map((p) => [p, list.includes(p)]));

const SOLICITAR = ['solicitar_examenes', 'solicitar_clinicas', 'solicitar_microbiota', 'solicitar_control'];

export const ROLE_PERMISSIONS = {
  director_medico: ALL,
  veterinario_especialista: only([...SOLICITAR, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'editar_pacientes', 'registrar_consultas', 'ver_trazabilidad']),
  veterinario_rotativo: only([...SOLICITAR, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'editar_pacientes', 'registrar_consultas', 'acceso_todas_sedes', 'ver_trazabilidad']),
  veterinario_planta: only([...SOLICITAR, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'registrar_consultas', 'ver_trazabilidad']),
  asistente: only(['crear_pacientes', 'ver_resultados']),
};

export const rolePermissions = (rol) => ({ ...(ROLE_PERMISSIONS[rol] || ROLE_PERMISSIONS.veterinario_planta) });

/**
 * Deja solo permisos del catálogo, en formato { permiso: true/false }.
 * Devuelve null si no trae ninguno del catálogo: así quedaron los médicos sin permisos asignados y los
 * guardados con los nombres antiguos (crearPacientes, gestionarSedes...), que eran el preset de su rol.
 */
export function normalizePermissions(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const entries = Array.isArray(raw) ? raw.map((k) => [k, true]) : Object.entries(raw);
  if (!entries.some(([k]) => PERMISSION_IDS.includes(k))) return null;
  const out = Object.fromEntries(PERMISSION_IDS.map((p) => [p, false]));
  for (const [k, v] of entries) if (PERMISSION_IDS.includes(k)) out[k] = Boolean(v);
  return out;
}

/** Permisos con los que trabaja la sesión: null = cuenta de la veterinaria (todos) */
export function effectivePermissions(vet) {
  if (!vet) return { ...ALL };
  if (vet.accesoPendiente === true) return only([]);
  // El director médico es el administrador principal dentro del equipo
  if (vet.rol === 'director_medico') return { ...ALL };
  return normalizePermissions(vet.permisos) || rolePermissions(vet.rol);
}

export const hasPermission = (perms, id) => Boolean(perms && perms[id]);

/** Permiso que exige una solicitud de examen según su tipo */
export function examPermissionFor(body = {}) {
  if (String(body.examType || '').toLowerCase() === 'control') return 'solicitar_control';
  let cat = String(body.requestCategory || '').toLowerCase().trim();
  if (!cat) {
    const category = String(body.category || '').toLowerCase();
    if (Array.isArray(body.selectedClinicalExams) && body.selectedClinicalExams.length > 0) cat = 'clinicas';
    else if (body.microbiotaSubtype || category.includes('microbiota')) cat = 'microbiota';
    else if (category.includes('portafolio') || category === 'clinicas') cat = 'clinicas';
  }
  if (cat === 'clinicas') return 'solicitar_clinicas';
  if (cat === 'microbiota') return 'solicitar_microbiota';
  return 'solicitar_examenes';
}

export const PERMISSION_LABELS = {
  solicitar_examenes: 'solicitar exámenes qPCR',
  solicitar_clinicas: 'solicitar pruebas del catálogo clínico',
  solicitar_microbiota: 'solicitar microbiota',
  solicitar_control: 'solicitar exámenes de control',
  ver_resultados: 'ver resultados',
  descargar_reportes: 'descargar informes',
  crear_pacientes: 'registrar pacientes',
  editar_pacientes: 'editar fichas de pacientes',
  registrar_consultas: 'registrar consultas',
  acceso_todas_sedes: 'ver todas las sedes',
  ver_trazabilidad: 'hacer seguimiento de muestras',
  gestionar_equipo: 'administrar la veterinaria y su equipo',
  bloquear_usuarios: 'bloquear o desactivar médicos',
};
