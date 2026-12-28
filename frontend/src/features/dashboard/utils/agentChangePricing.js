/**
 * Cobro por modificar los agentes de un perfil qPCR (regla del laboratorio, por perfil):
 *  - Un solo cambio (reemplazo de un agente) es gratis.
 *  - Lo que pase de ahí (otro reemplazo o un agente agregado) es un "adicional":
 *      1er adicional: $30.000 · 2º adicional: valor neto del agente (lo confirma el laboratorio).
 *  - No se permiten más de dos adicionales por perfil.
 * El backend aplica la misma regla (backend/src/utils/agentChangePricing.js).
 */
export const AGENT_FIRST_EXTRA_PRICE = 30000;
export const MAX_EXTRAS_PER_PROFILE = 2;

/** Cobro de un perfil según cuántos agentes se reemplazaron y cuántos se agregaron. */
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
    netPending: extras >= 2, // el 2º adicional se cobra al valor neto del agente
    overLimit: extras > MAX_EXTRAS_PER_PROFILE,
  };
}

/** ¿Se puede hacer un cambio más en el perfil? kind: 'replace' | 'add' */
export function canMakeAnotherChange(replacements = 0, added = 0, kind = 'replace') {
  const next = kind === 'add'
    ? profileChangeCharges(replacements, added + 1)
    : profileChangeCharges(replacements + 1, added);
  return !next.overLimit;
}

/** Suma de los perfiles de una orden: [{ replacements, added }] */
export function orderChangeCharges(perProfile = []) {
  const items = perProfile.map((p) => profileChangeCharges(p.replacements, p.added));
  return {
    items,
    replacements: items.reduce((s, i) => s + i.replacements, 0),
    added: items.reduce((s, i) => s + i.added, 0),
    knownCost: items.reduce((s, i) => s + i.knownCost, 0),
    netPendingCount: items.filter((i) => i.netPending).length,
    overLimit: items.some((i) => i.overLimit),
  };
}

export const CHANGE_RULE_TEXT =
  'Por perfil, un cambio de agente es gratis. Si necesitas más, el primer adicional (otro cambio o un agente agregado) cuesta $30.000 y el segundo se cobra al valor neto del agente. Máximo dos adicionales por perfil.';
