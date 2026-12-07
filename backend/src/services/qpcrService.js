/**
 * Servicio de Filtrado Inteligente y Causalidad de Perfiles qPCR - VetLab
 * Cruza la sintomatología, hallazgos de laboratorio clínico, especie (gato o perro),
 * síndromes y factores de riesgo epidemiológicos según la Base de Datos Oficial en Excel.
 */

import { INFECTIOUS_AGENTS_DB, OFFICIAL_KEA_AGENTS_DB, QPCR_PROFILES_MASTER, QPCR_GENERAL_OBSERVATION } from '../../../shared/qpcrKnowledgeBase.js';
import { keaService } from './keaService.js';

let cachedSynchronizedProfiles = null;
let lastSyncTimestamp = 0;
let cachedSynchronizedAgents = null;
let lastAgentsSyncTimestamp = 0;
const CACHE_TTL_MS = 15 * 1000; // 15 segundos de caché en memoria para reflejar cambios de LISTA_PRECIOS de inmediato

function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchSyndromeTokens(sNorm, psNorm) {
  if (!sNorm || !psNorm) return false;
  if (sNorm.includes(psNorm) || psNorm.includes(sNorm)) return true;

  // Soporte bidireccional digestivo-hepático e ictérico
  if (
    (sNorm.includes('digestiv') || sNorm.includes('hepatic') || sNorm.includes('icter')) &&
    (psNorm.includes('digestiv') || psNorm.includes('hepatic') || psNorm.includes('icter'))
  ) {
    return true;
  }

  // Soporte para nefrológico y renal
  if (
    (sNorm.includes('nefro') || sNorm.includes('renal')) &&
    (psNorm.includes('nefro') || psNorm.includes('renal'))
  ) {
    return true;
  }

  const roots = [
    'derm', 'cutan', 'piel', 'cardio', 'oftalm', 'ocul', 'neuro',
    'hemotrop', 'icter', 'digest', 'hepat', 'nefro', 'renal', 'respirat',
    'filar', 'infecc', 'muscul', 'articul'
  ];

  for (const root of roots) {
    if (sNorm.includes(root) && psNorm.includes(root)) return true;
  }
  return false;
}

/**
 * Raíces semánticas clínicas y explicaciones fisiopatológicas para atribución de síntomas
 */
export const CLINICAL_SYMPTOM_ROOTS = {
  fiebre: {
    roots: ['fiebr', 'febril', 'hipertermi', 'temperatura alta'],
    defaultExplanation: 'Fiebre debida a parasitemia, endotoxemia o pirogenia por citoquinas proinflamatorias sistémicas.'
  },
  anemia: {
    roots: ['anem', 'palid', 'eritrocit', 'hematocrit', 'hemoglobin', 'hemolis', 'hemolit'],
    defaultExplanation: 'Anemia producida por hemólisis inmunomediada, lesión eritrocitaria directa o supresión de la médula ósea.'
  },
  trombocitopenia: {
    roots: ['trombocitopen', 'plaquet', 'trombocit'],
    defaultExplanation: 'Trombocitopenia por consumo acelerado periférico, vasculitis endotelial o destrucción inmune de plaquetas.'
  },
  leucocitosis: {
    roots: ['leucocitosis', 'neutrofil', 'leucocito'],
    defaultExplanation: 'Leucocitosis reactiva con neutrofilia o monocitosis como respuesta a inflamación infecciosa activa.'
  },
  leucopenia: {
    roots: ['leucopen', 'linfopen', 'pancitopen', 'mielosupres'],
    defaultExplanation: 'Leucopenia o pancitopenia debida a citotoxicidad medular, secuestro tisular o hipoplasia eritroide/mieloide.'
  },
  vomito: {
    roots: ['vomit', 'emesis', 'nause'],
    defaultExplanation: 'Vómito por irritación gastrointestinal directa, endotoxemia sistémica o compromiso hepatobiliar.'
  },
  diarrea: {
    roots: ['diarre', 'heces liquidas', 'enteritis', 'colitis', 'gastroenterit', 'melena', 'hematoquec'],
    defaultExplanation: 'Diarrea resultante de inflamación y daño mucoso del epitelio entérico por colonización de patógenos.'
  },
  letargia: {
    roots: ['letarg', 'deca', 'apatic', 'depresi', 'debilidad', 'postrac', 'asteni'],
    defaultExplanation: 'Letargia y decaimiento marcados por respuesta sistémica inflamatoria aguda, fatiga y anemia concomitante.'
  },
  anorexia: {
    roots: ['anorex', 'hiporex', 'inapetenc', 'apetito'],
    defaultExplanation: 'Anorexia e hiporexia derivada de la liberación de citoquinas supresoras del apetito y malestar general.'
  },
  'perdida de peso': {
    roots: ['perdida de peso', 'emaciac', 'caquex', 'adelgazam', 'delgadez'],
    defaultExplanation: 'Pérdida de peso progresiva por consumo crónico metabólico consuntivo y mala asimilación.'
  },
  cojera: {
    roots: ['cojer', 'claudicac', 'articul', 'poliartrit', 'dolor articular', 'osteo', 'sinov'],
    defaultExplanation: 'Cojera y claudicación debida a poliartritis inmunomediada por depósito de inmunocomplejos o miositis.'
  },
  dolor: {
    roots: ['dolor', 'hiperestesi', 'miositis', 'muscul', 'artralgi', 'raquialgi'],
    defaultExplanation: 'Dolor generalizado e hiperestesia por miositis piogranulomatosa, vasculitis o periostitis reactiva.'
  },
  petequias: {
    roots: ['petequi', 'equimos', 'epistax', 'hemorrag', 'sangrad', 'diatesis hemorragica', 'vasculit', 'fragilidad capilar'],
    defaultExplanation: 'Petequias, equimosis o sangrado espontáneo por vasculitis endotelial severa combinada con trombocitopenia.'
  },
  ictericia: {
    roots: ['icter', 'amarill', 'bilirrubin', 'hepatomegali'],
    defaultExplanation: 'Ictericia secundaria a hemólisis intravascular/extravascular masiva o necrosis hepatocelular con colestasis.'
  },
  linfadenopatia: {
    roots: ['linfaden', 'ganglio', 'adenomegali', 'adenopati'],
    defaultExplanation: 'Linfadenomegalia reactiva periférica por proliferación y estimulación del sistema linforreticular.'
  },
  esplenomegalia: {
    roots: ['esplenomegali', 'bazo', 'hepatomegali'],
    defaultExplanation: 'Esplenomegalia y hepatomegalia por hiperplasia reticuloendotelial y fagocitosis de células infectadas.'
  },
  uveitis: {
    roots: ['uveit', 'ocul', 'secrecion ocular', 'conjuntivit', 'glaucom', 'cornea', 'ojo', 'blefaro', 'hipopion'],
    defaultExplanation: 'Uveítis y compromiso ocular por depósito de inmunocomplejos en el tracto uveal o invasión tisular activa.'
  },
  tos: {
    roots: ['tos', 'disne', 'respirat', 'dificultad respiratoria', 'taquipne', 'estornud', 'secrecion nasal'],
    defaultExplanation: 'Signos respiratorios (tos/disnea) originados por endotelitis pulmonar, neumonitis intersticial o filariasis.'
  },
  neurologico: {
    roots: ['neuro', 'convulsi', 'ataxi', 'paresi', 'temblor', 'encefal', 'rigidez', 'estupor'],
    defaultExplanation: 'Manifestaciones neurológicas por meningoencefalitis, vasculitis cerebral o degeneración espinal.'
  },
  renal: {
    roots: ['renal', 'proteinuri', 'hematuri', 'azotemi', 'uremi', 'poliuri', 'polidipsi', 'glomerulo', 'rinon', 'nefro'],
    defaultExplanation: 'Compromiso renal (proteinuria/azotemia) por glomerulonefritis por depósito de inmunocomplejos o daño túbulo-intersticial.'
  },
  dermatologico: {
    roots: ['derm', 'alopec', 'prurit', 'ulcer', 'costra', 'piel', 'eritem', 'nodul', 'papula'],
    defaultExplanation: 'Lesiones dermatológicas y vasculitis cutánea causadas por necrosis isquémica o trombos capilares.'
  }
};

/**
 * Desglosa y limpia cualquier síntoma o hallazgo clínico reportado,
 * separando listas concatenadas con comas, barras, conjunciones ("y", "e") o saltos de línea.
 */
export function extractCleanSymptomTokens(inputs) {
  if (!inputs) return [];
  const rawList = Array.isArray(inputs) ? inputs : [inputs];
  const flatStrings = [];

  function processItem(item) {
    if (!item) return;
    if (Array.isArray(item)) {
      item.forEach(processItem);
    } else if (typeof item === 'string') {
      flatStrings.push(item);
    } else if (typeof item === 'object') {
      if (item.name) flatStrings.push(item.name);
      if (item.symptom) flatStrings.push(item.symptom);
      if (item.finding) flatStrings.push(item.finding);
    }
  }

  rawList.forEach(processItem);

  const tokens = [];
  const seenNorm = new Set();

  flatStrings.forEach((str) => {
    const parensMatches = str.match(/\(([^)]+)\)/g) || [];
    const parensTerms = parensMatches.map((m) => m.replace(/[()]/g, '').trim());

    let cleaned = str.replace(/\(.*?\)/g, ' ').replace(/[\r\n•\*\-]/g, ',');
    cleaned = cleaned.replace(/\s+(?:y|e)\s+/gi, ',');
    const parts = [...cleaned.split(/[,;\/]+/), ...parensTerms];

    parts.forEach((part) => {
      let cleanPart = part.replace(/[«»"']/g, '').trim();
      if (!cleanPart || cleanPart.length < 2) return;

      const norm = normalizeText(cleanPart);
      const stopWords = ['de', 'con', 'en', 'el', 'la', 'los', 'las', 'del', 'al', 'un', 'una', 'por', 'sin', 'que', 'se'];
      if (stopWords.includes(norm)) return;

      if (!seenNorm.has(norm)) {
        seenNorm.add(norm);
        const formatted = cleanPart.charAt(0).toUpperCase() + cleanPart.slice(1);
        tokens.push(formatted);
      }
    });
  });

  return tokens;
}

/**
 * Realiza un cruce clínico inteligente entre un síntoma y un agente patógeno,
 * buscando en explicaciones directas, base taxonómica (INFECTIOUS_AGENTS_DB) y raíces fisiopatológicas.
 */
export function matchSymptomToAgent(symptomToken, agent) {
  if (!symptomToken || !agent) return null;
  const normToken = normalizeText(symptomToken);

  let matchedCatObj = null;
  for (const catObj of Object.values(CLINICAL_SYMPTOM_ROOTS)) {
    if (catObj.roots.some((r) => normToken.includes(r) || r.includes(normToken))) {
      matchedCatObj = catObj;
      break;
    }
  }

  // 1. Explicaciones directas en el agente
  if (agent.symptomExplanations) {
    for (const [key, exp] of Object.entries(agent.symptomExplanations)) {
      const normKey = normalizeText(key);
      if (
        normToken.includes(normKey) ||
        normKey.includes(normToken) ||
        (matchedCatObj && matchedCatObj.roots.some((r) => normKey.includes(r)))
      ) {
        return exp;
      }
    }
  }

  // 2. Correlación con agentes emparentados en INFECTIOUS_AGENTS_DB
  const agentNameNorm = normalizeText(agent.name || '');
  const firstWord = agentNameNorm.split(' ')[0];
  const relatedInfs = (INFECTIOUS_AGENTS_DB || []).filter((inf) => {
    const infNameNorm = normalizeText(inf.name);
    const idNorm = normalizeText(inf.id);
    return (
      (firstWord && (infNameNorm.includes(firstWord) || idNorm.includes(firstWord))) ||
      (agent.id && (infNameNorm.includes(normalizeText(agent.id)) || idNorm.includes(normalizeText(agent.id))))
    );
  });

  for (const rAg of relatedInfs) {
    if (rAg.symptomExplanations) {
      for (const [k, exp] of Object.entries(rAg.symptomExplanations)) {
        const normK = normalizeText(k);
        if (
          normToken.includes(normK) ||
          normK.includes(normToken) ||
          (matchedCatObj && matchedCatObj.roots.some((r) => normK.includes(r)))
        ) {
          return exp;
        }
      }
    }
  }

  // 3. Inspección en sintomatología, hallazgos de laboratorio y keywords
  const combinedAgentText = normalizeText([
    agent.name,
    agent.symptomsDescription || '',
    agent.labDescription || '',
    agent.targetOrgans || '',
    ...(agent.keywords || []),
    ...relatedInfs.map(
      (r) => `${r.symptomsDescription || ''} ${r.labDescription || ''} ${(r.keywords || []).join(' ')}`
    ),
  ].join(' '));

  let isMatch = false;
  if (matchedCatObj) {
    for (const r of matchedCatObj.roots) {
      if (combinedAgentText.includes(r)) {
        isMatch = true;
        break;
      }
    }
  } else if (combinedAgentText.includes(normToken)) {
    isMatch = true;
  }

  if (isMatch) {
    if (matchedCatObj) {
      return `${matchedCatObj.defaultExplanation} (Patogenia clínica de ${agent.name}).`;
    }
    const snippet = (agent.symptomsDescription || agent.labDescription || '').slice(0, 95).trim();
    return `Manifestación clínica vinculada a ${agent.name}${snippet ? ` (${snippet}...)` : ''}.`;
  }

  return null;
}

/**
 * Clasificación etaria clínica del paciente (Pediátrico / Adulto / Geriátrico)
 */
export function parseAgeStage(ageInput, birthDateInput) {
  let months = null;
  if (birthDateInput) {
    const b = new Date(birthDateInput);
    if (!isNaN(b.getTime())) {
      const diffMs = Date.now() - b.getTime();
      months = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 30.4375));
    }
  }
  if (months === null && ageInput !== undefined && ageInput !== null && ageInput !== '') {
    const s = String(ageInput).toLowerCase().trim();
    const num = parseFloat(s.replace(/[^0-9.]/g, ''));
    if (!isNaN(num)) {
      if (s.includes('mes')) {
        months = Math.round(num);
      } else if (s.includes('año') || s.includes('ano')) {
        months = Math.round(num * 12);
      } else {
        months = num > 25 ? Math.round(num) : Math.round(num * 12);
      }
    }
  }
  if (months === null) {
    return { stage: 'adulto', label: 'Adulto', months: 36, isPediatric: false, isSenior: false, display: 'Adulto' };
  }
  if (months < 12) {
    return { stage: 'pediatrico', label: 'Cachorro / Pediátrico', months, isPediatric: true, isSenior: false, display: `${months} meses` };
  } else if (months >= 96) {
    const years = Math.floor(months / 12);
    return { stage: 'geriatrico', label: 'Geriátrico / Senior', months, isPediatric: false, isSenior: true, display: `${years} años` };
  } else {
    const years = Math.floor(months / 12);
    return { stage: 'adulto', label: 'Adulto', months, isPediatric: false, isSenior: false, display: `${years} años` };
  }
}

/**
 * Evaluación epidemiológica geográfica según la residencia del tutor (zonas de vectores y entornos rurales)
 */
export function parseResidenceEpidemiology(cityOrAddress) {
  if (!cityOrAddress) return { isWarmOrVectorZone: false, isRural: false, matchedZone: null, cityName: '' };
  const norm = String(cityOrAddress).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const vectorZones = [
    'barranquilla', 'cartagena', 'santa marta', 'monteria', 'sincelejo', 'valledupar', 'riohacha',
    'uraba', 'cali', 'palmira', 'tulua', 'buenaventura', 'girardot', 'melgar', 'flandes', 'neiva',
    'ibague', 'espinal', 'villavicencio', 'yopal', 'llanos', 'bucaramanga', 'cucuta', 'barrancabermeja',
    'medellin', 'bello', 'itagui', 'envigado', 'antioquia', 'costa', 'caribe', 'pacifico', 'calido',
    'tropical', 'tolima', 'huila', 'valle', 'sucre', 'cordoba', 'cesar', 'magdalena', 'bolivar', 'atlantico',
    'guajira', 'meta', 'casanare', 'santander', 'norte de santander', 'pereira', 'armenia'
  ];

  const ruralKeywords = ['rural', 'finca', 'vereda', 'corregimiento', 'granja', 'hacienda', 'parcela', 'campo'];

  const isWarmOrVectorZone = vectorZones.some((vz) => norm.includes(vz));
  const isRural = ruralKeywords.some((rk) => norm.includes(rk));
  const matchedZone = vectorZones.find((vz) => norm.includes(vz)) || null;

  return {
    isWarmOrVectorZone,
    isRural,
    matchedZone,
    cityName: String(cityOrAddress).trim(),
  };
}

/**
 * Diccionario de argumentación clínica estructurada por perfil qPCR explicada al propietario
 */
export const CLINICAL_ARGUMENTATION_DATA = {
  vectorPlus: {
    key: 'vectorPlus',
    title: 'VECTOR PLUS (10 agentes)',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Perfil de amplio espectro que permite el diagnóstico no solo de un agente patógeno, sino de varios (coinfecciones), ya que los agentes que los transmiten pueden portar varios patógenos.',
      'Diagnóstico temprano sobre presencia de agentes sobre otros tipos de pruebas que solo tienen un alcance de exposición pero que ayudan al mismo tiempo a dirigir y tratar la enfermedad.',
      'La prueba qPCR es una prueba de precisión y sensibilidad.',
      'Nos ayuda a tener un manejo racional sobre el uso de antibióticos en nuestro paciente con uso de fundamento.',
    ],
  },
  tetraR: {
    key: 'tetraR',
    title: 'TETRA R (Control y Diagnóstico · Resistencia a tetraciclina)',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Es un perfil que nos ayuda a identificar de manera directa genes sobre mecanismo de resistencia a tetraciclina con el fin de poder usar razonablemente este antibiótico para ciertos patógenos.',
      'Nos puede ayudar a evitar fallas terapéuticas.',
      'Conociendo los mecanismos expresados por estos grupos de genes podemos saber cómo modificar la terapia cuando hay genes que codifican resistencia reversible.',
      'Nos permite hacer una vigilancia epidemiológica.',
    ],
  },
  gastroPanel: {
    key: 'gastroPanel',
    title: 'GASTRO PANEL CANINO Y FELINO',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Nos permite tener una cobertura íntegra de cuadros gastrointestinales mixtos.',
      'Diagnóstico rápido y sensible frente a métodos tradicionales que necesitan de procesos intermitentes.',
      'Nos orienta y dirige a una terapia adecuada sobre el agente responsable de las patologías del cuadro clínico.',
      'Podemos aprovechar una sola muestra para tener capacidad diagnóstica y terapéutica.',
    ],
  },
  feliVector: {
    key: 'feliVector',
    title: 'FELI VECTOR',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Nos permite diagnosticar coinfecciones, pero particularmente este perfil tiene una sinergia inmunológica, ya que su capacidad de tener en cuenta los retrovirales ayuda al proceso diagnóstico, manejo y terapéutico.',
      'Diagnóstico preciso ante sintomatología solapada de agentes vectoriales que puede ser causada por agentes virales.',
      'Alta sensibilidad ante bajas cargas de los patógenos lo hace un perfil versátil.',
      'Mejor toma de decisiones terapéuticas y de manejo clínico.',
    ],
  },
  feliInfecto: {
    key: 'feliInfecto',
    title: 'FELI INFECTO / FUSIONAR CON OCULO RESPIRATORIO',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Cobertura amplia en procesos de coinfecciones con signos respiratorios, oculares o sistémicos.',
      'Mayor utilidad en fases agudas en felinos con signos sistémicos con agentes influyentes en el sistema inmunológico.',
      'Un perfil determinante para decisiones de aislamiento.',
      'Un perfil de suma importancia para uso en refugios.',
    ],
  },
  neuroPet: {
    key: 'neuroPet',
    title: 'NEURO PET CANINO / FELINO',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Abordaje integral en paciente con signos neurológicos que puedan tener afecciones directas a partir de coinfecciones, con directriz para manejo de paciente convulsivo.',
      'Alta sensibilidad para diagnosticar fases agudas o tempranas de procesos infecciosos de este sistema.',
      'Es un perfil que debe ser hecho en la matriz adecuada como es el LCR (Líquido Cefalorraquídeo).',
      'Un perfil que brinda apoyo decisivo para terapéutica y pronóstico de cada paciente.',
    ],
  },
  icteroPet: {
    key: 'icteroPet',
    title: 'ICTERO PET',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Un perfil de abordaje integral ante un signo clínico que necesita diagnóstico pertinente para su manejo.',
      'Detección de agentes que pueden ser determinantes ante el daño de órganos o células sanguíneas.',
      'Orientación precisa de soporte y terapia específica ante pacientes graves dando pronóstico.',
    ],
  },
  canResp: {
    key: 'canResp',
    title: 'CAN RESP',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Perfil diseñado para evitar solapamiento de otros agentes que tengan participación de vías respiratorias.',
      'Perfil de importancia en decisiones de aislamiento para un mejor manejo del cuadro clínico y medicina epidemiológica.',
      'Cobertura diagnóstica, fases agudas y sensibilidad ante agentes decisorios en el cuadro clínico.',
      'Muestra de mayor importancia para este perfil debe estar asociada al sistema respiratorio.',
      'Tratamientos dirigidos.',
    ],
  },
  reproPet: {
    key: 'reproPet',
    title: 'REPRO PET',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Abordaje integral para pacientes con signos reproductivos tanto aquellos con abortos como pacientes que quieran entrar a un proceso de monta.',
      'Detección de agentes en coinfecciones asintomáticas o sintomáticas, es un perfil versátil para prevención.',
      'Control sanitario, prevención de brotes y seguimiento en criaderos de alta exigencia.',
    ],
  },
  canFel360: {
    key: 'canFel360',
    title: 'CAN 360 / FEL 360',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Perfil muy versátil para cuadro multisistémico, alta cobertura diagnóstica.',
      'Capacidad de integrar diagnóstico de coinfecciones y determinantes inmunológicos.',
      'Mayor sensibilidad y especificidad dentro de las matrices utilizadas.',
      'Responsabilidad en la elección de tratamiento de antibioticoterapia.',
    ],
  },
  fungiDermapet: {
    key: 'fungiDermapet',
    title: 'FUNGI DERMAPET',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Mayor precisión y tiempo oportuno sobre pruebas convencionales como los cultivos.',
      'Identificación de agentes transmisibles como hongos.',
      'Diferenciación de cuadros dermatológicos que puedan tener síntomas similares.',
      'Tratamientos directos a los patógenos diagnosticados.',
    ],
  },
};

/**
 * Resuelve la argumentación clínica oficial de un perfil dado
 */
export function getClinicalArgumentation(profile) {
  if (!profile) return null;
  const raw = `${profile.id || ''} ${profile.code || ''} ${profile.title || ''} ${profile.nombrePlataformaPropuesto || ''} ${profile.nombreCesar || ''} ${profile.type || ''}`;
  const str = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (profile.code === 'P6' || str.includes('feli-vector') || str.includes('feli vector')) {
    return CLINICAL_ARGUMENTATION_DATA.feliVector;
  }
  if (profile.code === 'P1' || str.includes('vector plus') || str.includes('p1-') || (str.includes('joe') && !str.includes('fiv') && !str.includes('felv'))) {
    return CLINICAL_ARGUMENTATION_DATA.vectorPlus;
  }
  if (profile.code === 'P2' || profile.code === 'P3' || str.includes('tetra') || str.includes('resistencia')) {
    return CLINICAL_ARGUMENTATION_DATA.tetraR;
  }
  if (profile.code === 'P4' || profile.code === 'P5' || str.includes('gastro') || str.includes('digestiv')) {
    return CLINICAL_ARGUMENTATION_DATA.gastroPanel;
  }
  if (
    profile.code === 'P7' ||
    profile.code === 'P9' ||
    profile.code === 'P15' ||
    str.includes('feli-infect') ||
    str.includes('feli infect') ||
    str.includes('ocuresp') ||
    str.includes('ocular') ||
    str.includes('viral felin') ||
    str.includes('viral')
  ) {
    return CLINICAL_ARGUMENTATION_DATA.feliInfecto;
  }
  if (profile.code === 'P8' || profile.code === 'P17' || str.includes('neuro')) {
    return CLINICAL_ARGUMENTATION_DATA.neuroPet;
  }
  if (profile.code === 'P10' || str.includes('ictero')) {
    return CLINICAL_ARGUMENTATION_DATA.icteroPet;
  }
  if (profile.code === 'P11' || str.includes('can-resp') || str.includes('can resp') || str.includes('respiratorio canin')) {
    return CLINICAL_ARGUMENTATION_DATA.canResp;
  }
  if (profile.code === 'P12' || str.includes('repro')) {
    return CLINICAL_ARGUMENTATION_DATA.reproPet;
  }
  if (profile.code === 'P13' || profile.code === 'P14' || str.includes('360') || str.includes('rutina')) {
    return CLINICAL_ARGUMENTATION_DATA.canFel360;
  }
  if (profile.code === 'P16' || str.includes('fungi') || str.includes('hongo') || str.includes('dermapet') || str.includes('derm')) {
    return CLINICAL_ARGUMENTATION_DATA.fungiDermapet;
  }

  return {
    key: 'qpcrGenerico',
    title: profile.title || 'Perfil qPCR Especializado',
    headerLabel: 'ARGUMENTACIÓN CLÍNICA PARA ESTE PERFIL EXPLICADO AL PROPIETARIO',
    points: [
      'Diagnóstico molecular avanzado por qPCR con máxima sensibilidad y especificidad analítica.',
      'Detección precoz y cuantificable de material genético de los patógenos antes de la seroconversión o en fases asintomáticas.',
      'Permite instaurar tratamientos dirigidos y racionalizar el uso de antimicrobianos con fundamento científico.',
      'Aprovecha muestras biológicas mínimas con alta capacidad diagnóstica y pronóstica.',
    ],
  };
}

export const qpcrService = {
  /**
   * Obtiene la argumentación clínica oficial de un perfil dado
   */
  getClinicalArgumentation(profile) {
    return getClinicalArgumentation(profile);
  },

  /**
   * Obtiene la observación general preanalítica y clínica
   */
  getGeneralObservation() {
    return QPCR_GENERAL_OBSERVATION;
  },

  /**
   * Obtiene los agentes oficiales sincronizados desde Kea Tools (AGENTE_FICHA) con caché del último resultado válido (sin fallback local)
   */
  async getSynchronizedAgents(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedSynchronizedAgents && (now - lastAgentsSyncTimestamp < CACHE_TTL_MS)) {
      return cachedSynchronizedAgents;
    }

    try {
      const liveAgents = await keaService.fetchAgentsFromKea();
      if (Array.isArray(liveAgents) && liveAgents.length > 0) {
        cachedSynchronizedAgents = liveAgents;
        lastAgentsSyncTimestamp = now;
        console.log(`[qpcrService] Árbol de decisión qPCR alimentado con ${liveAgents.length} fichas de agentes dinámicos desde Kea Tools.`);
        return cachedSynchronizedAgents;
      }
    } catch (err) {
      console.warn('[qpcrService] Error sincronizando agentes con Kea DB, usando base local:', err.message);
    }

    if (cachedSynchronizedAgents) {
      return cachedSynchronizedAgents;
    }

    // Kea es la única fuente de agentes: si no responde y no hay caché previa, no se muestran agentes.
    // (La base local solo se usa como teoría de apoyo para agentes que ya existen en Kea.)
    console.warn('[qpcrService] Sin agentes disponibles desde Kea; no se usa catálogo local.');
    return [];
  },

  /**
   * Obtiene todos los agentes infecciosos oficiales de la plataforma
   */
  async getAllAgents({ species, group, search, forceRefresh = false } = {}) {
    const masterAgents = await this.getSynchronizedAgents(forceRefresh);
    let agents = [...masterAgents];

    if (species && species !== 'all') {
      const specNorm = normalizeText(species);
      agents = agents.filter((a) => {
        const aSpecies = (a.species || []).map((s) => normalizeText(s));
        if (specNorm.includes('canin')) return aSpecies.some((s) => s.includes('canin'));
        if (specNorm.includes('felin')) return aSpecies.some((s) => s.includes('felin'));
        if (specNorm.includes('amb')) return aSpecies.length > 1 || aSpecies.some((s) => s.includes('amb'));
        return true;
      });
    }

    if (group && group !== 'all') {
      const groupNorm = normalizeText(group);
      agents = agents.filter((a) => normalizeText(a.group || '') === groupNorm);
    }

    if (search && search.trim()) {
      const q = normalizeText(search);
      agents = agents.filter((a) => {
        return (
          (a.id && normalizeText(a.id).includes(q)) ||
          normalizeText(a.name || '').includes(q) ||
          normalizeText(a.group || '').includes(q) ||
          normalizeText(a.sampleType || a.tipoMuestra || '').includes(q) ||
          normalizeText(a.targetOrgans || '').includes(q) ||
          normalizeText(a.symptomsDescription || '').includes(q) ||
          (a.profiles || []).some((p) => normalizeText(p.title || '').includes(q) || normalizeText(p.code || '').includes(q))
        );
      });
    }

    return agents;
  },

  /**
   * Obtiene los perfiles sincronizados desde Kea Tools (PERFIL) con caché y fallback canónico
   */
  async getSynchronizedProfiles(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedSynchronizedProfiles && (now - lastSyncTimestamp < CACHE_TTL_MS)) {
      return cachedSynchronizedProfiles;
    }

    try {
      const liveProfiles = await keaService.fetchPerfilesFromKea();
      if (Array.isArray(liveProfiles) && liveProfiles.length > 0) {
        cachedSynchronizedProfiles = liveProfiles;
        lastSyncTimestamp = now;
        return cachedSynchronizedProfiles;
      }
    } catch (err) {
      console.warn('[qpcrService] Error sincronizando con Kea DB, usando base local:', err.message);
    }

    if (cachedSynchronizedProfiles) {
      return cachedSynchronizedProfiles;
    }

    // Fallback canónico oficial
    // Los perfiles se pueden mostrar, pero sus agentes solo vienen de Kea (PERFIL_AGENTE): aquí no hay ninguno.
    cachedSynchronizedProfiles = QPCR_PROFILES_MASTER.map((profile) => ({
      ...profile,
      agents: [],
      agentIds: [],
      price: profile.basePrice || profile.price,
    }));
    lastSyncTimestamp = now;
    return cachedSynchronizedProfiles;
  },

  /**
   * Obtiene todos los perfiles qPCR enriquecidos con sus agentes completos
   * Soporta filtrado opcional por síndrome clínico, especie y búsqueda textual
   */
  async getAllProfiles({ syndrome, species, search, forceRefresh = false } = {}) {
    const masterProfiles = await this.getSynchronizedProfiles(forceRefresh);
    let profiles = [...masterProfiles];

    if (species && species !== 'all') {
      const specNorm = normalizeText(species);
      profiles = profiles.filter((p) => {
        const pSpec = normalizeText(p.species || '');
        if (specNorm.includes('canin')) return pSpec.includes('canin') || pSpec.includes('amb');
        if (specNorm.includes('felin')) return pSpec.includes('felin') || pSpec.includes('amb');
        if (specNorm.includes('amb')) return pSpec.includes('amb');
        return true;
      });
    }

    if (syndrome && syndrome !== 'all') {
      const synNorm = normalizeText(syndrome);
      profiles = profiles.filter((p) => {
        return (p.syndromes || []).some((s) => matchSyndromeTokens(normalizeText(s), synNorm));
      });
    }

    if (search && search.trim()) {
      const q = normalizeText(search);
      profiles = profiles.filter((p) => {
        return (
          normalizeText(p.title).includes(q) ||
          normalizeText(p.code || '').includes(q) ||
          normalizeText(p.nombrePlataformaPropuesto || '').includes(q) ||
          normalizeText(p.nombreCesar || '').includes(q) ||
          normalizeText(p.description).includes(q) ||
          normalizeText(p.matrix || '').includes(q) ||
          (p.agents || []).some((ag) => normalizeText(ag).includes(q)) ||
          (p.syndromes || []).some((syn) => normalizeText(syn).includes(q))
        );
      });
    }

    return profiles;
  },

  /**
   * Filtra perfiles y genera la atribución causal: "¿A qué se deben los síntomas del paciente?"
   * Tomando en cuenta todos los parámetros de la base de datos:
   * - Especie (Canino vs Felino)
   * - Síndromes clínicos seleccionados
   * - Síntomas y signos observados
   * - Hallazgos de laboratorio clínico
   * - Factores de riesgo epidemiológicos (vectores, hábitat, viajes, aguas, convivencia)
   */
  async filterProfiles({
    syndromes = [],
    findings = [],
    symptoms = [],
    species = 'Canino',
    isAsymptomatic = false,
    riskFactors = {},
    cuadroHematico = null,
    patient = null,
  }) {
    const cuadroHem = (cuadroHematico && cuadroHematico.hasCuadroHematico)
      ? cuadroHematico
      : (patient?.cuadroHematico || cuadroHematico || {});
    const autoFindingsFromCuadro = [];
    if (cuadroHem.hematocrito && parseFloat(cuadroHem.hematocrito) < (normalizeText(species).includes('felin') ? 25 : 37)) {
      autoFindingsFromCuadro.push('Anemia');
    }
    if (cuadroHem.plaquetas && parseInt(cuadroHem.plaquetas, 10) < 180000) {
      autoFindingsFromCuadro.push('Trombocitopenia');
    }
    if (cuadroHem.leucocitos && parseInt(cuadroHem.leucocitos, 10) > 17000) {
      autoFindingsFromCuadro.push('Leucocitosis');
    }
    if (cuadroHem.leucocitos && parseInt(cuadroHem.leucocitos, 10) < 6000) {
      autoFindingsFromCuadro.push('Leucopenia');
    }
    if (cuadroHem.observaciones) {
      autoFindingsFromCuadro.push(cuadroHem.observaciones);
    }

    const uniqueRawTokens = extractCleanSymptomTokens([findings, symptoms, autoFindingsFromCuadro]);
    const selectedSyndromesNorm = (syndromes || []).map(normalizeText);
    const speciesNorm = normalizeText(species);

    // Factores de riesgo consolidados (de los argumentos o de la ficha del paciente)
    const effectiveRiskFactors = {
      ...(patient?.riskFactors || {}),
      ...(riskFactors || {}),
    };

    // Residencia del tutor (evaluación epidemiológica de vectores y entornos rurales)
    const ownerCity = patient?.owner?.city || patient?.ownerCity || patient?.city || patient?.residencia || riskFactors?.city || '';
    const ownerAddress = patient?.owner?.address || patient?.ownerAddress || '';
    const combinedResidenceText = `${ownerCity} ${ownerAddress}`.trim();
    const residenceInfo = parseResidenceEpidemiology(combinedResidenceText);

    // Edad del paciente y clasificación etaria clínica (Pediátrico / Adulto / Geriátrico)
    const ageInfo = parseAgeStage(patient?.age || patient?.edad, patient?.birthDate || patient?.fechaNacimiento);

    const hasTicksRisk = Boolean(
      effectiveRiskFactors.parasiteExposure ||
      residenceInfo.isWarmOrVectorZone ||
      (effectiveRiskFactors.otherRiskFactors && normalizeText(effectiveRiskFactors.otherRiskFactors).includes('garrapata'))
    );

    const hasFleasRisk = Boolean(
      effectiveRiskFactors.parasiteExposure ||
      residenceInfo.isWarmOrVectorZone ||
      (effectiveRiskFactors.otherRiskFactors && normalizeText(effectiveRiskFactors.otherRiskFactors).includes('pulga'))
    );

    const hasWaterOrRuralRisk = Boolean(
      effectiveRiskFactors.outdoorWater ||
      effectiveRiskFactors.ruralAccess ||
      residenceInfo.isRural ||
      (effectiveRiskFactors.housingArea && normalizeText(effectiveRiskFactors.housingArea).includes('rural')) ||
      (effectiveRiskFactors.housingType && normalizeText(effectiveRiskFactors.housingType).includes('finca'))
    );

    const travelDetailsNorm = normalizeText(effectiveRiskFactors.recentTravelDetails || '');
    const hasTravelToMosquitoZone = Boolean(
      effectiveRiskFactors.recentTravel &&
      (travelDetailsNorm.includes('barranquilla') ||
       travelDetailsNorm.includes('costa') ||
       travelDetailsNorm.includes('llanos') ||
       travelDetailsNorm.includes('uraba') ||
       travelDetailsNorm.includes('caribe') ||
       travelDetailsNorm.includes('filaria') ||
       travelDetailsNorm.includes('cali') ||
       travelDetailsNorm.includes('monteria'))
    );

    const hasCatCohabitation = Boolean(
      effectiveRiskFactors.livesWithOtherAnimals &&
      ((effectiveRiskFactors.cohabitingSpecies && effectiveRiskFactors.cohabitingSpecies.some((s) => normalizeText(s).includes('felin') || normalizeText(s).includes('gato'))) ||
       (effectiveRiskFactors.otherRiskFactors && normalizeText(effectiveRiskFactors.otherRiskFactors).includes('gato')))
    );

    const masterProfiles = await this.getSynchronizedProfiles();
    const masterAgents = await this.getSynchronizedAgents();

    const scoredProfiles = masterProfiles.map((profile) => {
      // 1. COMPATIBILIDAD ESTRICTA DE ESPECIE (Canino vs Felino)
      const profileSpeciesNorm = normalizeText(profile.species);
      const isSpeciesMatch =
        profileSpeciesNorm === 'ambos' ||
        profileSpeciesNorm.includes('amb') ||
        profileSpeciesNorm === speciesNorm ||
        (speciesNorm.includes('canin') && profileSpeciesNorm.includes('canin')) ||
        (speciesNorm.includes('felin') && profileSpeciesNorm.includes('felin'));

      if (!isSpeciesMatch) {
        return null;
      }

      // 2. COINCIDENCIA DE SÍNDROMES CLÍNICOS
      const profileSyndromesNorm = (profile.syndromes || []).map(normalizeText);
      const matchedSyndromes = selectedSyndromesNorm.filter((s) =>
        profileSyndromesNorm.some((ps) => matchSyndromeTokens(s, ps))
      );

      // 3. RESOLUCIÓN DE AGENTES ESPECÍFICOS DE ESTE PERFIL (priorizando agentes vivos de PERFIL_AGENTE)
      // Agentes válidos = solo los de Kea (AGENTE_FICHA). La base local es únicamente teoría de apoyo (enriquecimiento).
      const keaAgentsPool = [...(masterAgents || [])];
      const localTheoryPool = [...(OFFICIAL_KEA_AGENTS_DB || []), ...(INFECTIOUS_AGENTS_DB || [])];
      const findRichAgentByName = (agName, allAgentsPool) => {
        const fullNorm = normalizeText(agName).replace(/[.,;]+$/g, '').trim();
        const cleanBase = fullNorm.replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();

        const exact = allAgentsPool.find((a) => {
          const aFull = normalizeText(a.name || '').replace(/[.,;]+$/g, '').trim();
          const aClean = aFull.replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();
          return aFull === fullNorm || (cleanBase && aClean === cleanBase);
        });
        if (exact) return exact;

        if (fullNorm.includes('fiv') || fullNorm.includes('sida felina')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('fiv') || normalizeText(a.id).includes('fiv'));
        }
        if (fullNorm.includes('felv') || fullNorm.includes('leucemia felina')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('felv') || normalizeText(a.id).includes('felv'));
        }
        if (fullNorm.includes('pif')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('pif') || normalizeText(a.id).includes('pif'));
        }
        if (fullNorm.includes('filaria') || fullNorm.includes('immitis')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('dirofilaria') || normalizeText(a.name).includes('immitis'));
        }
        if (fullNorm.includes('herpesvirus felino') || fullNorm.includes('fhv')) {
          return allAgentsPool.find((a) => normalizeText(a.id).includes('herpesvirus-felino') || normalizeText(a.name).includes('herpesvirus felino'))
            || allAgentsPool.find((a) => normalizeText(a.name).includes('herpesvirus') && !normalizeText(a.name).includes('canino'));
        }
        if (fullNorm.includes('herpesvirus canino')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('herpesvirus canino'));
        }
        if (fullNorm.includes('pentatrichomona')) {
          return allAgentsPool.find((a) => normalizeText(a.name).includes('pentatrichomona'));
        }
        if (fullNorm.includes('trichomona')) {
          return allAgentsPool.find((a) => {
            const n = normalizeText(a.name);
            return n.includes('trichomona') && !n.includes('pentatrichomona');
          });
        }

        if (cleanBase.length >= 4) {
          const partial = allAgentsPool.find((a) => {
            const aClean = normalizeText(a.name || '').replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();
            return aClean.length >= 4 && (aClean.includes(cleanBase) || cleanBase.includes(aClean));
          });
          if (partial) return partial;
        }
        return null;
      };

      let resolvedAgents = [];
      if (Array.isArray(profile.agents) && profile.agents.length > 0) {
        const seenAgentNorms = new Set();
        profile.agents.forEach((agName) => {
          const rawName = String(agName || '').trim();
          const dedupKey = normalizeText(rawName).replace(/\.+$/, '');
          if (!rawName || !dedupKey || seenAgentNorms.has(dedupKey)) return;
          seenAgentNorms.add(dedupKey);
          const keaFound = findRichAgentByName(rawName, keaAgentsPool);
          const localTheory = findRichAgentByName(rawName, localTheoryPool);
          // Misma teoría que usaba el razonamiento clínico (la local prevalece donde existe), pero el agente existe por Kea.
          const found = keaFound || localTheory ? { ...(keaFound || {}), ...(localTheory || {}) } : null;
          resolvedAgents.push(
            found
              ? { ...found, name: rawName }
              : {
                  id: rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                  name: rawName,
                  group: 'Infeccioso',
                  targetOrgans: 'Sistémico',
                  transmission: 'Contacto / Vectorial',
                  symptomsDescription: '',
                  labDescription: '',
                  keywords: [rawName.toLowerCase()],
                  vectors: [],
                }
          );
        });
      }

      if (resolvedAgents.length === 0 && profile.agentIds && profile.agentIds.length > 0) {
        resolvedAgents = profile.agentIds.map((agentId) => {
          return keaAgentsPool.find((a) => a.id === agentId || a.code === agentId);
        }).filter(Boolean);
      }

      const agentNames = resolvedAgents.length > 0
        ? resolvedAgents.map((a) => a.name)
        : (profile.agents && profile.agents.length > 0 ? profile.agents : []);

      // 4. ATRIBUCIÓN CAUSAL: ¿A qué se deben estos síntomas en el paciente?
      const symptomAttribution = [];
      const matchedAgentNames = new Set();
      const coveredSymptomsCount = new Set();

      uniqueRawTokens.forEach((symptomToken) => {
        const normToken = normalizeText(symptomToken);
        const explainingAgents = [];

        resolvedAgents.forEach((agent) => {
          const explanation = matchSymptomToAgent(symptomToken, agent);
          if (explanation) {
            explainingAgents.push({
              agentId: agent.id,
              agentName: agent.name,
              group: agent.group,
              explanation,
              labDetail: agent.labDescription,
              targetOrgans: agent.targetOrgans,
            });
            matchedAgentNames.add(agent.name);
            coveredSymptomsCount.add(normToken);
          }
        });

        if (explainingAgents.length > 0) {
          symptomAttribution.push({
            symptom: symptomToken,
            explainingAgents,
          });
        }
      });

      // 5. CÁLCULO DEL SCORE DE COINCIDENCIA (%)
      let finalPercentage = 45;

      // Ponderación por síndromes clínicos seleccionados
      if (matchedSyndromes.length > 0) {
        finalPercentage += 32;
      }

      // Ponderación por síntomas clínicos cubiertos
      if (isAsymptomatic) {
        finalPercentage = profile.type === 'Amplio' ? 95 : 88;
      } else if (uniqueRawTokens.length > 0) {
        const coverageRatio = coveredSymptomsCount.size / uniqueRawTokens.length;
        finalPercentage += Math.round(coverageRatio * 18);
      } else if (matchedSyndromes.length > 0) {
        finalPercentage = profile.type === 'Amplio' ? 94 : 87;
      }

      // 6. BONIFICACIONES POR FACTORES DE RIESGO EPIDEMIOLÓGICOS DEL EXCEL
      let epidemiologicalAlert = null;

      // Riesgo de Leptospira (agua estancada, lodo, roedores, rural)
      const hasLeptospiraInProfile = resolvedAgents.some((a) => a.group === 'LEPTOSPIRA');
      if (hasLeptospiraInProfile && hasWaterOrRuralRisk) {
        finalPercentage += 5;
        epidemiologicalAlert = 'Paciente con exposición a aguas/lodo o entorno rural; alta correlación epidemiológica con Leptospira spp.';
      }

      // Riesgo de Filarias / Dirofilaria (viajes a la costa, mosquitos)
      const hasDirofilariaInProfile = resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia')));
      if (hasDirofilariaInProfile && hasTravelToMosquitoZone) {
        finalPercentage += 5;
        epidemiologicalAlert = 'Paciente con historial de viaje a zona de impacto filarial/costera; alta correlación con Dirofilaria immitis y Wolbachia.';
      }

      // Riesgo de garrapatas (Rickettsiales, Babesia, Hepatozoon)
      const hasTickAgents = resolvedAgents.some((a) => (a.vectors || []).includes('garrapata'));
      if (hasTickAgents && hasTicksRisk) {
        finalPercentage += 3;
        if (!epidemiologicalAlert) {
          epidemiologicalAlert = 'Paciente con exposición reportada a garrapatas (Rhipicephalus/Amblyomma); indicado para patógenos vectoriales.';
        }
      }

      // Riesgo de pulgas (Bartonella, Rickettsia felis, Mycoplasma felino)
      const hasFleaAgents = resolvedAgents.some((a) => (a.vectors || []).includes('pulga'));
      if (hasFleaAgents && hasFleasRisk) {
        finalPercentage += 3;
      }

      // Toxoplasma con convivencia felina
      const hasToxoplasmaInProfile = resolvedAgents.some((a) => a.id === 'toxoplasma-gondii');
      if (hasToxoplasmaInProfile && (hasCatCohabitation || speciesNorm.includes('felin'))) {
        finalPercentage += 2;
      }

      // Bonificación por Residencia del Tutor en zona de alta presión vectorial
      if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilariaInProfile)) {
        finalPercentage += 4;
        if (!epidemiologicalAlert) {
          epidemiologicalAlert = `Residencia del tutor en ${residenceInfo.cityName || 'zona cálida/vectorial'}: predisposición epidemiológica a hemotrópicos (Ehrlichia, Babesia, Anaplasma, Hepatozoon) y filarias.`;
        }
      }

      // Bonificación por Residencia o acceso a entorno rural (Leptospira)
      if (residenceInfo.isRural && hasLeptospiraInProfile) {
        finalPercentage += 4;
        if (!epidemiologicalAlert) {
          epidemiologicalAlert = `Residencia en entorno rural/finca (${residenceInfo.cityName}): riesgo incrementado de Leptospira spp. por exposición ambiental.`;
        }
      }

      // Bonificación por Clasificación Etaria (Edad del paciente)
      const hasViralOrPediatricTarget = resolvedAgents.some((a) => {
        const agNorm = normalizeText(a.name || '');
        return agNorm.includes('parvo') || agNorm.includes('moquillo') || agNorm.includes('distemper') ||
               agNorm.includes('adeno') || agNorm.includes('corona') || agNorm.includes('calici') ||
               agNorm.includes('panleuco') || agNorm.includes('herpes');
      });

      if (ageInfo.isPediatric) {
        // Pediátrico (< 12 meses): alta susceptibilidad inmune a virus y cuadros agudos
        if (hasViralOrPediatricTarget || profile.type === 'Amplio') {
          finalPercentage += 4;
        }
      } else if (ageInfo.isSenior) {
        // Geriátrico (≥ 8 años): inmunosenescencia y reactivación de hemotrópicos crónicos
        if (profile.type === 'Amplio' || (matchedSyndromes.length > 0 && hasTickAgents)) {
          finalPercentage += 4;
        }
      }

      // Bono por profundidad diagnóstica de patógenos diana coincidentes
      if (matchedAgentNames.size >= 2) {
        finalPercentage += 2;
      }

      // Limitar el porcentaje en rango 50% - 99%
      finalPercentage = Math.min(99, Math.max(50, finalPercentage));

      // 7. RATIONALE CLÍNICO
      let clinicalRationale = '';
      if (isAsymptomatic) {
        clinicalRationale = `Tamizaje molecular preventivo para paciente asintomático (${species}) enfocado en patógenos de la base de datos clínica.`;
      } else if (symptomAttribution.length > 0) {
        const agentHighlights = Array.from(matchedAgentNames).slice(0, 3).join(', ');
        clinicalRationale = `Explica ${symptomAttribution.length} de los signos clínicos reportados a través de ${agentHighlights} según la base de datos oficial.`;
      } else if (matchedSyndromes.length > 0) {
        clinicalRationale = `Panel indicado para el síndrome clínico ${profile.syndromes.join(' / ')} en ${species}.`;
      } else {
        clinicalRationale = `Panel especializado de diagnóstico molecular por qPCR.`;
      }

      // Matiz clínico por edad en el rationale
      if (ageInfo.isPediatric) {
        clinicalRationale += ` Priorizado por etapa pediátrica (${ageInfo.display}) con mayor susceptibilidad infecciosa.`;
      } else if (ageInfo.isSenior) {
        clinicalRationale += ` Considera factores de inmunosenescencia en paciente senior (${ageInfo.display}) para descartar reactivación o cronicidad.`;
      }

      // Matiz clínico por residencia en el rationale
      if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilariaInProfile)) {
        clinicalRationale += ` Ajustado por residencia en ${residenceInfo.cityName} (presión vectorial activa).`;
      }

      const resolvedPriceVal = profile.basePrice ?? profile.price ?? 0;
      return {
        ...profile,
        price: resolvedPriceVal,
        priceFormatted: profile.priceFormatted || `$${resolvedPriceVal.toLocaleString('es-CO')}`,
        agents: agentNames,
        resolvedAgentsData: resolvedAgents.map((a) => ({
          id: a.id,
          name: a.name,
          group: a.group,
          targetOrgans: a.targetOrgans,
          diagnosticMethods: a.diagnosticMethods,
        })),
        description: profile.description,
        matchPercentage: `${finalPercentage}%`,
        rawScore: finalPercentage,
        matchedSyndromes,
        symptomAttribution, // "¿A qué se deben los síntomas del paciente?"
        totalReportedSymptoms: uniqueRawTokens.length,
        coveredSymptomsCount: coveredSymptomsCount.size,
        matchedAgents: Array.from(matchedAgentNames),
        clinicalRationale,
        epidemiologicalAlert,
        argumentacionClinica: getClinicalArgumentation(profile),
      };
    }).filter(Boolean);

    // Ordenar de mayor a menor coincidencia
    scoredProfiles.sort((a, b) => b.rawScore - a.rawScore);

    return scoredProfiles;
  },
};

export default qpcrService;
