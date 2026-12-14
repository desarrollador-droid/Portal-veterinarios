import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/qpcr`
  : (isLocalhost ? 'http://localhost:5000/api/qpcr' : null);

/**
 * Normalización de cadenas de texto para búsqueda y emparejamiento clínico
 */
export function norm(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function matchSyndromeTokens(sNorm, psNorm) {
  if (!sNorm || !psNorm) return false;
  const s = norm(sNorm);
  const ps = norm(psNorm);
  if (s === ps || s.includes(ps) || ps.includes(s)) return true;

  if (
    (s.includes('digestiv') || s.includes('hepatic') || s.includes('icter')) &&
    (ps.includes('digestiv') || ps.includes('hepatic') || ps.includes('icter'))
  ) {
    return true;
  }

  if (
    (s.includes('nefro') || s.includes('renal')) &&
    (ps.includes('nefro') || ps.includes('renal'))
  ) {
    return true;
  }

  const roots = [
    'derm', 'cutan', 'piel', 'cardio', 'oftalm', 'ocul', 'neuro',
    'hemotrop', 'icter', 'digest', 'hepat', 'nefro', 'renal', 'respirat',
    'filar', 'infecc', 'muscul', 'articul'
  ];

  for (const root of roots) {
    if (s.includes(root) && ps.includes(root)) return true;
  }
  return false;
}

export const CLINICAL_SYNDROMES_LIST = [
  { id: 'all', label: 'Todos los Síndromes', icon: '✨' },
  { id: 'Hemotrópico/Sistémico', label: 'Hemotrópico / Sistémico', icon: '🩸' },
  { id: 'Digestivo-Hepático', label: 'Digestivo-Hepático', icon: '🩺' },
  { id: 'Nefrológico', label: 'Síndrome Nefrológico', icon: '💧' },
  { id: 'Cardíaco', label: 'Cardíaco', icon: '🫀' },
  { id: 'Respiratorio', label: 'Respiratorio / Filarial', icon: '🫁' },
  { id: 'Neurológico', label: 'Neurológico / SNC', icon: '🧠' },
  { id: 'Ocular', label: 'Ocular / Oftálmico', icon: '👁️' },
  { id: 'Dermatológico / Cutáneo (Piel)', label: 'Dermatológico / Cutáneo', icon: '🩹' },
  { id: 'Infeccioso viral', label: 'Infeccioso Viral', icon: '🦠' },
];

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
  const normText = String(cityOrAddress).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const vectorZones = [
    'barranquilla', 'cartagena', 'santa marta', 'monteria', 'sincelejo', 'valledupar', 'riohacha',
    'uraba', 'cali', 'palmira', 'tulua', 'buenaventura', 'girardot', 'melgar', 'flandes', 'neiva',
    'ibague', 'espinal', 'villavicencio', 'yopal', 'llanos', 'bucaramanga', 'cucuta', 'barrancabermeja',
    'medellin', 'bello', 'itagui', 'envigado', 'antioquia', 'costa', 'caribe', 'pacifico', 'calido',
    'tropical', 'tolima', 'huila', 'valle', 'sucre', 'cordoba', 'cesar', 'magdalena', 'bolivar', 'atlantico',
    'guajira', 'meta', 'casanare', 'santander', 'norte de santander', 'pereira', 'armenia'
  ];

  const ruralKeywords = ['rural', 'finca', 'vereda', 'corregimiento', 'granja', 'hacienda', 'parcela', 'campo'];

  const isWarmOrVectorZone = vectorZones.some((vz) => normText.includes(vz));
  const isRural = ruralKeywords.some((rk) => normText.includes(rk));
  const matchedZone = vectorZones.find((vz) => normText.includes(vz)) || null;

  return {
    isWarmOrVectorZone,
    isRural,
    matchedZone,
    cityName: String(cityOrAddress).trim(),
  };
}

/**
 * Analiza y desglosa la cadena de matrices biológicas de un perfil en una lista atractiva de matrices
 */
export function parseProfileMatrices(matrixStr) {
  if (!matrixStr) {
    return {
      items: [{ text: 'Sangre en tubo tapa lila (EDTA)', icon: '🩸', tagBg: 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800' }],
      note: null,
    };
  }

  let mainPart = matrixStr;
  let notePart = null;

  const dotIndex = matrixStr.indexOf('. ');
  if (dotIndex !== -1) {
    mainPart = matrixStr.slice(0, dotIndex).trim();
    notePart = matrixStr.slice(dotIndex + 2).trim();
  } else if (matrixStr.toLowerCase().includes('en casos donde')) {
    const idx = matrixStr.toLowerCase().indexOf('en casos donde');
    mainPart = matrixStr.slice(0, idx).replace(/[.,;]$/, '').trim();
    notePart = matrixStr.slice(idx).trim();
  }

  // Dividir por ' y/o ' o ' y ' respetando paréntesis
  const rawTokens = [];
  let current = '';
  let inParen = false;

  for (let i = 0; i < mainPart.length; i++) {
    const char = mainPart[i];
    if (char === '(') inParen = true;
    else if (char === ')') inParen = false;

    if (!inParen) {
      if (mainPart.slice(i, i + 5).toLowerCase() === ' y/o ') {
        if (current.trim()) rawTokens.push(current.trim());
        current = '';
        i += 4;
        continue;
      } else if (mainPart.slice(i, i + 3).toLowerCase() === ' y ' && !mainPart.slice(i, i + 7).toLowerCase().includes(' y/o ')) {
        if (current.trim()) rawTokens.push(current.trim());
        current = '';
        i += 2;
        continue;
      }
    }
    current += char;
  }
  if (current.trim()) rawTokens.push(current.trim());

  // Si algún token contiene ', orina' o ', sangre' fuera de paréntesis
  const finalTokens = [];
  rawTokens.forEach((tok) => {
    const parts = tok.split(/,\s*(?=(?:orina|sangre|materia|l[ií]quido|hisopado|semen|biopsia)\b)/i);
    parts.forEach((p) => {
      if (p.trim()) finalTokens.push(p.trim());
    });
  });

  const items = finalTokens
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => {
      const low = text.toLowerCase();
      let icon = '🧪';
      let tagBg = 'bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 border-sky-200/80 dark:border-sky-800';

      if (low.includes('sangre') || low.includes('edta')) {
        icon = '🩸';
        tagBg = 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800';
      } else if (low.includes('orina')) {
        icon = '💧';
        tagBg = 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 border-amber-200/80 dark:border-amber-800';
      } else if (low.includes('cefalorraqu') || low.includes('lcr')) {
        icon = '🧠';
        tagBg = 'bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-300 border-purple-200/80 dark:border-purple-800';
      } else if (low.includes('fecal') || low.includes('rectal') || low.includes('materia')) {
        icon = '💩';
        tagBg = 'bg-amber-100 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 border-amber-300/80 dark:border-amber-700';
      } else if (low.includes('hisopado') || low.includes('secreci') || low.includes('gingival') || low.includes('ocular') || low.includes('nasal')) {
        icon = '🩹';
        tagBg = 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800';
      } else if (low.includes('semen') || low.includes('vaginal') || low.includes('prepucial') || low.includes('aborto')) {
        icon = '🔬';
        tagBg = 'bg-teal-50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-300 border-teal-200/80 dark:border-teal-800';
      } else if (low.includes('biopsia') || low.includes('tejido') || low.includes('espécimen') || low.includes('especimen')) {
        icon = '🧫';
        tagBg = 'bg-slate-100 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700';
      }

      const capitalized = text.charAt(0).toUpperCase() + text.slice(1);
      return { text: capitalized, icon, tagBg };
    });

  return {
    items: items.length > 0 ? items : [{ text: matrixStr, icon: '🧪', tagBg: 'bg-slate-50 text-slate-800 border-slate-200' }],
    note: notePart,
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

  // P6 FELI-VECTOR prioritario para evitar colisión con "joe" en su identificador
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

  // Fallback genérico para cualquier otro perfil molecular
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

// Re-exportamos la base de datos de agentes y perfiles desde la estructura canónica local
export {
  OFFICIAL_KEA_AGENTS_DB as LOCAL_INFECTIOUS_AGENTS_DB,
  OFFICIAL_KEA_AGENTS_DB,
  INFECTIOUS_AGENTS_DB,
  QPCR_PROFILES_MASTER as LOCAL_QPCR_PROFILES_MASTER,
  QPCR_GENERAL_OBSERVATION as LOCAL_QPCR_GENERAL_OBSERVATION,
} from '../data/qpcrKnowledgeBase.js';
import {
  OFFICIAL_KEA_AGENTS_DB as LOCAL_AGENTS,
  INFECTIOUS_AGENTS_DB,
  QPCR_PROFILES_MASTER as LOCAL_PROFILES,
  QPCR_GENERAL_OBSERVATION as LOCAL_OBSERVATION,
} from '../data/qpcrKnowledgeBase.js';
import { deriveClinicalEvidence, categoriesOf } from './clinicalEvidence.js';
import { syndromeFit, scoreSymptomatic, toPercentage, matchLevel } from '../utils/profileRanking.js';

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

      const normStr = norm(cleanPart);
      const stopWords = ['de', 'con', 'en', 'el', 'la', 'los', 'las', 'del', 'al', 'un', 'una', 'por', 'sin', 'que', 'se'];
      if (stopWords.includes(normStr)) return;

      if (!seenNorm.has(normStr)) {
        seenNorm.add(normStr);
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
  const normToken = norm(symptomToken);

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
      const normKey = norm(key);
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
  const agentNameNorm = norm(agent.name || '');
  const firstWord = agentNameNorm.split(' ')[0];
  const relatedInfs = (INFECTIOUS_AGENTS_DB || []).filter((inf) => {
    const infNameNorm = norm(inf.name);
    const idNorm = norm(inf.id);
    return (
      (firstWord && (infNameNorm.includes(firstWord) || idNorm.includes(firstWord))) ||
      (agent.id && (infNameNorm.includes(norm(agent.id)) || idNorm.includes(norm(agent.id))))
    );
  });

  for (const rAg of relatedInfs) {
    if (rAg.symptomExplanations) {
      for (const [k, exp] of Object.entries(rAg.symptomExplanations)) {
        const normK = norm(k);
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
  const combinedAgentText = norm([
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

export const qpcrApi = {
  /**
   * Obtiene la observación general preanalítica y clínica
   */
  getGeneralObservation() {
    return LOCAL_OBSERVATION;
  },

  /**
   * Obtiene todos los perfiles qPCR con sus nombres de agentes resueltos
   * Soporta filtrado opcional por síndrome clínico, especie y búsqueda textual
   */
  async getProfiles(params = {}) {
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/profiles`, { params, timeout: 3000 });
        if (response.data?.success && Array.isArray(response.data?.data)) {
          return response.data.data;
        }
      } catch (_) {}
    }

    // Sin backend se usa el catálogo local de perfiles (no se consulta la base de datos directamente)
    let list = LOCAL_PROFILES.map((p) => ({
      ...p,
      price: p.basePrice || p.price,
      agents: (p.agentIds && p.agentIds.length > 0)
        ? p.agentIds.map((id) => {
            const ag = LOCAL_AGENTS.find((a) => a.id === id);
            return ag ? ag.name : id;
          })
        : (p.agents || []),
    }));

    if (params.species && params.species !== 'all') {
      const sp = norm(params.species);
      list = list.filter((p) => {
        const pSp = norm(p.species || '');
        if (sp.includes('canin')) return pSp.includes('canin') || pSp.includes('amb');
        if (sp.includes('felin')) return pSp.includes('felin') || pSp.includes('amb');
        if (sp.includes('amb')) return pSp.includes('amb');
        return true;
      });
    }

    if (params.syndrome && params.syndrome !== 'all') {
      list = list.filter((p) =>
        (p.syndromes || []).some((s) => matchSyndromeTokens(s, params.syndrome))
      );
    }

    if (params.search && params.search.trim()) {
      const q = norm(params.search);
      list = list.filter((p) => {
        return (
          norm(p.title).includes(q) ||
          norm(p.code || '').includes(q) ||
          norm(p.nombrePlataformaPropuesto || '').includes(q) ||
          norm(p.nombreCesar || '').includes(q) ||
          norm(p.description).includes(q) ||
          norm(p.matrix || '').includes(q) ||
          (p.agents || []).some((ag) => norm(ag).includes(q)) ||
          (p.syndromes || []).some((syn) => norm(syn).includes(q))
        );
      });
    }

    return list;
  },

  /**
   * Filtra perfiles qPCR según los criterios clínicos desde el backend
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
    if (API_BASE_URL) {
      try {
        const response = await axios.post(`${API_BASE_URL}/filter-profiles`, {
          syndromes,
          findings,
          symptoms,
          species,
          isAsymptomatic,
          riskFactors,
          cuadroHematico,
          vitalSigns,
          clinicalNotes,
          patient,
        }, { timeout: 3500 });

        if (response.data && response.data.success && Array.isArray(response.data.data)) {
          return response.data.data;
        }
      } catch (err) {
        console.warn('Backend qPCR no disponible o error de red. Utilizando motor de inferencia local:', err.message);
      }
    }

    // Fallback local garantizado con algoritmo de atribución idéntico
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
    const selectedNorms = new Set(selectedTokens.map(norm));
    const derivedTokens = clinicalEvidence.tokens.filter((label) => {
      const cat = clinicalEvidence.evidence.find((e) => e.finding === label)?.category;
      return !selectedNorms.has(norm(label)) && !(cat && selectedCategories.has(cat));
    });
    const uniqueRawTokens = [...selectedTokens, ...derivedTokens];
    const evidenceByFinding = new Map();
    clinicalEvidence.evidence.forEach((e) => {
      if (!e.scored) return;
      const list = evidenceByFinding.get(e.finding) || [];
      list.push(`${e.source}: ${e.detail}`);
      evidenceByFinding.set(e.finding, list);
    });
    const syndsNorm = (syndromes || []).map(norm);
    const specNorm = norm(species);

    const effectiveRiskFactors = {
      ...(patient?.riskFactors || {}),
      ...(riskFactors || {}),
    };

    // Residencia del tutor (evaluación epidemiológica geográfica)
    const ownerCity = patient?.owner?.city || patient?.ownerCity || patient?.city || patient?.residencia || riskFactors?.city || '';
    const ownerAddress = patient?.owner?.address || patient?.ownerAddress || '';
    const combinedResidenceText = `${ownerCity} ${ownerAddress}`.trim();
    const residenceInfo = parseResidenceEpidemiology(combinedResidenceText);

    // Edad del paciente y clasificación etaria clínica (Pediátrico / Adulto / Geriátrico)
    const ageInfo = parseAgeStage(patient?.age || patient?.edad, patient?.birthDate || patient?.fechaNacimiento);

    const hasTicksRisk = Boolean(
      effectiveRiskFactors.parasiteExposure ||
      residenceInfo.isWarmOrVectorZone ||
      (effectiveRiskFactors.otherRiskFactors && norm(effectiveRiskFactors.otherRiskFactors).includes('garrapata'))
    );

    const hasFleasRisk = Boolean(
      effectiveRiskFactors.parasiteExposure ||
      residenceInfo.isWarmOrVectorZone ||
      (effectiveRiskFactors.otherRiskFactors && norm(effectiveRiskFactors.otherRiskFactors).includes('pulga'))
    );

    const hasWaterOrRuralRisk = Boolean(
      effectiveRiskFactors.outdoorWater ||
      effectiveRiskFactors.ruralAccess ||
      residenceInfo.isRural ||
      (effectiveRiskFactors.housingArea && norm(effectiveRiskFactors.housingArea).includes('rural')) ||
      (effectiveRiskFactors.housingType && norm(effectiveRiskFactors.housingType).includes('finca'))
    );

    const travelDetailsNorm = norm(effectiveRiskFactors.recentTravelDetails || '');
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
      ((effectiveRiskFactors.cohabitingSpecies && effectiveRiskFactors.cohabitingSpecies.some((s) => norm(s).includes('felin') || norm(s).includes('gato'))) ||
       (effectiveRiskFactors.otherRiskFactors && norm(effectiveRiskFactors.otherRiskFactors).includes('gato')))
    );

    const clinicalContextText = norm([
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

    const liveBaseProfiles = await qpcrApi.getProfiles();
    const sourceProfiles = (Array.isArray(liveBaseProfiles) && liveBaseProfiles.length > 0)
      ? liveBaseProfiles
      : LOCAL_PROFILES;

    const evaluated = sourceProfiles
      .filter((p) => {
        const pSpec = norm(p.species);
        return pSpec === 'ambos' || pSpec === specNorm || (specNorm.includes('canin') && pSpec.includes('canin')) || (specNorm.includes('felin') && pSpec.includes('felin'));
      })
      .map((p) => {
        const pSynds = (p.syndromes || []).map(norm);
        const matchedSyndromes = syndsNorm.filter((s) => pSynds.some((ps) => matchSyndromeTokens(s, ps)));

        const resolvedAgents = (p.agentIds || [])
          .map((id) => LOCAL_AGENTS.find((a) => a.id === id))
          .filter(Boolean);

        const symptomAttribution = [];
        const coveredSymptomsCount = new Set();
        const matchedAgentNames = new Set();
        const agentTokenMap = new Map(); // agente -> signos que explica (para el enfoque del panel)
        let totalExplainingHits = 0;

        uniqueRawTokens.forEach((symptomToken) => {
          const normToken = norm(symptomToken);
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

        const totalAgentsCount = Math.max(1, resolvedAgents.length || (p.agents || []).length);
        const symptomCoverageRatio = uniqueRawTokens.length > 0 ? coveredSymptomsCount.size / uniqueRawTokens.length : 0;
        const agentRelevanceDensity = matchedAgentNames.size / totalAgentsCount;

        const pTypeNorm = norm(p.type || '');
        const pTitleNorm = norm(p.title || '');
        const isBroadProfile = pTypeNorm.includes('amplio') || pTypeNorm.includes('rutina') || pTitleNorm.includes('360') || pTitleNorm.includes('vector plus') || pTitleNorm.includes('feli vector');
        const isResistanceProfile = pTypeNorm.includes('resistencia') || pTitleNorm.includes('tetra r') || p.code === 'P2' || p.code === 'P3';
        const isReproProfile = pTypeNorm.includes('reproduc') || pTitleNorm.includes('repro') || p.code === 'P12';

        const pSpecNorm = norm(p.species || '');
        const isExactSpecies = !pSpecNorm.includes('amb') && !pSpecNorm.includes('caninos y felinos') && !pSpecNorm.includes('felinos y caninos');

        let preciseScore = 20;
        if (isAsymptomatic) {
          if (pTitleNorm.includes('360') || pTitleNorm.includes('rutina')) preciseScore = 82;
          else if (isBroadProfile) preciseScore = 76;
          else if (isResistanceProfile) preciseScore = hasResistanceMention ? 64 : 30;
          else if (isReproProfile) preciseScore = hasReproMention ? 62 : 42;
          else preciseScore = 58;
          preciseScore += Math.min(6, totalAgentsCount * 0.42);
        } else {
          // Paciente con signos: el puntaje base se calcula después comparando todos los perfiles
          // (profileRanking.js). Aquí solo se acumulan las bonificaciones.
          preciseScore = 0;
        }
        const isRoutineProfile = pTypeNorm.includes('rutina') || pTitleNorm.includes('360');
        const rankingInput = {
          coveredTokens: Array.from(coveredSymptomsCount),
          agents: resolvedAgents.length > 0 ? resolvedAgents.map((a) => a.name) : (p.agents || []),
          agentTokens: Array.from(agentTokenMap.entries()).map(([name, set]) => [name, Array.from(set)]),
          totalAgents: totalAgentsCount,
          syndromeFit: syndromeFit(syndsNorm, pSynds, isRoutineProfile, matchSyndromeTokens),
        };

        let epidemiologicalAlert = null;
        if (resolvedAgents.some((a) => a.group === 'LEPTOSPIRA') && hasWaterOrRuralRisk) {
          preciseScore += 2.6;
          epidemiologicalAlert = 'Paciente con exposición a aguas/lodo o entorno rural; alta correlación epidemiológica con Leptospira spp.';
        }
        if (resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia'))) && hasTravelToMosquitoZone) {
          preciseScore += 2.6;
          epidemiologicalAlert = 'Paciente con historial de viaje a zona de impacto filarial/costera; alta correlación con Dirofilaria immitis y Wolbachia.';
        }
        const hasTickAgents = resolvedAgents.some((a) => (a.vectors || []).includes('garrapata'));
        if (hasTickAgents && hasTicksRisk) {
          preciseScore += 1.8;
          if (!epidemiologicalAlert) {
            epidemiologicalAlert = 'Paciente con exposición a garrapatas; alta sospecha de agentes hemotrópicos vectoriales.';
          }
        }
        const hasFleaAgents = resolvedAgents.some((a) => (a.vectors || []).includes('pulga'));
        if (hasFleaAgents && hasFleasRisk) {
          preciseScore += 1.5;
        }
        const hasToxoplasma = resolvedAgents.some((a) => a.id === 'toxoplasma-gondii');
        if (hasToxoplasma && (hasCatCohabitation || specNorm.includes('felin'))) {
          preciseScore += 1.3;
        }

        // Bonificación por residencia del tutor en zona de alta presión vectorial
        const hasDirofilaria = resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia')));
        if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilaria)) {
          preciseScore += 1.6;
          if (!epidemiologicalAlert) {
            epidemiologicalAlert = `Residencia del tutor en ${residenceInfo.cityName || 'zona cálida/vectorial'}: predisposición epidemiológica a hemotrópicos y filarias.`;
          }
        }

        // Bonificación por residencia o entorno rural (Leptospira)
        if (residenceInfo.isRural && resolvedAgents.some((a) => a.group === 'LEPTOSPIRA')) {
          preciseScore += 1.4;
          if (!epidemiologicalAlert) {
            epidemiologicalAlert = `Residencia en entorno rural/finca (${residenceInfo.cityName}): riesgo incrementado de Leptospira spp.`;
          }
        }

        // Bonificación por clasificación etaria (Edad del paciente)
        const hasViralOrPediatricTarget = resolvedAgents.some((a) => {
          const agNorm = norm(a.name || '');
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

        if (isExactSpecies) {
          preciseScore += 1.4;
        } else {
          preciseScore += 0.3;
        }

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
                (syndsNorm.length > 0 && uniqueRawTokens.length > 0 && (
                  (matchedSyndromes.length > 0 && (coveredSymptomsCount.size > 0 || isBroadProfile)) ||
                  (symptomCoverageRatio >= 0.75 && agentRelevanceDensity >= 0.35)
                )) ||
                (syndsNorm.length > 0 && uniqueRawTokens.length === 0 && matchedSyndromes.length > 0) ||
                (syndsNorm.length === 0 && uniqueRawTokens.length > 0 && (coveredSymptomsCount.size >= Math.min(2, uniqueRawTokens.length) || matchedAgentNames.size >= 2)) ||
                (syndsNorm.length === 0 && uniqueRawTokens.length === 0)
              )
            );

        let clinicalRationale = '';
        if (isAsymptomatic) {
          clinicalRationale = `Tamizaje molecular preventivo para paciente asintomático (${species}) enfocado en patógenos de la base de datos clínica.`;
        } else if (symptomAttribution.length > 0) {
          clinicalRationale = `Explica ${symptomAttribution.length} de los signos clínicos reportados a través de ${Array.from(matchedAgentNames).slice(0, 3).join(', ')} según la base de datos oficial.`;
        } else if (matchedSyndromes.length > 0) {
          clinicalRationale = `Recomendado para el abordaje de síndrome ${p.syndromes.join(' / ')} en ${species}.`;
        } else {
          clinicalRationale = 'Panel de diagnóstico molecular qPCR.';
        }

        if (ageInfo.isPediatric) {
          clinicalRationale += ` Priorizado por etapa pediátrica (${ageInfo.display}) con mayor susceptibilidad infecciosa.`;
        } else if (ageInfo.isSenior) {
          clinicalRationale += ` Considera factores de paciente senior (${ageInfo.display}) para descartar reactivación o cronicidad.`;
        }

        if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilaria)) {
          clinicalRationale += ` Ajustado por residencia en ${residenceInfo.cityName} (presión vectorial activa).`;
        }

        const agentNames = (resolvedAgents.length > 0)
          ? resolvedAgents.map((a) => a.name)
          : (p.agents && p.agents.length > 0 ? p.agents : []);

        return {
          ...p,
          price: p.basePrice,
          agents: agentNames,
          preciseScore,
          rankingInput,
          isStrictlyRelevant,
          matchedSyndromes,
          symptomAttribution,
          matchedAgents: Array.from(matchedAgentNames),
          totalExplainingHits,
          agentRelevanceDensity,
          clinicalRationale,
          epidemiologicalAlert,
          clinicalEvidence: clinicalEvidence.evidence,
          argumentacionClinica: getClinicalArgumentation(p),
        };
      });

    // Puntaje base comparando los perfiles compatibles entre sí (especificidad de cada signo)
    if (!isAsymptomatic) {
      const tokensNorm = Array.from(new Set(uniqueRawTokens.map(norm)));
      const scores = scoreSymptomatic(evaluated.map((item) => item.rankingInput), tokensNorm);
      evaluated.forEach((item, idx) => {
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

    const strictList = evaluated.filter((item) => item.isStrictlyRelevant);
    const filteredList = strictList.length > 0
      ? strictList
      : evaluated.filter((item) => item.matchedSyndromes.length > 0 || item.symptomAttribution.length > 0 || item.epidemiologicalAlert);
    const finalPool = filteredList.length > 0 ? filteredList : evaluated;

    finalPool.sort((a, b) => {
      if (b.preciseScore !== a.preciseScore) return b.preciseScore - a.preciseScore;
      if (b.matchedSyndromes.length !== a.matchedSyndromes.length) return b.matchedSyndromes.length - a.matchedSyndromes.length;
      if (b.symptomAttribution.length !== a.symptomAttribution.length) return b.symptomAttribution.length - a.symptomAttribution.length;
      if (b.agentRelevanceDensity !== a.agentRelevanceDensity) return b.agentRelevanceDensity - a.agentRelevanceDensity;
      return b.totalExplainingHits - a.totalExplainingHits;
    });

    // Porcentaje = puntaje real (sin tope artificial ni desempate forzado) + nivel de coincidencia
    return finalPool.map((item) => {
      const pct = toPercentage(item.preciseScore);
      const { preciseScore: _ps, isStrictlyRelevant: _isr, totalExplainingHits: _teh, agentRelevanceDensity: _ard, rankingInput: _ri, ...rest } = item;
      return {
        ...rest,
        matchPercentage: `${pct}%`,
        rawScore: pct,
        matchLevel: matchLevel(pct),
      };
    });
  },

  /**
   * Obtiene la base de datos de agentes infecciosos oficiales (a través del backend)
   */
  async getAgents(params = {}) {
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/agents`, { params, timeout: 3500 });
        if (response.data?.success && Array.isArray(response.data?.data)) {
          return response.data.data;
        }
      } catch (_) {}
    }

    // Sin backend se usa el catálogo local de agentes (no se consulta la base de datos directamente)
    return LOCAL_AGENTS;
  },
};

export default qpcrApi;
