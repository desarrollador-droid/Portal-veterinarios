import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/qpcr`
  : (isLocalhost ? 'http://localhost:5000/api/qpcr' : '/api/qpcr'); // en Vercel el backend vive en el mismo dominio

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

export const KEA_AGENTE_FICHA_URL = 'https://osd.kea.tools/api/v1/databases/AGENTE_FICHA/records?limit=100';
export const KEA_AGENTE_FICHA_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMDM4ZjU3ZDNlMDQ0MDdmY2Q5MDdmYWQyNTRhZDRlMDJkOWVhZWZiZTVmZmNiZDZiZWJiOGE2MTYxZWFiYzYxZTYyYTQ2N2RlMmMwMjk5ZTgiLCJpYXQiOjE3OTYyMzE4OTQuMDA1MDk3LCJuYmYiOjE3OTYyMzE4OTQuMDA1MTAxLCJleHAiOjE4Mjc3Njc4OTMuOTk2ODMxLCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.eoE2DRII-RHG2Kk_jiq_iOCmxjVPTrqm-_6Kh6pb_C6Fv-vRvsu6jnQDnbUjFPgGGBpxYJXGlP-OPo5k4dHg4G2x2mtfGddnpwQQ-n2nzujTMz8Ya0NFsZkuulh_Jn8DOzqsjp41qs_FI-a9Ny7nnGGQyxw4sNG0PbRWsVv68rcylznyn5o_znNf3h0dwF4MNBqOodZ1DX_-CGl2o2h6MA5xts4BZUYi2uuxC8fP3Ns8BIBfCK1WuqeBwrmESsQyJg7FKWkloQDpIKFeBI3v_xv7XoOfNwe0iRH3mSoOfekvTUokax6nbd2yv3p26cpLG6zhq5kitKXsTnsQjuunujp-Vz-G6JxbAiwtTZ4qAk7twTKgXYXD1Fj2WAeOhd06tivEGM4L1DSlOepc68i9XM3wTI_YQ4R1rzik9y23RXdk_jtRYGJJSe4pbKGVlydDq9zqa5P8Va7mlXomH_ydITWH0m9jGJ-SyMEAw0thc3Wsa5iqqDOG71ww4-27__SdTgY8UQL-w12cTiTO-M2skGn_rLEjvmYuKzPZJok7maiQUG_pUpM4YSqQOP4CuTM5SA8oWsFbp3WA_TspEIL-KgPB2MRDAxN3lJhTFtFErPVRIcKenSl-015gtJ31Flb8JWdi3FXoHjakxLR3goUTLne2ax0FYAjF_d-3BYE66W0';
export const KEA_AGENTE_FICHA_REFRESH_TOKEN = 'def502007df4b45144aaeeda3a9c9112000d403bd8be525eab3e40dfd4bde6cd596da95e9c1056006fc795face279ad2f30b0886b2ec217045e75775fce3c4c6e5a5ec71b1ef3408ef06ce5fd6fa968ce741935c11ec81320668a0d6227e140ed8ae857f3d19da26d2f3511d92a755b4ab3c82c6b833d9387b55eb5306e132dbe1ebe0558a9a763ee191cacb2bd39f368d68a8245fa5d4beb38aa7ebebc9d09cc663c2b912d7cba5c71cb02911f750d3f59f58424a6058b0486a56f74a59209537fcd43832df66b8bad1db866f934ee17becf5327892896de4345ed65310326fc65e026e28cd72f48ef11876583784f34e18409616f668017dcafcd75449a7121d7168d1697cfb1819f725d41c9c4e50415dabf03a232763f1a48faa525305e8e1968a9630c8747237cbb7d8ba01ab9035e7516018bc45a7673ddbfdffdffb71760618af942416443815abe8f40db74459ac064b249a5398306e3510c84babe3faeb6874ab704c193da5027bb9c1800929fa';

export const KEA_PERFILES_URL = 'https://osd.kea.tools/api/v1/databases/PERFIL/records?limit=100';
export const KEA_PERFILES_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMDFiNWZhODRkMjhjMjg1NWMyZjA0ODdiYmYyNTU4ZmY1NDhlM2E3NmQ0NWQ3Yjg1ZjFmNjMyZGQxMDhiYmQ2MjIzNjJlY2YwYWRlMjIzMWMiLCJpYXQiOjE3OTYxMzk0MjQuMjY2NDI2LCJuYmYiOjE3OTYxMzk0MjQuMjY2NDMsImV4cCI6MTgyNzY3NTQyNC4yNTg3NDksInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.WyXiGemxgXNwp1qLIOUIEwYlm7vuLPje3Rnh5ObY0HTmOq4nBk5ZNTuEuQaNlOtq2GB56W6vxiT3w6oIzIXIyX_u2uNAhoC1GFyCPe5OFPeSru9wWkls_Kn2yd-2V31U6THr_4sCnIn2hgGhLQlCx5Mu0GvsluqUNcf7ZHjJcQGP4YTffnnO2fQ0e4iD_5RApAhj3FN0vcV7u2D9d0fFEeTIqhz0Lw5ga9tuS1Kc5DEZrvA1zYG86Ro5ctu8AgOydaqTX1SNuIHInoke-_4eS-aYQlMbrY_sFZun7nUGkH9fwxVESAqWoaQ3yvCNlBw-LIbB8FMoRI-QA4SqGr2OR4qDw7feAEegfSI6rr9nptg__PdyvmF1M6mCoMw7CPeU6-l8kWvz4ndXU1_avj3u0Keqiuh4s8ooOJEQb5c4hLqoVJJeuE_rla7zV-GjJxQ4fDvk_fGWhtFsmBgvtdnvbrL0ogGFiH4BpEgnVh_WmMXRf21asjBb7wxxFs9KLtmbcu572NOpmg3IUfYEPweVRlVJDDWYMLmmJXlKoB1jaJXmn8Yog4bPZTd_FEd1QTp2Wv7kVhQ6oufwKXWIc2PfCX9bHkuyV9KavAfDjfqxdjZpTfcpn5QTsd5BOjljR235NQQoURq8hFwLfQMY_sgO0w80gK8zckLzMY6ePgiz80A';

export const KEA_PERFIL_AGENTE_URL = 'https://osd.kea.tools/api/v1/databases/PERFIL_AGENTE';
export const KEA_PERFIL_AGENTE_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMDdkYTE1YmFmNGUwYWRmZjRhNzY2ZThkZGY2ZDlmOGFlMjhjYmM5YTY1NDFhNTY4OTdmZWM3M2E0ODRjZWNhYjA1ZTQ3ZWI2ODY4OGY1Y2EiLCJpYXQiOjE3OTYzMjExMTEuMzA2NzA0LCJuYmYiOjE3OTYzMjExMTEuMzA2NzA3LCJleHAiOjE4Mjc4NTcxMTEuMjk3NzY5LCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.aIUaqNaU9PoZaUSIbuQO91lhVJEzOC1aLcc8gc14TQwATfm4UyCiOBLaG9T4xFBN5mpd2rmXhtV8uzgBvrfQzQfqNF946muj1tpSWJZnRw2k6YkC4EixC_7CSjArqLfyoV_dTUFBHlrOVnDJBXDvyC3NQKdYTq7ymeCNGBKd1pLy4F3KO3kE4fDHfDz_cXlGfUVJ3S8HMRVD2mmhi_cJOUVpaM8VM_tbUPiekowfczHAMnv-AlmTv-awqm7eIxqjtnwJmHyK-sQTSYiXY7tPI4X68sSdtDjkkcG4ntTPDhUGwN8YETyZvSQ4YFUSdwQoBMEfYEiW56qoFe9hwnvs8HFYKVoIYF3OlBV-Bkpm2gaJ1sGMZjQAit54nXquRoe-hVz3sxcWYeExOgQN9z06lUNPik9Yu1R9fsryzzAf19aHbZ4TdKTAJsWLWYtYl5Xygle6KSYYY_4TVFKSXSpQ7JT65cpJ_67wAEndnp-7hZMK4rCWLp5igfwPN-n-53roKmc1boqqKMxmS9niinnbgMS4R2XRSaAzTzWrfki1qSIVhEgvPgY-InUlavdSRj_gdP80imbUSdvDwByvGhdo14pi9RZjDa_8Mo3M4HU6fAL8ufoz_NUopffyylI4NUvFj7UajBwc_QYZU41wyAc7TuvV45AQWKsDxNXUWr4ljl4';

export const KEA_LISTA_PRECIOS_URL = 'https://osd.kea.tools/api/v1/databases/LISTA_PRECIOS/records?limit=100';
export const KEA_LISTA_PRECIOS_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMmQ5M2U5N2Q3MDQ3ODdiNTY2M2ZjMTE4ZjJhZDNlZTVhNWQzZDYzMzQzYjZhODczZTY4NzI5YzY5YjJmMGU2NTdmYjA3Zjg0NmZiMWY3NTUiLCJpYXQiOjE3OTYxNTM2MTAuMjk4NjU3LCJuYmYiOjE3OTYxNTM2MTAuMjk4NjYsImV4cCI6MTgyNzY4OTYxMC4yOTA3NDQsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.IkeLlkacrHLDeXLuNw2SIs2QIWVlu-cHfpsa_9bGSaBVyDTHSfHhWagyBC7SI4yiVpqfBNC6JVjZ53Eka0Z2C8qsDVI2nWY3WVVeniN0g2h4N56sMMPdBkOzOd_3nhAFVVhTCCoyCCK4JEAoO8aMP76OhIthT6CXqwLbbvKCe0RxnKanyg4H6VAPWwmy0ruGwDybZg1nvipPchmdGaqLrp3_m_kZ3PlGhRobrY0g4PvD8R3Xy8FZqA50nDFwrGNl8C7sqDbMMFCWytLqQsvXoYtQKYfwV_oYtpFjl3CknBbZ75KDkdkGvh1zpIOmfXDu72DlvxuxgpPZBOEpkL0ih4mfNeiLwLd8CKeekWtq0cvX61nZ3df1qZHALXCZCh7nxlQAFhsiO747KW14nQhrqANCs0R4TED8y1pY-XTldAhTUMkOOKDCKtM0pZV6uWt4KZS3YG75YgeeQ_ofdtmti8RNM743CCg4fgT_BRsjM9X6pHRCkwOCMfRLDUI1CtN_d1QQHflYsqcC8jrYrgvVHjkPCmea-Uqw3L22GqPNK3w6oTIKM6C3WE6qjuI1YF2mQI5xmrz2FmNofFRK3AfKX9qvqGcFg8xaKNqPQ2JS_GgbOp1oi2PXkcONMcXq5GiQVZhDKWhFyxjC3jjLUIbgFMOSXZh8r1mnBY7VL38VRis';

const resolveListaPrecioForProfile = (profileRecord, priceRecords = []) => {
  if (!profileRecord || !Array.isArray(priceRecords) || priceRecords.length === 0) return null;
  const rawIdPerfil = String(profileRecord.ID_PERFIL || profileRecord.id_perfil || '').trim().toUpperCase();
  const nombrePlataforma = norm(profileRecord.NOMBRE_PLATAFORMA || profileRecord.NOMBRE_PLATAFORMA_PROPUESTO || '');
  const nombreBase = norm(profileRecord.NOMBRE || profileRecord.NOMBRE_CESAR || '');
  const todayIso = new Date().toISOString().split('T')[0];

  const candidates = priceRecords.filter((pr) => {
    if (!pr || typeof pr !== 'object') return false;
    if (String(pr.ESTADO || 'activo').toLowerCase().trim() === 'inactivo') return false;
    const vigenteDesde = pr.VIGENTE_DESDE ? String(pr.VIGENTE_DESDE).split('T')[0] : '';
    const vigenteHasta = pr.VIGENTE_HASTA ? String(pr.VIGENTE_HASTA).split('T')[0] : '';
    if (vigenteDesde && vigenteDesde > todayIso) return false;
    if (vigenteHasta && vigenteHasta < todayIso) return false;

    const prId = String(pr.ID_PERFIL || '').trim().toUpperCase();
    const prNombre = norm(pr.NOMBRE_PERFIL || '');
    return (rawIdPerfil && prId && prId === rawIdPerfil) ||
      (nombrePlataforma && prNombre && prNombre === nombrePlataforma) ||
      (nombreBase && prNombre && prNombre === nombreBase);
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const aPrice = parseInt(String(a.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, ''), 10) || 0;
    const bPrice = parseInt(String(b.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, ''), 10) || 0;
    if ((bPrice > 0) !== (aPrice > 0)) return bPrice > 0 ? 1 : -1;
    const aActive = String(a.ESTADO || '').toLowerCase().trim() === 'activo';
    const bActive = String(b.ESTADO || '').toLowerCase().trim() === 'activo';
    if (bActive !== aActive) return bActive ? 1 : -1;
    const aGen = !a.SEGMENTO_CLIENTE || String(a.SEGMENTO_CLIENTE).toLowerCase().trim() === 'general';
    const bGen = !b.SEGMENTO_CLIENTE || String(b.SEGMENTO_CLIENTE).toLowerCase().trim() === 'general';
    if (bGen !== aGen) return bGen ? 1 : -1;
    return String(b.VIGENTE_DESDE || '').localeCompare(String(a.VIGENTE_DESDE || ''));
  });
  return candidates[0];
};


let cachedAgentsMemory = null;
let lastAgentsFetchTimestamp = 0;
let cachedProfilesMemory = null;
let lastProfilesFetchTimestamp = 0;
let agenteFichaCooldownUntil = 0;
let keaRateLimitUntil = 0;
let inflightAgentsPromise = null;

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
    items: items.length > 0 ? items : [{ text: matrixStr, icon: '🧪', tagBg: 'bg-slate-50 dark:bg-[#1c1636] text-slate-800 dark:text-slate-100 border-slate-200 dark:border-[#36295c]' }],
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
} from '../../../../../shared/qpcrKnowledgeBase.js';
import {
  OFFICIAL_KEA_AGENTS_DB as LOCAL_AGENTS,
  INFECTIOUS_AGENTS_DB,
  QPCR_PROFILES_MASTER as LOCAL_PROFILES,
  QPCR_GENERAL_OBSERVATION as LOCAL_OBSERVATION,
} from '../../../../../shared/qpcrKnowledgeBase.js';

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

    let list = null;
    const now = Date.now();
    const forceRefresh = params.refresh === 'true' || params.refresh === true;
    if ((!forceRefresh && cachedProfilesMemory && now - lastProfilesFetchTimestamp < 15000) || now < keaRateLimitUntil) {
      list = cachedProfilesMemory ? [...cachedProfilesMemory] : null;
    } else {
      try {
        const fetchAllPerfilAgentes = async () => {
          const allRows = [];
          let offset = 0;
          const limit = 100;
          while (true) {
            const paRes = await fetch(`${KEA_PERFIL_AGENTE_URL}/records?limit=${limit}&offset=${offset}`, {
              headers: {
                'Authorization': `Bearer ${KEA_PERFIL_AGENTE_TOKEN}`,
                'Accept': 'application/json',
              },
            });
            if (!paRes.ok) return allRows;
            const paJson = await paRes.json();
            const paRows = Array.isArray(paJson) ? paJson : (paJson.data || paJson.records || []);
            if (!Array.isArray(paRows) || paRows.length === 0) break;
            allRows.push(...paRows);
            const total = Number(paJson?.meta?.total);
            if (paRows.length < limit || (Number.isFinite(total) && allRows.length >= total)) break;
            offset += limit;
          }
          return allRows;
        };

        const [res, priceRes, perfilAgenteRecords] = await Promise.all([
          fetch(KEA_PERFILES_URL, {
            headers: {
              'Authorization': `Bearer ${KEA_PERFILES_TOKEN}`,
              'Accept': 'application/json',
            },
          }),
          fetch(KEA_LISTA_PRECIOS_URL, {
            headers: {
              'Authorization': `Bearer ${KEA_LISTA_PRECIOS_TOKEN}`,
              'Accept': 'application/json',
            },
          }).catch(() => null),
          fetchAllPerfilAgentes().catch(() => []),
        ]);

        if (res.status === 429 || priceRes?.status === 429) {
          keaRateLimitUntil = Date.now() + 60 * 1000;
        }

        let priceRecords = [];
        if (priceRes && priceRes.ok) {
          const priceJson = await priceRes.json();
          priceRecords = Array.isArray(priceJson) ? priceJson : (priceJson.data || priceJson.records || []);
        }

        if (res.ok) {
          const json = await res.json();
          const records = Array.isArray(json) ? json : (json.data || json.records || []);
          if (Array.isArray(records) && records.length > 0) {
            const hasPlatform = records.some(
              (r) => String(r.UBICACION || '').toLowerCase().trim() === 'plataforma' ||
                     String(r.ID_PERFIL || '').toUpperCase().startsWith('PPL-')
            );
            const activeRecords = records.filter((r) => {
              const isActive = String(r.ESTADO || 'activo').toLowerCase().trim() !== 'inactivo';
              if (!isActive) return false;
              if (!hasPlatform) return true;
              return String(r.UBICACION || '').toLowerCase().trim() === 'plataforma' ||
                     String(r.ID_PERFIL || '').toUpperCase().startsWith('PPL-');
            });

            list = activeRecords.map((rec) => {
              const rawIdPerfil = String(rec.ID_PERFIL || rec.id_perfil || '').trim();
              const nombreCesar = String(rec.NOMBRE || rec.NOMBRE_CESAR || '').trim();
              const nombrePropuesto = String(rec.NOMBRE_PLATAFORMA || rec.NOMBRE_PLATAFORMA_PROPUESTO || nombreCesar || '').trim();
              const numMatch = rawIdPerfil.match(/(\d+)/);
              const targetCode = numMatch ? `P${parseInt(numMatch[1], 10)}` : '';
              const canonical = LOCAL_PROFILES.find(
                (p) =>
                  (targetCode && p.code && p.code.toUpperCase() === targetCode.toUpperCase()) ||
                  (nombrePropuesto && norm(p.title) === norm(nombrePropuesto)) ||
                  (nombreCesar && norm(p.title) === norm(nombreCesar))
              );
              const matchedPriceRec = resolveListaPrecioForProfile(rec, priceRecords);
              const rawListaPriceStr = String(matchedPriceRec?.PRECIO_IVA_INCLUIDO ?? '').replace(/[^0-9]/g, '');
              const parsedListaPrice = rawListaPriceStr ? parseInt(rawListaPriceStr, 10) : NaN;
              const hasListaPrice = !isNaN(parsedListaPrice) && parsedListaPrice >= 0;
              const rawPerfilPriceStr = String(rec.PRECIO_IVA_INCLUIDO_2026 ?? '').replace(/[^0-9]/g, '');
              const parsedPerfilPrice = rawPerfilPriceStr ? parseInt(rawPerfilPriceStr, 10) : NaN;
              const effectivePrice = hasListaPrice
                ? parsedListaPrice
                : (!isNaN(parsedPerfilPrice) && parsedPerfilPrice > 0)
                ? parsedPerfilPrice
                : (canonical?.basePrice ?? canonical?.price ?? 0);
              const baseObj = canonical || {
                id: nombrePropuesto ? nombrePropuesto.toLowerCase().replace(/[^a-z0-9]+/g, '-') : `p-${rec.id}`,
                code: targetCode || `P${rec.id || 'X'}`,
                syndromes: ['Hemotrópico/Sistémico'],
                agents: [],
                samples: [{ name: rec.MATRIZ_MUESTRA || 'Muestra biológica', desc: 'Recipiente estéril' }],
              };

              // Priorizar los agentes oficiales de la base de datos PERFIL_AGENTE (sin duplicados)
              const normIdUpper = rawIdPerfil.toUpperCase();
              const seenPaKeys = new Set();
              const liveAgentsFromPerfilAgente = [];
              if (Array.isArray(perfilAgenteRecords) && normIdUpper) {
                perfilAgenteRecords.forEach((pa) => {
                  const paPerfilId = String(pa?.ID_PERFIL || pa?.id_perfil || '').trim().toUpperCase();
                  if (paPerfilId !== normIdUpper) return;
                  const agName = String(pa.AGENTE || pa.NOMBRE || pa.agente || '').trim();
                  const dedupKey = norm(agName).replace(/\.+$/, '');
                  if (!agName || !dedupKey || seenPaKeys.has(dedupKey)) return;
                  seenPaKeys.add(dedupKey);
                  liveAgentsFromPerfilAgente.push(agName);
                });
              }

              // Los agentes de un perfil salen SOLO de PERFIL_AGENTE (Kea); el catálogo local no aporta agentes.
              const resolvedAgents = liveAgentsFromPerfilAgente;

              return {
                ...baseObj,
                ...(matchedPriceRec ? {
                  idPrecio: matchedPriceRec.ID_PRECIO || null,
                  precioListaEstado: matchedPriceRec.ESTADO || '',
                  segmentoCliente: matchedPriceRec.SEGMENTO_CLIENTE || 'general',
                  precioFuente: hasListaPrice ? 'LISTA_PRECIOS' : 'CATALOGO_BASE',
                } : {}),
                keaRecordId: rec.id || null,
                idPerfil: rawIdPerfil || baseObj.code,
                title: nombrePropuesto || baseObj.title,
                name: nombrePropuesto || baseObj.title,
                nombreCesar: nombreCesar || baseObj.nombreCesar || baseObj.title,
                nombrePlataformaPropuesto: nombrePropuesto || baseObj.nombrePlataformaPropuesto || baseObj.code,
                species: (rec.ESPECIE && rec.ESPECIE !== 'Por definir') ? rec.ESPECIE : (baseObj.species || 'Felinos y Caninos'),
                ecoEpidemiology: rec.ECO_EPIDEMIOLOGIA || baseObj.ecoEpidemiology || '',
                labFindings: rec.HALLAZGOS_LABORATORIO || baseObj.labFindings || '',
                matrix: rec.MATRIZ_MUESTRA || baseObj.matrix || '',
                sampleSummary: rec.MATRIZ_MUESTRA || baseObj.sampleSummary || '',
                cultivoAsociado: rec.CULTIVO_ASOCIADO || baseObj.cultivoAsociado || '',
                basePrice: effectivePrice,
                price: effectivePrice,
                priceFormatted: (hasListaPrice || effectivePrice > 0) ? `$${effectivePrice.toLocaleString('es-CO')}` : (baseObj.priceFormatted || 'Por cotizar'),
                agents: resolvedAgents,
                agentIds: [],
                estado: rec.ESTADO || 'activo',
                ubicacion: rec.UBICACION || 'plataforma',
              };
            });
            cachedProfilesMemory = list;
            lastProfilesFetchTimestamp = now;
          }
        }
      } catch (err) {
        console.warn('[qpcrApi] No se pudo consultar PERFIL / LISTA_PRECIOS directamente, usando catálogo local:', err.message);
      }
    }

    if (!list) {
      list = LOCAL_PROFILES.map((p) => ({
        ...p,
        price: p.basePrice || p.price,
        // Sin Kea no hay agentes: el catálogo local no es fuente de agentes.
        agents: [],
        agentIds: [],
      }));
    }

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
    const cuadroHem = (cuadroHematico && cuadroHematico.hasCuadroHematico)
      ? cuadroHematico
      : (patient?.cuadroHematico || cuadroHematico || {});
    const autoFindingsFromCuadro = [];
    if (cuadroHem.hematocrito && parseFloat(cuadroHem.hematocrito) < (norm(species).includes('felin') ? 25 : 37)) {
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

    const liveBaseProfiles = await qpcrApi.getProfiles();
    const sourceProfiles = (Array.isArray(liveBaseProfiles) && liveBaseProfiles.length > 0)
      ? liveBaseProfiles
      : LOCAL_PROFILES;

    // Agentes válidos = solo los de Kea (AGENTE_FICHA). La base local es únicamente teoría de apoyo (enriquecimiento).
    const keaAgentsPool = await qpcrApi.getAgents().catch(() => []);
    const localTheoryPool = [...LOCAL_AGENTS, ...(INFECTIOUS_AGENTS_DB || [])];
    const findRichAgentByName = (agName, allAgentsPool) => {
      const fullNorm = norm(agName).replace(/[.,;]+$/g, '').trim();
      const cleanBase = fullNorm.replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();

      const exact = allAgentsPool.find((a) => {
        const aFull = norm(a.name || '').replace(/[.,;]+$/g, '').trim();
        const aClean = aFull.replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();
        return aFull === fullNorm || (cleanBase && aClean === cleanBase);
      });
      if (exact) return exact;

      if (fullNorm.includes('fiv') || fullNorm.includes('sida felina')) {
        return allAgentsPool.find((a) => norm(a.name).includes('fiv') || norm(a.id).includes('fiv'));
      }
      if (fullNorm.includes('felv') || fullNorm.includes('leucemia felina')) {
        return allAgentsPool.find((a) => norm(a.name).includes('felv') || norm(a.id).includes('felv'));
      }
      if (fullNorm.includes('pif')) {
        return allAgentsPool.find((a) => norm(a.name).includes('pif') || norm(a.id).includes('pif'));
      }
      if (fullNorm.includes('filaria') || fullNorm.includes('immitis')) {
        return allAgentsPool.find((a) => norm(a.name).includes('dirofilaria') || norm(a.name).includes('immitis'));
      }
      if (fullNorm.includes('herpesvirus felino') || fullNorm.includes('fhv')) {
        return allAgentsPool.find((a) => norm(a.id).includes('herpesvirus-felino') || norm(a.name).includes('herpesvirus felino'))
          || allAgentsPool.find((a) => norm(a.name).includes('herpesvirus') && !norm(a.name).includes('canino'));
      }
      if (fullNorm.includes('herpesvirus canino')) {
        return allAgentsPool.find((a) => norm(a.name).includes('herpesvirus canino'));
      }
      if (fullNorm.includes('pentatrichomona')) {
        return allAgentsPool.find((a) => norm(a.name).includes('pentatrichomona'));
      }
      if (fullNorm.includes('trichomona')) {
        return allAgentsPool.find((a) => {
          const n = norm(a.name);
          return n.includes('trichomona') && !n.includes('pentatrichomona');
        });
      }

      if (cleanBase.length >= 4) {
        const partial = allAgentsPool.find((a) => {
          const aClean = norm(a.name || '').replace(/\(.*?\)/g, '').replace(/\bspp\.?/g, '').trim();
          return aClean.length >= 4 && (aClean.includes(cleanBase) || cleanBase.includes(aClean));
        });
        if (partial) return partial;
      }
      return null;
    };

    return sourceProfiles
      .filter((p) => {
        const pSpec = norm(p.species);
        return pSpec === 'ambos' || pSpec === specNorm || (specNorm.includes('canin') && pSpec.includes('canin')) || (specNorm.includes('felin') && pSpec.includes('felin'));
      })
      .map((p) => {
        const pSynds = p.syndromes.map(norm);
        const matchedSyndromes = syndsNorm.filter((s) => pSynds.some((ps) => matchSyndromeTokens(s, ps)));

        let resolvedAgents = [];
        if (Array.isArray(p.agents) && p.agents.length > 0) {
          const seenAgentNorms = new Set();
          p.agents.forEach((agName) => {
            const rawName = String(agName || '').trim();
            const dedupKey = norm(rawName).replace(/\.+$/, '');
            if (!rawName || !dedupKey || seenAgentNorms.has(dedupKey)) return;
            seenAgentNorms.add(dedupKey);
            const keaFound = findRichAgentByName(rawName, Array.isArray(keaAgentsPool) ? keaAgentsPool : []);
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
                    symptomsDescription: '',
                    labDescription: '',
                    keywords: [rawName.toLowerCase()],
                    vectors: [],
                  }
            );
          });
        }
        if (resolvedAgents.length === 0 && p.agentIds && p.agentIds.length > 0) {
          resolvedAgents = p.agentIds
            .map((id) => (Array.isArray(keaAgentsPool) ? keaAgentsPool : []).find((a) => a.id === id))
            .filter(Boolean);
        }

        const symptomAttribution = [];
        const coveredSymptomsCount = new Set();
        const matchedAgentNames = new Set();

        uniqueRawTokens.forEach((symptomToken) => {
          const normToken = norm(symptomToken);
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

        let score = 45;
        if (matchedSyndromes.length > 0) score += 32;
        if (isAsymptomatic) {
          score = p.type === 'Amplio' ? 95 : 88;
        } else if (uniqueRawTokens.length > 0) {
          score += Math.round((coveredSymptomsCount.size / uniqueRawTokens.length) * 18);
        } else if (matchedSyndromes.length > 0) {
          score = p.type === 'Amplio' ? 94 : 87;
        }

        let epidemiologicalAlert = null;
        if (resolvedAgents.some((a) => a.group === 'LEPTOSPIRA') && hasWaterOrRuralRisk) {
          score += 5;
          epidemiologicalAlert = 'Paciente con exposición a aguas/lodo o entorno rural; alta correlación epidemiológica con Leptospira spp.';
        }
        if (resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia'))) && hasTravelToMosquitoZone) {
          score += 5;
          epidemiologicalAlert = 'Paciente con historial de viaje a zona de impacto filarial/costera; alta correlación con Dirofilaria immitis y Wolbachia.';
        }
        const hasTickAgents = resolvedAgents.some((a) => (a.vectors || []).includes('garrapata'));
        if (hasTickAgents && hasTicksRisk) {
          score += 3;
          if (!epidemiologicalAlert) {
            epidemiologicalAlert = 'Paciente con exposición a garrapatas; alta sospecha de agentes hemotrópicos vectoriales.';
          }
        }
        const hasFleaAgents = resolvedAgents.some((a) => (a.vectors || []).includes('pulga'));
        if (hasFleaAgents && hasFleasRisk) {
          score += 3;
        }

        // Bonificación por residencia del tutor en zona de alta presión vectorial
        const hasDirofilaria = resolvedAgents.some((a) => a.group === 'NEMÁTODOS' || (a.id && a.id.includes('wolbachia')));
        if (residenceInfo.isWarmOrVectorZone && (hasTickAgents || hasFleaAgents || hasDirofilaria)) {
          score += 4;
          if (!epidemiologicalAlert) {
            epidemiologicalAlert = `Residencia del tutor en ${residenceInfo.cityName || 'zona cálida/vectorial'}: predisposición epidemiológica a hemotrópicos y filarias.`;
          }
        }

        // Bonificación por residencia o entorno rural (Leptospira)
        if (residenceInfo.isRural && resolvedAgents.some((a) => a.group === 'LEPTOSPIRA')) {
          score += 4;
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
          if (hasViralOrPediatricTarget || p.type === 'Amplio') {
            score += 4;
          }
        } else if (ageInfo.isSenior) {
          if (p.type === 'Amplio' || (matchedSyndromes.length > 0 && hasTickAgents)) {
            score += 4;
          }
        }

        if (matchedAgentNames.size >= 2) {
          score = Math.min(99, score + 2);
        }
        score = Math.min(99, Math.max(50, score));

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

        // Matiz clínico por edad
        if (ageInfo.isPediatric) {
          clinicalRationale += ` Priorizado por etapa pediátrica (${ageInfo.display}) con mayor susceptibilidad infecciosa.`;
        } else if (ageInfo.isSenior) {
          clinicalRationale += ` Considera factores de paciente senior (${ageInfo.display}) para descartar reactivación o cronicidad.`;
        }

        // Matiz clínico por residencia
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
          matchPercentage: `${score}%`,
          rawScore: score,
          matchedSyndromes,
          symptomAttribution,
          matchedAgents: Array.from(matchedAgentNames),
          clinicalRationale,
          epidemiologicalAlert,
          argumentacionClinica: getClinicalArgumentation(p),
        };
      })
      .sort((a, b) => b.rawScore - a.rawScore);
  },

  /**
   * Obtiene la base de datos de agentes infecciosos oficiales sincronizados desde Kea Tools
   * Prioriza la base de datos AGENTE_FICHA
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

    const now = Date.now();
    if (cachedAgentsMemory && (now - lastAgentsFetchTimestamp < 5 * 60 * 1000)) {
      return cachedAgentsMemory;
    }

    if (inflightAgentsPromise) {
      return inflightAgentsPromise;
    }

    inflightAgentsPromise = (async () => {
      try {
        // 1. Intentar consultar AGENTE_FICHA directamente (si no está en enfriamiento por 401/429)
        if (Date.now() >= agenteFichaCooldownUntil && Date.now() >= keaRateLimitUntil) {
          try {
            const resFicha = await fetch(KEA_AGENTE_FICHA_URL, {
              headers: {
                'Authorization': `Bearer ${KEA_AGENTE_FICHA_TOKEN}`,
                'Accept': 'application/json',
              },
            });
            if (resFicha.ok) {
              const d = await resFicha.json();
              const records = Array.isArray(d) ? d : (d.data || d.records || []);
              if (Array.isArray(records) && records.length > 0) {
                const mapped = records.map((rec) => {
                  const rawId = String(rec.ID_AGENTE || rec.id_agente || rec.CODIGO || '').trim();
                  const aplId = rawId
                    ? (rawId.startsWith('APL-') || rawId.includes('-') ? rawId : `APL-${String(rawId).padStart(3, '0')}`)
                    : `FICHA-${String(rec.id || 1).padStart(3, '0')}`;
                  const nombreRaw = String(rec.NOMBRE || rec.AGENTE || rec.PATOGENO || '').trim();
                  const localMatch = LOCAL_AGENTS.find((a) =>
                    (rawId && (a.id === aplId || a.idAgente === aplId)) ||
                    (nombreRaw && norm(a.name).includes(norm(nombreRaw).replace(/\bspp\.?/g, '').trim()))
                  ) || {};
                  const nombre = nombreRaw || localMatch.name || '';
                  const tipoMuestra = String(rec.TIPO_MUESTRA || rec.MATRIZ || localMatch.sampleType || 'Sangre EDTA').trim();
                  const grupo = String(rec.GRUPO || rec.FAMILIA || localMatch.group || 'Infeccioso').trim();
                  return {
                    ...localMatch,
                    id: aplId,
                    idAgente: aplId,
                    name: nombre,
                    group: grupo,
                    sampleType: tipoMuestra,
                    tipoMuestra: tipoMuestra,
                    matrix: tipoMuestra,
                    diagnosticMethods: String(rec.DIAGNOSTICO || tipoMuestra).trim(),
                    targetOrgans: String(rec.ORGANOS_BLANCO || localMatch.targetOrgans || 'Sistémico').trim(),
                    symptomsDescription: String(rec.SIGNOS_CLINICOS || rec.SINTOMAS || localMatch.symptomsDescription || '').trim(),
                    labDescription: String(rec.HALLAZGOS_LABORATORIO || rec.LABORATORIO || localMatch.labDescription || '').trim(),
                    estado: String(rec.ESTADO || 'activo').toLowerCase(),
                    source: 'Kea Tools AGENTE_FICHA',
                  };
                });
                cachedAgentsMemory = mapped;
                lastAgentsFetchTimestamp = Date.now();
                return mapped;
              }
            } else if (resFicha.status === 401 || resFicha.status === 403) {
              agenteFichaCooldownUntil = Date.now() + 10 * 60 * 1000;
              console.warn(`[qpcrApi] AGENTE_FICHA devolvió HTTP ${resFicha.status}; usando catálogo local durante 10 min.`);
            } else if (resFicha.status === 429) {
              keaRateLimitUntil = Date.now() + 60 * 1000;
            }
          } catch (err) {
            console.warn('[qpcrApi] No se pudo consultar AGENTE_FICHA directamente:', err.message);
          }
        }

        // Kea es la única fuente de agentes: si falla se reutiliza el último resultado válido de Kea, nunca el catálogo local.
        // Se marca la hora para evitar ráfagas de reintentos.
        lastAgentsFetchTimestamp = Date.now();
        return Array.isArray(cachedAgentsMemory) ? cachedAgentsMemory : [];
      } finally {
        inflightAgentsPromise = null;
      }
    })();

    return inflightAgentsPromise;
  },
};

export default qpcrApi;
