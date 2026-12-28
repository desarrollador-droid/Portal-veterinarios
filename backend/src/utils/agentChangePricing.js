/**
 * Cobro por modificar los agentes de un perfil qPCR (misma regla que el frontend,
 * frontend/src/features/dashboard/utils/agentChangePricing.js), por perfil:
 *  - Un solo cambio (reemplazo de un agente) es gratis.
 *  - Lo que pase de ahí (otro reemplazo o un agente agregado) es un "adicional":
 *      1er adicional: $30.000 · 2º adicional: valor neto del agente (lo confirma el laboratorio).
 *  - No se permiten más de dos adicionales por perfil.
 */
export const AGENT_FIRST_EXTRA_PRICE = 30000;
export const MAX_EXTRAS_PER_PROFILE = 2;

export function profileChangeCharges(replacements = 0, added = 0) {
  const r = Math.max(0, Number(replacements) || 0);
  const a = Math.max(0, Number(added) || 0);
  const free = r > 0 ? 1 : 0;
  const extras = r - free + a;
  return {
    replacements: r,
    added: a,
    free,
    extras,
    knownCost: extras >= 1 ? AGENT_FIRST_EXTRA_PRICE : 0,
    netPending: extras >= 2,
    overLimit: extras > MAX_EXTRAS_PER_PROFILE,
  };
}
