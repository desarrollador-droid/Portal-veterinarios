/**
 * Nombre real del médico veterinario, o '' si no hay uno.
 * Descarta los valores de relleno ("Dr. Asignado", "N/A", "Sin asignar"): nunca se inventa un nombre.
 */
// Incluye el nombre de relleno que versiones anteriores guardaban cuando faltaba el médico.
const PLACEHOLDERS = /^(dr\.?\s*asignado|n\/?a|sin asignar|sin registrar|dr\.?\s*alejandro morales(\s+restrepo)?(\s*\(admin principal\))?)$/i;

export const realVetName = (name) => {
  const s = String(name ?? '').trim();
  return s && !PLACEHOLDERS.test(s) ? s : '';
};
