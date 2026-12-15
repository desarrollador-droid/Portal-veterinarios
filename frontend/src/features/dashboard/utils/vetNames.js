/**
 * Nombre del médico veterinario responsable.
 * Nunca se inventa un nombre: si no hay uno real, se muestra "Sin asignar".
 */
export const VET_SIN_ASIGNAR = 'Sin asignar';

// Incluye el nombre de relleno que versiones anteriores guardaban cuando faltaba el médico.
const PLACEHOLDERS = /^(dr\.?\s*asignado|n\/?a|sin asignar|sin registrar|dr\.?\s*alejandro morales(\s+restrepo)?(\s*\(admin principal\))?)$/i;

export const isRealVetName = (name) => {
  const s = String(name ?? '').trim();
  return Boolean(s) && !PLACEHOLDERS.test(s);
};

/** Primer nombre real de la lista, o '' si no hay ninguno */
export const firstVetName = (...candidates) => {
  const found = candidates.find(isRealVetName);
  return found ? String(found).trim() : '';
};

/** Nombre del usuario con sesión iniciada (veterinario asociado o director de la clínica) */
export const sessionVetName = (user, clinic) =>
  firstVetName(
    user?.isVeterinarioAsociado ? user.vetNombre : '',
    clinic?.directorMedico?.nombre,
    clinic?.nombreMedico,
    user?.director,
    user?.nombreMedico,
    user?.nombre,
  );

/** Para mostrar en pantalla o en documentos */
export const displayVetName = (...candidates) => firstVetName(...candidates) || VET_SIN_ASIGNAR;
