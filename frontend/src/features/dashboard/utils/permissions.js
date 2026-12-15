/**
 * Catálogo único de permisos del portal veterinario y permisos de cada rol.
 * Es copia de backend/src/utils/permissions.js: si se cambia uno, se cambia el otro.
 * El servidor es quien aplica los permisos; aquí solo se usan para mostrar u ocultar opciones.
 */

export const AVAILABLE_PERMISSIONS = [
  { id: 'solicitar_examenes', label: 'Solicitar Exámenes qPCR', desc: 'Crear nuevas órdenes moleculares qPCR y solicitar recolección', category: 'Diagnóstico Molecular' },
  { id: 'solicitar_clinicas', label: 'Solicitar Catálogo Clínicas', desc: 'Acceso a las pruebas diagnósticas del catálogo clínico', category: 'Diagnóstico Clínico' },
  { id: 'solicitar_microbiota', label: 'Solicitar Microbiota', desc: 'Solicitud de Kits y Recolección de Microbiota Gastrointestinal', category: 'Microbiota' },
  { id: 'solicitar_control', label: 'Solicitar Exámenes de Control', desc: 'Generar seguimiento sobre agentes positivos previos', category: 'Diagnóstico Molecular' },
  { id: 'ver_resultados', label: 'Ver Resultados de Laboratorio', desc: 'Consultar informes y resultados emitidos', category: 'Resultados & Reportes' },
  { id: 'descargar_reportes', label: 'Descargar Informes PDF', desc: 'Descarga de informes oficiales', category: 'Resultados & Reportes' },
  { id: 'crear_pacientes', label: 'Registrar Nuevos Pacientes', desc: 'Ingresar mascotas y tutores, y usar el QR de pre-registro', category: 'Gestión de Pacientes' },
  { id: 'editar_pacientes', label: 'Editar Fichas de Pacientes', desc: 'Actualizar datos, antecedentes y documentos del paciente', category: 'Gestión de Pacientes' },
  { id: 'registrar_consultas', label: 'Registrar Consultas Médicas', desc: 'Anotar evoluciones clínicas, diagnósticos presuntivos y recetas', category: 'Gestión de Pacientes' },
  { id: 'acceso_todas_sedes', label: 'Acceso Multi-sede', desc: 'Ver pacientes y exámenes de todas las sedes de la clínica', category: 'Operaciones Multi-sede' },
  { id: 'ver_trazabilidad', label: 'Rastrear Muestras', desc: 'Ver el seguimiento de las muestras enviadas', category: 'Logística' },
  { id: 'gestionar_equipo', label: 'Administrar Equipo Médico & Sedes', desc: 'Editar la veterinaria, sedes, médicos, roles y permisos', category: 'Administración' },
  { id: 'bloquear_usuarios', label: 'Bloquear y Desactivar Accesos', desc: 'Suspender cuentas por rotación, despido o auditoría', category: 'Administración' },
];

export const PERMISSION_IDS = AVAILABLE_PERMISSIONS.map((p) => p.id);
export const EXAM_PERMISSIONS = ['solicitar_examenes', 'solicitar_clinicas', 'solicitar_microbiota', 'solicitar_control'];

const ALL = Object.fromEntries(PERMISSION_IDS.map((p) => [p, true]));
const only = (list) => Object.fromEntries(PERMISSION_IDS.map((p) => [p, list.includes(p)]));

export const ROLE_PERMISSIONS = {
  director_medico: ALL,
  veterinario_especialista: only([...EXAM_PERMISSIONS, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'editar_pacientes', 'registrar_consultas', 'ver_trazabilidad']),
  veterinario_rotativo: only([...EXAM_PERMISSIONS, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'editar_pacientes', 'registrar_consultas', 'acceso_todas_sedes', 'ver_trazabilidad']),
  veterinario_planta: only([...EXAM_PERMISSIONS, 'ver_resultados', 'descargar_reportes', 'crear_pacientes', 'registrar_consultas', 'ver_trazabilidad']),
  asistente: only(['crear_pacientes', 'ver_resultados']),
};

export const getPermissionsForRole = (rol = 'veterinario_planta') => ({ ...(ROLE_PERMISSIONS[rol] || ROLE_PERMISSIONS.veterinario_planta) });

/** ¿La matriz de permisos incluye este permiso? */
export function checkVetPermission(permisos, id) {
  if (!permisos) return false;
  if (Array.isArray(permisos)) return permisos.includes(id);
  return Boolean(permisos[id]);
}

/**
 * Permisos de la sesión actual. La cuenta de la veterinaria tiene todos; un médico asociado
 * los que le dio el servidor al iniciar sesión.
 */
export function sessionPermissions(user) {
  if (!user) return only([]);
  if (!user.isVeterinarioAsociado) return { ...ALL };
  if (user.vetAccesoPendiente) return only([]);
  return user.permisos || user.vetPermisos || only([]);
}

/** ¿La sesión puede hacer alguna de estas acciones? */
export const can = (user, ...ids) => {
  const perms = sessionPermissions(user);
  return ids.some((id) => Boolean(perms[id]));
};

/** Permisos que habilitan cada módulo del menú (los que no aparecen están abiertos a todo el equipo) */
const MODULE_PERMISSIONS = {
  'nuevo-examen': EXAM_PERMISSIONS,
  seguimiento: ['ver_trazabilidad'],
  resultados: ['ver_resultados'],
  'clinica-equipo': ['gestionar_equipo', 'bloquear_usuarios'],
  'equipo-permisos': ['gestionar_equipo', 'bloquear_usuarios'],
};

export const canOpenModule = (user, moduleId) => {
  const needed = MODULE_PERMISSIONS[moduleId];
  return !needed || can(user, ...needed);
};

/** Mensaje para una acción no permitida */
export const noPermissionMessage = (label) => `No tienes permiso para ${label}. Pídeselo al administrador de tu veterinaria.`;
