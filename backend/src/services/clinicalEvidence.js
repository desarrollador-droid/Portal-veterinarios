/**
 * Evidencia clínica derivada para el motor de perfiles qPCR.
 *
 * Convierte en hallazgos clínicos estándar la información que el veterinario
 * registra en el paso "Evaluación clínica & Historia":
 *   - Constantes vitales (temperatura, FC, FR, mucosas, TLLC)
 *   - Cuadro hemático (hematocrito, hemoglobina, leucocitos, plaquetas)
 *   - Texto libre (observaciones del hemograma, comentarios de historia clínica)
 *
 * El texto libre se lee con detección de negaciones ("sin vómito", "no presenta
 * fiebre", "se descartan mórulas") y de valores normales ("plaquetas normales"),
 * para que el filtro sea más estricto y no sume hallazgos que el médico descartó.
 *
 * Las etiquetas devueltas coinciden con las categorías de CLINICAL_SYMPTOM_ROOTS
 * del motor, por lo que se atribuyen a los agentes igual que un hallazgo elegido
 * manualmente.
 *
 * IMPORTANTE: este archivo existe duplicado en
 *   backend/src/services/clinicalEvidence.js
 *   frontend/src/features/dashboard/services/clinicalEvidence.js
 * Cualquier cambio debe aplicarse en ambos.
 */

function normalize(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/** Categoría clínica → etiqueta estándar que entiende el motor. */
export const EVIDENCE_LABELS = {
  fiebre: 'Fiebre',
  anemia: 'Anemia',
  trombocitopenia: 'Trombocitopenia',
  leucocitosis: 'Leucocitosis',
  leucopenia: 'Leucopenia',
  vomito: 'Vómito',
  diarrea: 'Diarrea',
  letargia: 'Letargia',
  anorexia: 'Anorexia',
  perdidaPeso: 'Pérdida de peso',
  cojera: 'Cojera',
  dolor: 'Dolor',
  petequias: 'Petequias / sangrado',
  ictericia: 'Ictericia',
  linfadenopatia: 'Linfadenopatía',
  esplenomegalia: 'Esplenomegalia',
  ocular: 'Uveítis / signos oculares',
  respiratorio: 'Signos respiratorios',
  neurologico: 'Signos neurológicos',
  renal: 'Compromiso renal',
  dermatologico: 'Lesiones dermatológicas',
  reproductivo: 'Signos reproductivos',
  morulas: 'Mórulas',
  microfilarias: 'Microfilarias',
  piroplasmas: 'Piroplasmas',
  hemoparasitos: 'Hemoparásitos',
};

/**
 * Léxico para texto libre: raíces que indican un signo clínico (inicio de palabra).
 * Se excluyen a propósito palabras neutras ("piel", "ojo", "renal", "plaquetas",
 * "apetito"...) que aparecen también en frases normales; los valores de
 * laboratorio se interpretan con reglas de dirección (alto/bajo) más abajo.
 */
const TEXT_LEXICON = {
  fiebre: ['fiebr', 'febril', 'hipertermi', 'temperatura alta', 'temperatura elevada'],
  anemia: ['anemi', 'palidez', 'palid', 'hemolisis', 'hemolitic'],
  trombocitopenia: ['trombocitopeni'],
  leucocitosis: ['leucocitosis', 'neutrofilia', 'monocitosis'],
  leucopenia: ['leucopeni', 'linfopeni', 'neutropeni', 'pancitopeni', 'mielosupres'],
  vomito: ['vomit', 'emesis', 'nause'],
  diarrea: ['diarre', 'heces liquidas', 'heces blandas', 'enteritis', 'colitis', 'gastroenterit', 'melena', 'hematoquec'],
  letargia: ['letarg', 'decaid', 'decaimiento', 'apatic', 'apatia', 'postrad', 'postracion', 'asteni', 'debilidad'],
  anorexia: ['anorex', 'hiporex', 'inapetenc', 'no come', 'no quiere comer'],
  perdidaPeso: ['perdida de peso', 'emaciac', 'caquex', 'adelgaz'],
  cojera: ['cojer', 'claudicac', 'poliartrit', 'artritis', 'dolor articular', 'sinovit'],
  dolor: ['dolor', 'hiperestesi', 'miositis', 'artralgi', 'raquialgi'],
  petequias: ['petequi', 'equimos', 'epistax', 'hemorragi', 'sangrado', 'diatesis hemorragica', 'vasculitis'],
  ictericia: ['icteri', 'icteric', 'mucosas amarill', 'hiperbilirrubin', 'bilirrubina alta', 'bilirrubina elevada'],
  linfadenopatia: ['linfadenopat', 'linfadenomegal', 'adenomegal', 'adenopat', 'ganglios aumentados', 'ganglios inflamados', 'ganglios reactivos'],
  esplenomegalia: ['esplenomegal', 'hepatomegal', 'hepatoesplenomegal'],
  ocular: ['uveit', 'conjuntivit', 'secrecion ocular', 'glaucom', 'hipopion', 'blefarit', 'queratit', 'opacidad cornea', 'hifema'],
  respiratorio: ['tos', 'disne', 'dificultad respiratoria', 'taquipne', 'estornud', 'secrecion nasal', 'neumoni', 'rinitis'],
  neurologico: ['convulsi', 'ataxi', 'paresi', 'parapares', 'tetrapares', 'temblor', 'encefal', 'estupor', 'nistagm', 'mioclon'],
  renal: ['proteinuri', 'hematuri', 'azotemi', 'uremi', 'poliuri', 'polidipsi', 'glomerulo', 'nefritis', 'insuficiencia renal', 'creatinina alta', 'creatinina elevada'],
  dermatologico: ['dermatit', 'alopeci', 'prurit', 'ulcera', 'costra', 'eritema', 'nodulo', 'papula', 'pustul', 'descamac', 'lesiones en piel', 'lesiones cutaneas'],
  reproductivo: ['abort', 'infertil', 'piometr', 'orquit', 'secrecion vaginal', 'mortinat', 'reabsorcion embrionaria'],
  morulas: ['morula'],
  microfilarias: ['microfilar'],
  piroplasmas: ['piroplasm'],
  hemoparasitos: ['hemoparasit', 'hemotropic'],
};

/** Reglas de dirección para valores de laboratorio escritos en texto. */
const LAB_DIRECTION_RULES = [
  { subjects: ['hematocrit', 'hto', 'hemoglobin', 'hb', 'eritrocit', 'globulos rojos', 'volumen globular'], low: 'anemia' },
  { subjects: ['plaquet', 'trombocit', 'plt'], low: 'trombocitopenia' },
  { subjects: ['leucocit', 'globulos blancos', 'wbc', 'neutrofil'], low: 'leucopenia', high: 'leucocitosis' },
  { subjects: ['linfocit'], low: 'leucopenia' },
  { subjects: ['ganglio', 'linfonodo', 'nodulos linfaticos'], high: 'linfadenopatia', highWords: ['reactiv', 'aumentad', 'agrandad', 'inflamad', 'palpable', 'crecid'] },
  { subjects: ['bazo'], high: 'esplenomegalia', highWords: ['aumentad', 'agrandad', 'crecid'] },
  { subjects: ['higado'], high: 'esplenomegalia', highWords: ['aumentad', 'agrandad', 'crecid'] },
];

const LOW_WORDS = ['bajo', 'baja', 'bajos', 'bajas', 'disminu', 'descend', 'reducid', 'descenso'];
const HIGH_WORDS = ['alto', 'alta', 'altos', 'altas', 'elevad', 'aument', 'increment'];
const NORMAL_WORDS = ['normal', 'normales', 'dentro de rango', 'dentro de los rangos', 'en rango', 'conservad', 'sin alteracion', 'sin alteraciones', 'sin cambios', 'negativo', 'negativa', 'negativos'];
const NEGATORS = new Set(['no', 'sin', 'niega', 'niegan', 'ausencia', 'ausente', 'ausentes', 'descarta', 'descartan', 'descartado', 'descartada', 'ni', 'nunca']);
const RESET_WORDS = new Set(['pero', 'aunque', 'con', 'presenta', 'presento', 'tiene', 'muestra', 'evidencia', 'refiere', 'reporta', 'tambien']);

function startsWithAny(phrase, list) {
  return list.find((item) => phrase === item || phrase.startsWith(`${item} `) || phrase.startsWith(item));
}

/**
 * Busca signos clínicos en texto libre.
 * Devuelve [{ category, matched, excerpt }].
 */
export function extractFindingsFromText(rawText) {
  const original = rawText === null || rawText === undefined ? '' : String(rawText);
  // Normalización carácter a carácter (misma longitud) para poder citar el texto original con tildes
  const text = Array.from(original)
    .map((c) => (c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || c))
    .join('');
  if (!text.trim()) return [];
  const sameLength = text.length === original.length;
  const quote = (fragment) => {
    const f = fragment.trim();
    const idx = sameLength ? text.indexOf(f) : -1;
    return idx >= 0 ? original.slice(idx, idx + f.length) : f;
  };
  const results = [];
  const sentences = text.split(/[.;\n\r]+|\bsin embargo\b/);

  sentences.forEach((sentence) => {
    // La negación se arrastra entre comas ("no presenta vómito, diarrea ni fiebre")
    // y se corta con "pero" / "aunque" ("sin vómito pero con fiebre").
    const parts = sentence.split(/(,|\bpero\b|\baunque\b)/);
    let negated = false;

    parts.forEach((segmentRaw) => {
      const trimmed = segmentRaw.trim();
      if (trimmed === 'pero' || trimmed === 'aunque') {
        negated = false;
        return;
      }
      if (trimmed === ',') return;
      const segment = segmentRaw.replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!segment) return;

      const isNormalSegment = NORMAL_WORDS.some((w) => segment.includes(w));
      const words = segment.split(' ');

      // Reglas de laboratorio con dirección (alto/bajo) dentro del segmento
      if (!isNormalSegment) {
        LAB_DIRECTION_RULES.forEach((rule) => {
          const hasSubject = words.some((w) => rule.subjects.some((s) => w === s || (s.length > 3 && w.startsWith(s))))
            || rule.subjects.some((s) => s.includes(' ') && segment.includes(s));
          if (!hasSubject) return;
          const isLow = words.some((w) => LOW_WORDS.some((lw) => w.startsWith(lw)));
          const isHigh = words.some((w) => (rule.highWords || HIGH_WORDS).some((hw) => w.startsWith(hw)));
          const segmentNegated = negated || words.some((w) => NEGATORS.has(w));
          if (segmentNegated) return;
          if (isLow && rule.low) results.push({ category: rule.low, matched: segment, excerpt: quote(segmentRaw) });
          if (isHigh && rule.high) results.push({ category: rule.high, matched: segment, excerpt: quote(segmentRaw) });
        });
      }

      for (let i = 0; i < words.length; i += 1) {
        const word = words[i];
        if (NEGATORS.has(word)) {
          negated = true;
          continue;
        }
        if (RESET_WORDS.has(word) && !NEGATORS.has(words[i - 1] || '')) {
          negated = false;
          continue;
        }
        if (isNormalSegment) continue;

        const rest = words.slice(i).join(' ');
        for (const [category, roots] of Object.entries(TEXT_LEXICON)) {
          const hit = roots.find((root) => (root === 'tos' ? word === 'tos' || word === 'toses' : rest.startsWith(root)));
          if (hit) {
            if (!negated) results.push({ category, matched: hit, excerpt: quote(segmentRaw) });
            break;
          }
        }
      }
    });
  });

  return results;
}

/** Categorías clínicas presentes en una lista de hallazgos ya elegidos por el médico. */
export function categoriesOf(tokens) {
  const set = new Set();
  (tokens || []).forEach((t) => {
    extractFindingsFromText(t).forEach((hit) => set.add(hit.category));
    const n = normalize(t);
    Object.entries(EVIDENCE_LABELS).forEach(([cat, label]) => {
      if (normalize(label) === n) set.add(cat);
    });
  });
  return set;
}

/** Convierte un valor numérico escrito por el usuario (admite "18.500", "18,5", "250 mil"). */
export function parseLabNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  let s = String(value).toLowerCase().trim();
  if (!s) return null;
  const isThousands = /mil|k|x ?10\^?3/.test(s);
  s = s.replace(/[^0-9.,]/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = parseFloat(s);
  if (Number.isNaN(n)) return null;
  return isThousands ? n * 1000 : n;
}

/** Conteos celulares: si el número es muy bajo se interpreta como ×10³/µL. */
function normalizeCellCount(raw, { thousandsBelow }) {
  const n = parseLabNumber(raw);
  if (n === null) return null;
  return n < thousandsBelow ? n * 1000 : n;
}

/**
 * Deriva la evidencia clínica estructurada.
 *
 * @returns {{ tokens: string[], evidence: Array<{finding, category, source, detail, scored}>, contextText: string }}
 *   - tokens: hallazgos estándar que se suman al motor de atribución.
 *   - evidence: todo lo detectado (incluye signos informativos que no cambian el %).
 *   - contextText: texto libre normalizado para reglas de contexto (resistencia, reproductivo).
 */
export function deriveClinicalEvidence({ species = 'Canino', vitalSigns = null, cuadroHematico = null, clinicalTexts = [] } = {}) {
  const isCat = normalize(species).includes('felin');
  const evidence = [];
  const add = (category, source, detail, scored = true) => {
    evidence.push({ finding: EVIDENCE_LABELS[category] || category, category, source, detail, scored });
  };
  const addInfo = (finding, source, detail) => {
    evidence.push({ finding, category: null, source, detail, scored: false });
  };

  // 1. CONSTANTES VITALES
  const vs = vitalSigns || {};
  const temp = parseLabNumber(vs.temperature ?? vs.temperatura);
  if (temp !== null && temp > 30 && temp < 45) {
    if (temp > 39.2) add('fiebre', 'Constantes vitales', `Temperatura ${temp} °C`);
    else if (temp < 37.5) addInfo('Hipotermia', 'Constantes vitales', `Temperatura ${temp} °C`);
  }
  const rr = parseLabNumber(vs.respiratoryRate ?? vs.frecuenciaRespiratoria);
  if (rr !== null && rr > 0) {
    if (rr > 40) add('respiratorio', 'Constantes vitales', `Taquipnea: FR ${rr} rpm`);
  }
  const hr = parseLabNumber(vs.heartRate ?? vs.frecuenciaCardiaca);
  if (hr !== null && hr > 0) {
    if (hr > (isCat ? 220 : 160)) addInfo('Taquicardia', 'Constantes vitales', `FC ${hr} bpm`);
    else if (hr < (isCat ? 140 : 60)) addInfo('Bradicardia', 'Constantes vitales', `FC ${hr} bpm`);
  }
  const tllc = parseLabNumber(vs.capillaryRefillTime ?? vs.tllc);
  if (tllc !== null && tllc > 2) {
    addInfo('TLLC prolongado', 'Constantes vitales', `TLLC ${tllc} s (hipoperfusión / deshidratación)`);
  }
  const mucosa = normalize(vs.mucosa ?? vs.mucosas);
  if (mucosa && !mucosa.includes('no registrad')) {
    if (mucosa.includes('palid')) add('anemia', 'Constantes vitales', 'Mucosas pálidas');
    else if (mucosa.includes('icter') || mucosa.includes('amarill')) add('ictericia', 'Constantes vitales', 'Mucosas ictéricas');
    else if (mucosa.includes('cianot')) addInfo('Mucosas cianóticas', 'Constantes vitales', 'Hipoxia');
    else if (mucosa.includes('congest')) addInfo('Mucosas congestivas', 'Constantes vitales', 'Posible sepsis / vasculitis');
  }

  // 2. CUADRO HEMÁTICO (valores)
  const ch = cuadroHematico || {};
  const hto = parseLabNumber(ch.hematocrito);
  if (hto !== null && hto > 0 && hto < (isCat ? 25 : 37)) add('anemia', 'Cuadro hemático', `Hematocrito ${hto} %`);
  const hb = parseLabNumber(ch.hemoglobina);
  if (hb !== null && hb > 0 && hb < (isCat ? 8 : 12)) add('anemia', 'Cuadro hemático', `Hemoglobina ${hb} g/dL`);
  const plt = normalizeCellCount(ch.plaquetas, { thousandsBelow: 2000 });
  if (plt !== null && plt > 0 && plt < 180000) add('trombocitopenia', 'Cuadro hemático', `Plaquetas ${plt.toLocaleString('es-CO')} /µL`);
  const wbc = normalizeCellCount(ch.leucocitos, { thousandsBelow: 100 });
  if (wbc !== null && wbc > 0) {
    if (wbc > 17000) add('leucocitosis', 'Cuadro hemático', `Leucocitos ${wbc.toLocaleString('es-CO')} /µL`);
    else if (wbc < 6000) add('leucopenia', 'Cuadro hemático', `Leucocitos ${wbc.toLocaleString('es-CO')} /µL`);
  }

  // 3. TEXTO LIBRE (observaciones del hemograma, historia clínica, evaluación)
  const texts = [];
  if (ch.observaciones && !normalize(ch.observaciones).startsWith('sin examen clinico previo')) {
    texts.push({ source: 'Observaciones del hemograma', text: ch.observaciones });
  }
  (clinicalTexts || []).forEach((entry) => {
    if (!entry) return;
    if (typeof entry === 'string') texts.push({ source: 'Evaluación clínica', text: entry });
    else if (entry.text) texts.push({ source: entry.source || 'Evaluación clínica', text: entry.text });
  });

  texts.forEach(({ source, text }) => {
    const seen = new Set();
    extractFindingsFromText(text).forEach((hit) => {
      if (seen.has(hit.category)) return;
      seen.add(hit.category);
      // Los signos reproductivos no suman como síntoma: activan el perfil REPRO
      // a través del texto de contexto (regla de mención reproductiva del motor).
      const isRepro = hit.category === 'reproductivo';
      add(hit.category, source, `«${hit.excerpt.slice(0, 80)}»${isRepro ? ' (habilita el perfil reproductivo)' : ''}`, !isRepro);
    });
  });

  const tokens = [];
  const seenCategories = new Set();
  evidence.forEach((e) => {
    if (!e.scored || seenCategories.has(e.category)) return;
    seenCategories.add(e.category);
    tokens.push(e.finding);
  });

  const contextText = normalize(texts.map((t) => t.text).join(' '));

  return { tokens, evidence, contextText };
}
