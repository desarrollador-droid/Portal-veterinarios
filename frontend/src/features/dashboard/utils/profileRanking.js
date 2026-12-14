/**
 * Puntaje de coincidencia de los perfiles qPCR con el cuadro del paciente.
 *
 * IMPORTANTE: este archivo existe igual en
 *   backend/src/services/profileRanking.js
 *   frontend/src/features/dashboard/utils/profileRanking.js (respaldo cuando no hay backend)
 * Si cambias uno, copia el cambio en el otro.
 *
 * Paciente con signos: el puntaje (0-100) combina tres componentes.
 *  1. Signos (30 %): qué parte del cuadro explica el perfil, ponderando cada signo por su
 *     especificidad. Un signo que causan pocos agentes (trombocitopenia, ataxia) pesa mucho;
 *     uno que causan casi todos (fiebre) pesa poco.
 *  2. Enfoque (30 %): qué proporción de los agentes del perfil explica el cuadro, con el mismo peso
 *     por especificidad. Un panel donde la mayoría de agentes encaja supera a uno donde encajan pocos.
 *  3. Síndrome (40 %): coincidencia con los síndromes elegidos; vale más el síndrome principal del
 *     perfil (el primero de su lista) que uno secundario. Los perfiles de rutina cubren muchos
 *     síndromes de forma general y reciben un factor menor.
 * Si falta un componente (sin síndromes o sin signos), los demás se reparten su peso.
 * Encima se suman las bonificaciones epidemiológicas, etarias y de especie que ya existían.
 *
 * El porcentaje es el puntaje redondeado, sin tope artificial ni "-1 % para evitar empates":
 * dos perfiles pueden quedar iguales si de verdad lo son.
 */

export const SYNDROME_POSITION_WEIGHTS = [1, 0.6, 0.45]; // principal, segundo, resto
export const ROUTINE_SYNDROME_FACTOR = 0.75;
export const COMPONENT_WEIGHTS = { signs: 0.3, focus: 0.3, syndrome: 0.4 };
export const MIN_SIGN_WEIGHT = 0.2; // signo que explican todos los perfiles
export const SPECIFIC_SIGN_WEIGHT = 0.6; // desde aquí un signo se considera específico
export const MATCH_LEVELS = [
  { min: 70, label: 'Alta' },
  { min: 45, label: 'Media' },
  { min: -Infinity, label: 'Baja' },
];

/** Ajuste del perfil a los síndromes elegidos (0..1), o null si no se eligió ninguno. */
export const syndromeFit = (selectedNorm, profileSyndromesNorm, isRoutine, matchFn) => {
  if (!Array.isArray(selectedNorm) || selectedNorm.length === 0) return null;
  const total = selectedNorm.reduce((sum, s) => {
    const idx = (profileSyndromesNorm || []).findIndex((ps) => matchFn(s, ps));
    if (idx === -1) return sum;
    const w = SYNDROME_POSITION_WEIGHTS[Math.min(idx, SYNDROME_POSITION_WEIGHTS.length - 1)];
    return sum + (isRoutine ? w * ROUTINE_SYNDROME_FACTOR : w);
  }, 0);
  return total / selectedNorm.length;
};

/**
 * Peso de cada signo según cuántos agentes distintos (de todos los perfiles compatibles) lo explican:
 * la fiebre la causan casi todos los agentes y pesa poco; la trombocitopenia o la ataxia, pocos, y
 * pesan mucho. Los signos que ningún agente explica no cuentan (no diferencian a ningún perfil).
 */
export const signWeights = (items, tokens) => {
  const allAgents = new Set();
  const agentsByToken = new Map();
  for (const it of items) {
    (it.agents || []).forEach((name) => allAgents.add(name));
    for (const [name, list] of it.agentTokens || []) {
      allAgents.add(name);
      list.forEach((t) => {
        if (!agentsByToken.has(t)) agentsByToken.set(t, new Set());
        agentsByToken.get(t).add(name);
      });
    }
  }
  const total = Math.max(1, allAgents.size);
  const weights = new Map();
  for (const token of tokens) {
    const explaining = agentsByToken.get(token)?.size || 0;
    if (explaining === 0) continue;
    const spread = total > 1 ? (explaining - 1) / (total - 1) : 0;
    weights.set(token, MIN_SIGN_WEIGHT + (1 - MIN_SIGN_WEIGHT) * (1 - spread));
  }
  return weights;
};

/**
 * Calcula el puntaje base (0..100) de cada perfil de un paciente con signos.
 * items: [{ coveredTokens: string[], agents: string[], agentTokens: [agente, signos[]][],
 *           totalAgents: number, syndromeFit: number|null }]
 * tokens: signos del paciente (normalizados)
 */
export const scoreSymptomatic = (items, tokens) => {
  const weights = signWeights(items, tokens);
  const explainable = [...weights.keys()];
  const totalWeight = explainable.reduce((sum, t) => sum + weights.get(t), 0);
  const specific = explainable.filter((t) => weights.get(t) >= SPECIFIC_SIGN_WEIGHT);

  return items.map((it) => {
    const components = [];
    if (totalWeight > 0) {
      const covered = it.coveredTokens.filter((t) => weights.has(t));
      const signs = covered.reduce((sum, t) => sum + weights.get(t), 0) / totalWeight;
      components.push([COMPONENT_WEIGHTS.signs, signs]);
      // Cada agente aporta según el signo más específico que explica
      const agentRelevance = (it.agentTokens || []).reduce((sum, [, list]) => (
        sum + Math.max(0, ...list.map((t) => weights.get(t) || 0))
      ), 0);
      components.push([COMPONENT_WEIGHTS.focus, Math.min(1, agentRelevance / Math.max(1, it.totalAgents))]);
    }
    if (it.syndromeFit !== null && it.syndromeFit !== undefined) {
      components.push([COMPONENT_WEIGHTS.syndrome, it.syndromeFit]);
    }
    const weightSum = components.reduce((sum, [w]) => sum + w, 0);
    const base = weightSum > 0
      ? (components.reduce((sum, [w, v]) => sum + w * v, 0) / weightSum) * 100
      : 50;

    return {
      base,
      signsExplained: it.coveredTokens.length,
      signsTotal: tokens.length,
      specificSignsExplained: specific.filter((t) => it.coveredTokens.includes(t)).length,
      specificSignsTotal: specific.length,
    };
  });
};

export const toPercentage = (score) => Math.min(99, Math.max(1, Math.round(score)));

export const matchLevel = (pct) => MATCH_LEVELS.find((l) => pct >= l.min).label;
