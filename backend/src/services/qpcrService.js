/**
 * Servicio de Filtrado Inteligente y Causalidad de Perfiles qPCR - VetLab
 * Cruza la sintomatología, hallazgos de laboratorio clínico, especie (gato o perro),
 * síndromes y factores de riesgo epidemiológicos según la Base de Datos Oficial en Excel.
 */

import { INFECTIOUS_AGENTS_DB, OFFICIAL_KEA_AGENTS_DB, QPCR_PROFILES_MASTER, QPCR_GENERAL_OBSERVATION } from '../models/qpcrKnowledgeBase.js';
import { keaService } from './keaService.js';
import { deriveClinicalEvidence, categoriesOf } from './clinicalEvidence.js';
import { syndromeFit, scoreSymptomatic, toPercentage, matchLevel } from './profileRanking.js';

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

/** Clave de nombre de agente para cruzar catálogo local y fichas de Kea ("Anaplasma spp" ≈ "Anaplasma spp."). */
function agentNameKey(name) {
  return normalizeText(name).replace(/\(.*?\)/g, ' ').replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
}

/** Ficha de Kea del mismo agente (por nombre), preferiendo la de la especie del paciente. */
function pickKeaFicha(agentName, keaAgents, speciesNorm) {
  const key = agentNameKey(agentName);
  if (!key || !Array.isArray(keaAgents)) return null;
  const candidates = keaAgents.filter((a) => agentNameKey(a.name) === key);
  if (candidates.length === 0) return null;
  const speciesRoot = (speciesNorm || '').slice(0, 5);
  return candidates.find((a) => (a.species || []).some((s) => speciesRoot && normalizeText(s).includes(speciesRoot))) || candidates[0];
}

/**
 * Agente del catálogo local con el mismo nombre (tolerante: "Distemper canino" ≈ "Virus de Distemper canino",
 * "Filarias diferenciadas (D. immitis...)" ≈ "Dirofilaria immitis, D. striata...").
 */
const LOCAL_AGENT_ALIASES = {
  'filarias diferenciadas': 'dirofilaria',
  'sida felina': 'inmunodeficiencia felina',
  'leucemia felina': 'leucemia felina',
  'hongos': 'hongos',
  'coronavirus enterico causante de pif': 'coronavirus felino',
  'genes de resistencia a tetraciclinas': 'tetraciclin',
};
function findLocalAgentByName(agentName, localAgents) {
  const key = agentNameKey(agentName);
  if (!key) return null;
  const pool = Array.isArray(localAgents) ? localAgents : [];
  const exact = pool.find((a) => agentNameKey(a.name) === key);
  if (exact) return exact;
  const contained = pool.find((a) => {
    const k = agentNameKey(a.name);
    return k && k.length >= 6 && key.length >= 6 && (k.includes(key) || key.includes(k));
  });
  if (contained) return contained;
  const alias = Object.entries(LOCAL_AGENT_ALIASES).find(([from]) => key.startsWith(from))?.[1];
  if (alias) return pool.find((a) => normalizeText(`${a.name} ${a.id || ''}`).includes(alias)) || null;
  return null;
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
  },
  // Hallazgos citológicos específicos (frotis / observaciones del hemograma)
  morulas: {
    roots: ['morula'],
    searchDiagnostics: true,
    defaultExplanation: 'Mórulas en leucocitos o plaquetas observadas en frotis: inclusiones bacterianas intracitoplasmáticas compatibles con Rickettsiales.'
  },
  microfilarias: {
    roots: ['microfilar'],
    searchDiagnostics: true,
    defaultExplanation: 'Microfilarias circulantes observadas en sangre periférica, compatibles con filariasis activa.'
  },
  piroplasmas: {
    roots: ['piroplasm'],
    searchDiagnostics: true,
    defaultExplanation: 'Piroplasmas intraeritrocitarios observados en frotis, compatibles con hemoparasitosis por protozoarios.'
  },
  hemoparasitos: {
    roots: ['hemoparasit', 'hemotropic'],
    searchDiagnostics: true,
    defaultExplanation: 'Hemoparásitos observados o sospechados en sangre periférica.'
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
    // Hallazgos de frotis (mórulas, microfilarias, piroplasmas): también se buscan en los métodos diagnósticos
    ...(matchedCatObj?.searchDiagnostics
      ? [String(agent.diagnosticMethods || ''), ...relatedInfs.map((r) => String(r.diagnosticMethods || ''))]
      : []),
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
   * Obtiene los agentes oficiales sincronizados desde Kea Tools (AGENTE_FICHA) con caché y fallback canónico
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

    // Fallback canónico oficial de los 34 agentes vinculados
    cachedSynchronizedAgents = OFFICIAL_KEA_AGENTS_DB || INFECTIOUS_AGENTS_DB;
    lastAgentsSyncTimestamp = now;
    return cachedSynchronizedAgents;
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
    const allAgentsMaster = [...(OFFICIAL_KEA_AGENTS_DB || []), ...(INFECTIOUS_AGENTS_DB || [])];
    cachedSynchronizedProfiles = QPCR_PROFILES_MASTER.map((profile) => {
      let resolvedAgents = [];
      if (profile.agentIds && profile.agentIds.length > 0) {
        resolvedAgents = profile.agentIds.map((agentId) => {
          const found = allAgentsMaster.find((a) => a.id === agentId || a.code === agentId);
          return found ? found.name : agentId;
        }).filter(Boolean);
      }

      if (resolvedAgents.length === 0 && Array.isArray(profile.agents) && profile.agents.length > 0) {
        resolvedAgents = profile.agents;
      }

      return {
        ...profile,
        agents: (resolvedAgents && resolvedAgents.length > 0) ? resolvedAgents : (profile.agents || []),
        price: profile.basePrice || profile.price,
      };
    });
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
    vitalSigns = null,
    clinicalNotes = [],
    patient = null,
  }) {
    // Cuadro hemático: lo escrito en esta solicitud prevalece campo a campo sobre lo guardado en el paciente
    const storedCuadro = patient?.cuadroHematico || patient?.medicalAdmission?.cuadroHematico || {};
    const cuadroHem = { ...storedCuadro };
    Object.entries(cuadroHematico || {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && String(value).trim() !== '') cuadroHem[key] = value;
    });

    // Constantes vitales: las de esta solicitud prevalecen sobre las guardadas en el paciente
    const storedVitals = patient?.vitalSigns || patient?.medicalAdmission?.vitalSigns || {};
    const effectiveVitals = { ...storedVitals };
    Object.entries(vitalSigns || {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && String(value).trim() !== '') effectiveVitals[key] = value;
    });

    // Texto libre de la evaluación clínica (examen físico, historia clínica, notas)
    const clinicalTexts = [
      ...(Array.isArray(clinicalNotes) ? clinicalNotes : [clinicalNotes]),
      { source: 'Examen físico', text: patient?.medicalAdmission?.physicalFindings || patient?.physicalFindings || '' },
    ];
    const hasRequestHistoryNotes = clinicalTexts.some((t) => t && typeof t === 'object' && t.source === 'Historia clínica' && String(t.text || '').trim());
    if (!hasRequestHistoryNotes) {
      clinicalTexts.push({ source: 'Historia clínica', text: patient?.medicalAdmission?.historiaClinica?.notes || '' });
    }

    const clinicalEvidence = deriveClinicalEvidence({
      species,
      vitalSigns: effectiveVitals,
      cuadroHematico: cuadroHem,
      clinicalTexts,
    });

    // Hallazgos elegidos por el médico + hallazgos derivados de constantes, hemograma y texto libre.
    // Un hallazgo derivado no se suma si su categoría ya fue registrada (evita contar dos veces lo mismo).
    const selectedTokens = extractCleanSymptomTokens([findings, symptoms]);
    const selectedCategories = categoriesOf(selectedTokens);
    const selectedNorms = new Set(selectedTokens.map(normalizeText));
    const derivedTokens = clinicalEvidence.tokens.filter((label) => {
      const cat = clinicalEvidence.evidence.find((e) => e.finding === label)?.category;
      return !selectedNorms.has(normalizeText(label)) && !(cat && selectedCategories.has(cat));
    });
    const uniqueRawTokens = [...selectedTokens, ...derivedTokens];
    const evidenceByFinding = new Map();
    clinicalEvidence.evidence.forEach((e) => {
      if (!e.scored) return;
      const list = evidenceByFinding.get(e.finding) || [];
      list.push(`${e.source}: ${e.detail}`);
      evidenceByFinding.set(e.finding, list);
    });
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

    const clinicalContextText = normalizeText([
      ...uniqueRawTokens,
      effectiveRiskFactors.otherRiskFactors || '',
      patient?.notes || '',
      clinicalEvidence.contextText,
    ].join(' '));
    const hasResistanceMention =
      clinicalContextText.includes('tetraciclina') ||
      clinicalContextText.includes('doxiciclina') ||
      clinicalContextText.includes('resistencia') ||
      clinicalContextText.includes('refractari');

    const hasReproMention =
      clinicalContextText.includes('abort') ||
      clinicalContextText.includes('infertil') ||
      clinicalContextText.includes('vaginal') ||
      clinicalContextText.includes('prepuc') ||
      clinicalContextText.includes('orquit') ||
      clinicalContextText.includes('piometr') ||
      clinicalContextText.includes('semen') ||
      clinicalContextText.includes('reproduc') ||
      clinicalContextText.includes('gestac');

    const evaluatedProfiles = masterProfiles.map((profile) => {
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

      // 3. RESOLUCIÓN DE AGENTES ESPECÍFICOS DE ESTE PERFIL
      // Los agentIds del perfil pertenecen al catálogo oficial local (APL-001 = Anaplasma, ...).
      // Las fichas de Kea (AGENTE_FICHA) reutilizan códigos APL-xxx con OTRA numeración, por lo que
      // se resuelve primero en el catálogo local y luego se enriquece con la ficha de Kea del mismo agente (por nombre).
      const allAgentsPool = [...(masterAgents || []), ...(OFFICIAL_KEA_AGENTS_DB || []), ...(INFECTIOUS_AGENTS_DB || [])];
      const localAgentsPool = [...(OFFICIAL_KEA_AGENTS_DB || []), ...(INFECTIOUS_AGENTS_DB || [])];
      let resolvedAgents = [];
      if (Array.isArray(profile.keaAgentNames) && profile.keaAgentNames.length > 0) {
        // Fuente oficial: tabla PERFIL_AGENTE de Kea (nombres de agente por perfil)
        const seenNames = new Set();
        resolvedAgents = profile.keaAgentNames.map((agName) => {
          const key = agentNameKey(agName);
          if (!key || seenNames.has(key)) return null;
          seenNames.add(key);
          const kea = pickKeaFicha(agName, masterAgents, speciesNorm);
          if (kea) return { ...kea, name: agName };
          const local = findLocalAgentByName(agName, localAgentsPool);
          if (local) return { ...local, name: agName };
          return {
            id: `pa-${key.replace(/[^a-z0-9]+/g, '-')}`,
            name: agName,
            group: 'Infeccioso',
            targetOrgans: '',
            transmission: '',
            symptomsDescription: '',
            labDescription: '',
            keywords: [normalizeText(agName)],
            vectors: [],
            sinFicha: true,
          };
        }).filter(Boolean);
      } else if (profile.agentIds && profile.agentIds.length > 0) {
        const seenAgentIds = new Set();
        resolvedAgents = profile.agentIds.map((agentId) => {
          const localAgent = localAgentsPool.find((a) => a.id === agentId || a.code === agentId);
          if (localAgent) return pickKeaFicha(localAgent.name, masterAgents, speciesNorm) || localAgent;
          return (masterAgents || []).find((a) => a.id === agentId || a.code === agentId);
        }).filter((a) => {
          if (!a) return false;
          const key = agentNameKey(a.name) || a.id;
          if (seenAgentIds.has(key)) return false;
          seenAgentIds.add(key);
          return true;
        });
      }

      if (resolvedAgents.length === 0 && Array.isArray(profile.agents) && profile.agents.length > 0) {
        resolvedAgents = profile.agents.map((agName) => {
          const cleanName = agName.replace(/\(.*?\)/g, '').trim().toLowerCase();
          const found = allAgentsPool.find((a) => {
            const aName = (a.name || '').toLowerCase();
            return aName === cleanName || aName.includes(cleanName) || cleanName.includes(aName);
          });
          return found || {
            id: agName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: agName,
            group: 'Infeccioso',
            targetOrgans: 'Sistémico',
            transmission: 'Contacto / Vectorial',
            symptomsDescription: '',
            labDescription: '',
            keywords: [agName.toLowerCase()],
            vectors: [],
          };
        });
      }

      const agentNames = resolvedAgents.length > 0
        ? resolvedAgents.map((a) => a.name)
        : (profile.agents && profile.agents.length > 0 ? profile.agents : []);

      // 4. ATRIBUCIÓN CAUSAL: ¿A qué se deben estos síntomas en el paciente?
      const symptomAttribution = [];
      const matchedAgentNames = new Set();
      const coveredSymptomsCount = new Set();
      const agentTokenMap = new Map(); // agente -> signos que explica (para el enfoque del panel)
      let totalExplainingHits = 0;

      uniqueRawTokens.forEach((symptomToken) => {
        const normToken = normalizeText(symptomToken);
        const explainingAgents = [];

        resolvedAgents.forEach((agent) => {
          const explanation = matchSymptomToAgent(symptomToken, agent);
          if (explanation) {
            if (!agentTokenMap.has(agent.name)) agentTokenMap.set(agent.name, new Set());
            agentTokenMap.get(agent.name).add(normToken);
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
            totalExplainingHits += 1;
          }
        });

        if (explainingAgents.length > 0) {
          symptomAttribution.push({
            symptom: symptomToken,
            evidence: evidenceByFinding.get(symptomToken) || [],
            explainingAgents,
          });
        }
      });

      // 5. CÁLCULO ESTRICTO Y CONTINUO DE COINCIDENCIA (%)
      const totalAgentsCount = Math.max(1, resolvedAgents.length || agentNames.length);
      const symptomCoverageRatio = uniqueRawTokens.length > 0 ? coveredSymptomsCount.size / uniqueRawTokens.length : 0;
      const agentRelevanceDensity = matchedAgentNames.size / totalAgentsCount;

      const pTypeNorm = normalizeText(profile.type || '');
      const pTitleNorm = normalizeText(profile.title || '');
      const isBroadProfile = pTypeNorm.includes('amplio') || pTypeNorm.includes('rutina') || pTitleNorm.includes('360') || pTitleNorm.includes('vector plus') || pTitleNorm.includes('feli vector');
      const isResistanceProfile = pTypeNorm.includes('resistencia') || pTitleNorm.includes('tetra r') || profile.code === 'P2' || profile.code === 'P3';
      const isReproProfile = pTypeNorm.includes('reproduc') || pTitleNorm.includes('repro') || profile.code === 'P12';
      const isExactSpecies = !profileSpeciesNorm.includes('amb') && !profileSpeciesNorm.includes('caninos y felinos') && !profileSpeciesNorm.includes('felinos y caninos');

      let preciseScore = 20;
      if (isAsymptomatic) {
        if (pTitleNorm.includes('360') || pTitleNorm.includes('rutina')) preciseScore = 82;
        else if (isBroadProfile) preciseScore = 76;
        else if (isResistanceProfile) preciseScore = hasResistanceMention ? 64 : 30;
        else if (isReproProfile) preciseScore = hasReproMention ? 62 : 42;
        else preciseScore = 58;
        preciseScore += Math.min(6, totalAgentsCount * 0.42);
      } else {
        // Paciente con signos: el puntaje base (signos, enfoque y síndrome) se calcula después,
        // comparando todos los perfiles (profileRanking.js). Aquí solo se acumulan las bonificaciones.
        preciseScore = 0;
      }
      const isRoutineProfile = pTypeNorm.includes('rutina') || pTitleNorm.includes('360');
      const rankingInput = {
        coveredTokens: Array.from(coveredSymptomsCount),
        agents: agentNames,
        agentTokens: Array.from(agentTokenMap.entries()).map(([name, set]) => [name, Array.from(set)]),
        totalAgents: totalAgentsCount,
        syndromeFit: syndromeFit(selectedSyndromesNorm, profileSyndromesNorm, isRoutineProfile, matchSyndromeTokens),
      };

      // 6. BONIFICACIONES POR FACTORES DE RIESGO EPIDEMIOLÓGICOS DEL EXCEL
      let epidemiologicalAlert = null;

      // Riesgo de Leptospira (agua estancada, lodo, roedores, rural)
      const hasLeptospiraInProfile = resolvedAgents.some((a) => a.group === 'LEPTOSPIRA');
      if (hasLeptospiraInProfile && hasWaterOrRuralRisk) {
        preciseScore += 2.6;
        epidemiologicalAlert = 'Paciente con exposición a aguas/lodo o entorno rural; alta correlación epidemiológica con Leptospira spp.';
      }

      // Riesgo de Filarias / Dirofilaria (viajes a la costa, mosquitos)
      const hasDirofilariaInProfile = resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia')));
      if (hasDirofilariaInProfile && hasTravelToMosquitoZone) {
        preciseScore += 2.6;
        epidemiologicalAlert = 'Paciente con historial de viaje a zona de impacto filarial/costera; alta correlación con Dirofilaria immitis y Wolbachia.';
      }

      // Riesgo de garrapatas (Rickettsiales, Babesia, Hepatozoon)
      const hasTickAgents = resolvedAgents.some((a) => (a.vectors || []).includes('garrapata'));
      if (hasTickAgents && hasTicksRisk) {
        preciseScore += 1.8;
        if (!epidemiologicalAlert) {
          epidemiologicalAlert = 'Paciente con exposición reportada a garrapatas (Rhipicephalus/Amblyomma); indicado para patógenos vectoriales.';
        }
      }

      // Riesgo de pulgas (Bartonella, Rickettsia felis, Mycoplasma felino)
      const hasFleaAgents = resolvedAgents.some((a) => (a.vectors || []).includes('pulga'));
      if (hasFleaAgents && hasFleasRisk) {
        preciseScore += 1.5;
      }

      // Toxoplasma con convivencia felina
      const hasToxoplasmaInProfile = resolvedAgents.some((a) => a.id === 'toxoplasma-gondii');
      if (hasToxoplasmaInProfile && (hasCatCohabitation || speciesNorm.includes('felin'))) {
        preciseScore += 1.3;
      }

      // Bonificación por Residencia del Tutor en zona de alta presión vectorial
      if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilariaInProfile)) {
        preciseScore += 1.6;
        if (!epidemiologicalAlert) {
          epidemiologicalAlert = `Residencia del tutor en ${residenceInfo.cityName || 'zona cálida/vectorial'}: predisposición epidemiológica a hemotrópicos (Ehrlichia, Babesia, Anaplasma, Hepatozoon) y filarias.`;
        }
      }

      // Bonificación por Residencia o acceso a entorno rural (Leptospira)
      if (residenceInfo.isRural && hasLeptospiraInProfile) {
        preciseScore += 1.4;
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
        if (hasViralOrPediatricTarget) preciseScore += 1.8;
        else if (isBroadProfile) preciseScore += 0.8;
      } else if (ageInfo.isSenior) {
        if (matchedSyndromes.length > 0 && hasTickAgents) preciseScore += 1.8;
        else if (isBroadProfile) preciseScore += 0.8;
      }

      if (isExactSpecies) preciseScore += 1.4;
      else preciseScore += 0.3;

      if (isResistanceProfile && !hasResistanceMention) {
        preciseScore -= 22;
      }
      if (isReproProfile && !hasReproMention) {
        preciseScore -= 18;
      }

      const isStrictlyRelevant = isAsymptomatic
        ? (!isResistanceProfile || hasResistanceMention) && (!isReproProfile || hasReproMention)
        : (
            (!isResistanceProfile || hasResistanceMention) &&
            (!isReproProfile || hasReproMention) &&
            (
              (selectedSyndromesNorm.length > 0 && uniqueRawTokens.length > 0 && (
                (matchedSyndromes.length > 0 && (coveredSymptomsCount.size > 0 || isBroadProfile)) ||
                (symptomCoverageRatio >= 0.75 && agentRelevanceDensity >= 0.35)
              )) ||
              (selectedSyndromesNorm.length > 0 && uniqueRawTokens.length === 0 && matchedSyndromes.length > 0) ||
              (selectedSyndromesNorm.length === 0 && uniqueRawTokens.length > 0 && (coveredSymptomsCount.size >= Math.min(2, uniqueRawTokens.length) || matchedAgentNames.size >= 2)) ||
              (selectedSyndromesNorm.length === 0 && uniqueRawTokens.length === 0)
            )
          );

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
        preciseScore,
        rankingInput,
        isStrictlyRelevant,
        agentRelevanceDensity,
        totalExplainingHits,
        matchedSyndromes,
        symptomAttribution, // "¿A qué se deben los síntomas del paciente?"
        totalReportedSymptoms: uniqueRawTokens.length,
        coveredSymptomsCount: coveredSymptomsCount.size,
        matchedAgents: Array.from(matchedAgentNames),
        clinicalRationale,
        epidemiologicalAlert,
        clinicalEvidence: clinicalEvidence.evidence,
        argumentacionClinica: getClinicalArgumentation(profile),
      };
    }).filter(Boolean);

    // Puntaje base comparando los perfiles compatibles entre sí (especificidad de cada signo)
    if (!isAsymptomatic) {
      const tokensNorm = Array.from(new Set(uniqueRawTokens.map(normalizeText)));
      const scores = scoreSymptomatic(evaluatedProfiles.map((item) => item.rankingInput), tokensNorm);
      evaluatedProfiles.forEach((item, idx) => {
        const s = scores[idx];
        item.preciseScore += s.base; // bonificaciones + base
        Object.assign(item, {
          signsExplained: s.signsExplained,
          signsTotal: s.signsTotal,
          specificSignsExplained: s.specificSignsExplained,
          specificSignsTotal: s.specificSignsTotal,
        });
      });
    }

    const strictMatches = evaluatedProfiles.filter((item) => item.isStrictlyRelevant);
    const partialMatches = strictMatches.length > 0
      ? strictMatches
      : evaluatedProfiles.filter((item) => item.matchedSyndromes.length > 0 || item.symptomAttribution.length > 0 || item.epidemiologicalAlert);
    const finalPool = partialMatches.length > 0 ? partialMatches : evaluatedProfiles;

    // Ordenar de mayor a menor coincidencia con desempate determinístico clínico
    finalPool.sort((a, b) => {
      if (b.preciseScore !== a.preciseScore) return b.preciseScore - a.preciseScore;
      if (b.matchedSyndromes.length !== a.matchedSyndromes.length) return b.matchedSyndromes.length - a.matchedSyndromes.length;
      if (b.coveredSymptomsCount !== a.coveredSymptomsCount) return b.coveredSymptomsCount - a.coveredSymptomsCount;
      if (b.agentRelevanceDensity !== a.agentRelevanceDensity) return b.agentRelevanceDensity - a.agentRelevanceDensity;
      return b.totalExplainingHits - a.totalExplainingHits;
    });

    // Porcentaje = puntaje real (sin tope artificial ni desempate forzado) + nivel de coincidencia
    return finalPool.map((item) => {
      const pct = toPercentage(item.preciseScore);
      const { preciseScore: _ps, isStrictlyRelevant: _isr, agentRelevanceDensity: _ard, totalExplainingHits: _teh, rankingInput: _ri, ...rest } = item;
      return {
        ...rest,
        matchPercentage: `${pct}%`,
        rawScore: pct,
        matchLevel: matchLevel(pct),
      };
    });
  },
};

export default qpcrService;
