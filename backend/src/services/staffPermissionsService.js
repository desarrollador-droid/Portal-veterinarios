/**
 * Módulos del panel de administración que se pueden asignar al personal interno de OSD,
 * niveles de permiso y plantillas por cargo (punto de partida al crear un usuario).
 * Los permisos reales son por usuario y se guardan en internalUserService.
 */

/** Módulos asignables (Logística, Mensajeros y Usuarios quedan solo para el administrador principal) */
export const STAFF_MODULES = [
  { id: 'resumen', label: 'Resumen', editable: false },
  { id: 'veterinarias', label: 'Veterinarias', editable: true },
  { id: 'veterinarios', label: 'Veterinarios', editable: true },
  { id: 'pacientes', label: 'Pacientes', editable: false },
  { id: 'solicitudes', label: 'Solicitudes', editable: true },
  { id: 'resultados', label: 'Resultados', editable: false },
  { id: 'perfiles', label: 'Perfiles qPCR', editable: false },
];

export const LEVELS = ['ver', 'editar'];

/** Cargos con sus permisos sugeridos (se pueden ajustar usuario por usuario) */
export const CARGOS = [
  { id: 'gerencia', label: 'Gerencia', permisos: { resumen: 'ver', veterinarias: 'editar', veterinarios: 'editar', pacientes: 'ver', solicitudes: 'editar', resultados: 'ver', perfiles: 'ver' } },
  { id: 'comercial', label: 'Comercial', permisos: { resumen: 'ver', veterinarias: 'ver', veterinarios: 'ver', resultados: 'ver' } },
  { id: 'laboratorio', label: 'Laboratorio', permisos: { resumen: 'ver', pacientes: 'ver', solicitudes: 'editar', resultados: 'ver', perfiles: 'ver' } },
  { id: 'validacion', label: 'Validación', permisos: { pacientes: 'ver', solicitudes: 'ver', resultados: 'ver', perfiles: 'ver' } },
  { id: 'facturacion', label: 'Facturación', permisos: { resumen: 'ver', veterinarias: 'ver', solicitudes: 'ver' } },
  { id: 'cartera', label: 'Cartera', permisos: { veterinarias: 'ver', solicitudes: 'ver' } },
  { id: 'contabilidad', label: 'Contabilidad', permisos: { resumen: 'ver', veterinarias: 'ver', solicitudes: 'ver' } },
  { id: 'otro', label: 'Otro', permisos: {} },
];

/** Deja solo módulos y niveles conocidos ("editar" solo donde se puede editar) */
export function normalizePermisos(permisos) {
  const out = {};
  if (!permisos || typeof permisos !== 'object') return out;
  for (const mod of STAFF_MODULES) {
    const lvl = permisos[mod.id];
    if (!LEVELS.includes(lvl)) continue;
    out[mod.id] = lvl === 'editar' && !mod.editable ? 'ver' : lvl;
  }
  return out;
}

export const cargoPorId = (id) => CARGOS.find((c) => c.id === id) || null;

export const staffCatalog = () => ({ modules: STAFF_MODULES, levels: LEVELS, cargos: CARGOS });
