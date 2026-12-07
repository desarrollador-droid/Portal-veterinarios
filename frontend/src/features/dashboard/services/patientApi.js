import axios from 'axios';

const isLocalhost = typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/patients`
  : (isLocalhost ? 'http://localhost:5000/api/patients' : '/api/patients'); // en Vercel el backend vive en el mismo dominio

import { hasReportedAllergy, getAllergyDisplay, isNegativeAllergyText } from '../utils/allergyHelpers.js';
export { hasReportedAllergy, getAllergyDisplay, isNegativeAllergyText };

export const PATIENT_STATUSES = [
  'activo',
  'pendiente por atención',
  'en tratamiento',
  'en observación',
  'en recuperación',
  'estable',
  'critico',
  'internado',
  'dado de alta',
  'fallecido',
  'inactivo',
];

import { MOCK_PATIENTS_SCENARIOS } from '../data/mockPatientsData.js';

/**
 * TOGGLE DE PAUSA DE BASE DE DATOS Y KEA TOOLS
 * Cuando es TRUE, la aplicación opera en modo demostración 100% visual e interactiva
 * con datos quemados realistas (múltiples escenarios, estados, órdenes en seguimiento y resultados).
 * Toda creación o edición persiste en localStorage para que no se pierdan datos al recargar.
 * Para reactivar las conexiones reales, solo cambiar este valor a FALSE.
 */
export const PAUSE_DATABASE_CONNECTION = false;
export const DEMO_STORAGE_KEY = 'vetlab_demo_patients_v4';

export const getStoredMockPatients = () => {
  if (typeof window === 'undefined') return [...MOCK_PATIENTS_SCENARIOS];
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Demo Mode] Error al leer pacientes de localStorage:', e);
  }
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(MOCK_PATIENTS_SCENARIOS));
  } catch (_) {}
  return [...MOCK_PATIENTS_SCENARIOS];
};

export const saveStoredMockPatients = (patients) => {
  localPatientsStore = [...patients];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(patients));
    } catch (e) {
      console.warn('[Demo Mode] Error al guardar pacientes en localStorage:', e);
    }
  }
  return patients;
};

export const resetDemoPatients = () => {
  return saveStoredMockPatients(MOCK_PATIENTS_SCENARIOS);
};

let localPatientsStore = getStoredMockPatients();

export const KEA_API_URL = 'https://osd.kea.tools/api/v1/databases/PACIENTE/records';
export const KEA_BEARER_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiODY1MDgxOTRmZmUxYTQxZmVjYzNlMmJlNDhjY2YzN2JkNGY4YWY0Yjc2OWE0ZjY3ZTgyMjIxMzE2OTlhZDNhNWE2Mjk1ZTNmYzVhNGUzZGQiLCJpYXQiOjE3OTU4MTAwMDguMDY0MTE5LCJuYmYiOjE3OTU4MTAwMDguMDY0MTIyLCJleHAiOjE4MjczNDYwMDguMDU0NjM1LCJzdWIiOiI0Iiwic2NvcGVzIjpbImtlYS5kYXRhYmFzZSJdfQ.ru1fPi6dGiDaoz9Y5Fouq6AmbE3_bUpOghTG5DC93uEizRIk02F8KgBdSASDAuzC3VeL9cyxfQKwiMvcl9qjGu6BrDWR1keCAuaH2fz7tmDxJR2EnOKYyc9f0-h5aYSivcndKdK5CZqgutDkl-ndS7eXDKHATZnnxEiuEI5DsuliHIUihY7vOtgj5XVWgqZSmMmStcvX8znnVyR_TPmlmyoCTCgvrSaKkpDxeLtT4HnzoxOPBP8frNt57QGnQfhxpjrPeMlAAEoZIwfsATO-2RDfyyeL3Js5DlPZdPQ6YxGpRT_kZ9vUkq6ypmeUfNN_5m2xh3V5vpdG-SzAPSwXX3IM6O4oB4Kqn3NLhRhjPwJx4HFc4VzdL3yiipHSTqTX2TWKX-1rW4bcNoxWcA3UcX-U_mVuyr0R_x1Vejq1WDSlHk8zxHndOwRfqnqIYUjRkV2tR5q3zFBFouJEbwl7cETWVmQYuHalM8StLMq756oeFYo_Ca0DU2kBmUjGosL0vJQW8IY-6x9hiJdghWOurLPGZW7Az5PBxoLPVZOxsQyz1s5ZKIlUJp3l_NRcj48LQuyQwS8chhgGfQT8PLZSN1fl0L35ztpS3bLBciiPeQ-4_yKTQUqCj_YNeiuZlTIm34NZPpii_rJM2HHih8hqRlPgUiVvJsdXDBSzgWKUGK0';

let hasInitialKeaSyncCompleted = false;
let initialSyncPromise = null;

export const ensureKeaSynced = async () => {
  if (PAUSE_DATABASE_CONNECTION || hasInitialKeaSyncCompleted) return;
  if (!initialSyncPromise) {
    initialSyncPromise = patientApi.syncKea().catch((err) => {
      console.warn('[Kea DB PACIENTE] Error en sincronización inicial:', err.message);
    }).finally(() => {
      hasInitialKeaSyncCompleted = true;
    });
  }
  await initialSyncPromise;
};

export const KEA_SOLICITUDES_URL = 'https://osd.kea.tools/api/v1/databases/SOLICITUD_MUESTRA/records';
export const KEA_SOLICITUDES_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiMzczZWY5ZWM4MDljYzUzYjViNDQxNGUzNjFkNWZmOWY0ODc4NjE4NDVhMDg5MzYyZjk5ZGNjYjdjZmNkZmNkZmQ2ZWIxNGI4MzI4OWFjYjkiLCJpYXQiOjE3OTYwNjkxNTcuNTMzNzgsIm5iZiI6MTc5NjA2OTE1Ny41MzM3ODUsImV4cCI6MTgyNzYwNTE1Ny41MjYxMjMsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.fV7owuo2sgSaVTMwlrkVYlUUzRmxPZkgONOVIl40p4gAWlzKQ6sXVICGyV1262UHRoW7k9ZMTgzowfhQlC3ZKF0z00p9fIE93262lXXUpe7UNh2VjxXJgp0LCTedfo-QN0KAitJvjZ_C2Q24UASn6AY3Z9TIX6lsM9Di_aVzwNc9ietPkBgWbGix244dY1kFMZXOMoaRDnijAGxgVo2O4ftbrdzo1ipUrRd_sy4pt_uCJB0NbqtCJeUpukERo6rCQ18LYbtdK77vKKswvz7hGn8KL4jUEYuSPldpzeEnOfTtXFHNaWUTf-S3BsISvqnnHK7PYtYPkT1CoKY3qXHiEEyCXfGbGHfwNyuCWxEByqmObuUTNz_wUuSYvuue4sCYMqVOYJ8KKvycoaYTZaDzDQ0Yib6SbmOHHaeIDj-MSgF7Njbgx_E7ahkKYN17pB8hH66BDCzuPOQZ2dxS7ymsXjdjE-UoLfdNYJQDlUJJwstr4iB84gx0BVDQ1sUXxnk-ze8ZzRSM75CXEczFe2IJk7WGx9Pgj7YoOu5DHkRs7d3-Ex-XW_h0mpt-CGyeajAK0SWHDbxuBT-v2baPfpGoADaXpoQDrnm3GxX4uDRmsC8ROjwMNsE6WYzEqkROiltn4-dVEjuura4n-W-4j-k0LJd2-HvSDSdGfsD8OFZFf0s';
export const KEA_SOLICITUDES_REFRESH_TOKEN = 'def50200bf3ebc9a952381f17cd406fa0999c43bdd7778ed9e8f20faf7cfdb434222c438b2303ead35e0f56edad9c771096e4b8cba239dd1a2d4b9d0a210e1bd4f66e30ee3b39196914061cdda62e3d87b2352258cd6182d25c14aefbe083225d6be6bf2b41d0670680649a7fb4e17537aba72c304de15dace67a67d4ab1d3b0ddc97ed6bafaaa06d3941285dda4ffa3f18e04d382d11de29c49c3dc67facfcab4333dd5bd4e0371a01b32cb8c2b4bfe7d5f04100f15c448bbe37f17ad498605f94dd57a89a5d0bebd8a05a5f2acf64e501bbedce7e4ff4194f310a7d1a4a428bbeb8273cb3194258151ff25e3858908f28405cd36d5c865313c1adbc8939967cb11407982f34bafcd27e57e3840e85603fd11cb118259105d9d8780e9a70c1e14177b5e820fd281829f54f01701a6bd1e349a973cb4ac85169deae1d55d03d572fb5b7840acfc806980da29a07b8151bab84cef2f94a09aabd3e799a9753f1678e2795dcd32b7137bec311570f80c6c3c15';
export const KEA_SOLICITUD_FORM_URL = 'https://osd.kea.tools/api/forms/external-submissions/t3BvqfP7d4LLWehJ9hnRfVjjJDyW4zFKI8dtbKORj7DbW81IsX3BMYhzPSLi7b1T';
export const KEA_SOLICITUD_FORM_TOKEN = '3691ef2cdc409c3e0cc6998884fb87ebe59e6f9e2c53510df5602c86ff0195da';
export const KEA_ESTADO_MUESTRA_URL = 'https://osd.kea.tools/api/v1/databases/ESTADO_MUESTRA/records';
export const KEA_ESTADO_MUESTRA_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiZThmYzRmNWI0ZDk1NzdmNjZiN2IxYjA5OWVmMGNmZjQyMjIxNDFjMDc4NDQwYzViOWIwNTU0OGRjMjhmMGIxOTg0MTZlYzQ0OWYzNjczOTciLCJpYXQiOjE3OTYyMjk3NTIuNjQ0NzYsIm5iZiI6MTc5NjIyOTc1Mi42NDQ3NjMsImV4cCI6MTgyNzc2NTc1Mi42MzgyODYsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.mSslijBTbICiiWcbm1SsSbd78nTW5rFlP73d3BP5QzHLzgbkXR7Px4-zEhQBNf_X88-2z0-gqUcuI8epRPOVAIYNhdlz5_UnMKeXBm9gHMdKbnbZLZyULsJJY_ldWqbBXuOzPeZpb3oHk7nr2E2RL6pNX_eLD3fZKRE1y6v9tGB4J-U8-1Bz9Y12xWV23SV9cLXJJgr3kGUyORlboAPtyAZzDAj9r7fo0p_4fM2MJXswCl_BwrvEak5w1f_M6Gz3h38nxVI7EuT5QFYfGshZ6ZLsR9NMaLYMBT7ZBh7krfLjoE6zLgHPq8DjGKbsS6ePJElG4ntTuboFuo1wCgmH4pAG8MYbG_JDT67Q8bbrxpND72fArgjQU6S-Lx4UMFkpUTx1HrpsZ7irKeDwdFG89zafY6r8Mt0CD9Dkv9YJpDOSOWnK2BkX8tNHqFRtMdtAYf7ZuyrpzHjDhKTtJob128q32sZXXy-4s1XpPgWSG3lBtdfSD0PjSYgiRSlz5GtHu53oZg9c37J91KNLI9ZFX053ccz0DA8ziFEMp2NnUWFIv8EGeDlOL1-V5Vg_O0X8FUSFSn-4j-9h7i3HGm2Hwahd9aPc9uZkZWDwkUd4RicbKPm4Q3gK0tsbjb8ZZqLIhC1CqAmJ02DDTgv8sQBIiOjOtqFcX5peZKg9xHbC39w';

const DEFAULT_ESTADO_MUESTRA_CATALOG = [
  { id: 1, NOMBRE: 'Orden creada', ORDEN: 1, NOMBRE_VISIBLE: 'Solicitud creada', VISIBLE_MV: true },
  { id: 2, NOMBRE: 'En tránsito', ORDEN: 2, NOMBRE_VISIBLE: '', VISIBLE_MV: false },
  { id: 3, NOMBRE: 'Recibida en laboratorio', ORDEN: 3, NOMBRE_VISIBLE: 'Muestra recibida', VISIBLE_MV: true },
  { id: 8, NOMBRE: 'Parcial', ORDEN: 4, NOMBRE_VISIBLE: 'Parcial', VISIBLE_MV: true },
  { id: 4, NOMBRE: 'En proceso analítico', ORDEN: 5, NOMBRE_VISIBLE: 'En análisis qPCR', VISIBLE_MV: true },
  { id: 5, NOMBRE: 'Retenida', ORDEN: 6, NOMBRE_VISIBLE: '', VISIBLE_MV: false },
  { id: 6, NOMBRE: 'Resultado emitido', ORDEN: 7, NOMBRE_VISIBLE: 'Resultado enviado', VISIBLE_MV: true },
  { id: 7, NOMBRE: 'Cancelada', ORDEN: 8, NOMBRE_VISIBLE: 'Cancelada', VISIBLE_MV: true },
];

let cachedEstadoMuestraCatalog = null;
let lastEstadoMuestraTs = 0;
let lastLocalSolSyncTs = 0;
let localSolRateLimitUntil = 0;
let inflightLocalSolSync = null;

export const fetchEstadoMuestraFromKea = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && cachedEstadoMuestraCatalog && now - lastEstadoMuestraTs < 300000) {
    return cachedEstadoMuestraCatalog;
  }
  try {
    const res = await fetch(`${KEA_ESTADO_MUESTRA_URL}?limit=100`, {
      headers: { Authorization: `Bearer ${KEA_ESTADO_MUESTRA_TOKEN}`, Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        cachedEstadoMuestraCatalog = json.data;
        lastEstadoMuestraTs = now;
        return cachedEstadoMuestraCatalog;
      }
    }
  } catch (err) {
    console.warn('[Kea DB ESTADO_MUESTRA] Aviso al consultar estados:', err.message);
  }
  return cachedEstadoMuestraCatalog || DEFAULT_ESTADO_MUESTRA_CATALOG;
};

export const resolveKeaSampleStatus = (estadoRaw, catalog = DEFAULT_ESTADO_MUESTRA_CATALOG, prevStep = 0, prevVisibleLabel = '') => {
  const normText = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const rawText = String(estadoRaw || '').trim();
  const norm = normText(rawText);
  const list = Array.isArray(catalog) && catalog.length > 0 ? catalog : DEFAULT_ESTADO_MUESTRA_CATALOG;
  const matched = list.find((it) => normText(it.NOMBRE) === norm || (it.NOMBRE_VISIBLE && normText(it.NOMBRE_VISIBLE) === norm));
  const stepLabels = ['Solicitud creada', 'Muestra recibida', 'En análisis qPCR', 'Resultado enviado'];
  const safePrev = typeof prevStep === 'number' && prevStep >= 0 && prevStep <= 3 ? prevStep : 0;

  if (matched && matched.VISIBLE_MV === false) {
    const orden = Number(matched.ORDEN) || 0;
    const safeStep = orden <= 2 ? 0 : Math.min(safePrev, 2);
    const fallbackLabel = orden <= 2
      ? 'Solicitud creada'
      : (prevVisibleLabel && !['en transito', 'retenida'].includes(normText(prevVisibleLabel))
          ? prevVisibleLabel
          : stepLabels[safeStep]);
    return { currentStep: safeStep, visibleLabel: fallbackLabel, keaEstado: matched.NOMBRE || rawText, isCancelled: false };
  }
  if (norm.includes('cancelad') || Number(matched?.ORDEN) === 8) {
    return { currentStep: safePrev, visibleLabel: matched?.NOMBRE_VISIBLE || 'Cancelada', keaEstado: matched?.NOMBRE || rawText || 'Cancelada', isCancelled: true };
  }
  if (norm.includes('resultado emitido') || norm.includes('resultado enviado') || Number(matched?.ORDEN) === 7) {
    return { currentStep: 3, visibleLabel: matched?.NOMBRE_VISIBLE || 'Resultado enviado', keaEstado: matched?.NOMBRE || rawText, isCancelled: false };
  }
  if (norm.includes('proceso analitico') || norm.includes('analisis qpcr') || Number(matched?.ORDEN) === 5) {
    return { currentStep: 2, visibleLabel: matched?.NOMBRE_VISIBLE || 'En análisis qPCR', keaEstado: matched?.NOMBRE || rawText, isCancelled: false };
  }
  if (norm.includes('parcial') || Number(matched?.ORDEN) === 4) {
    return { currentStep: 1, visibleLabel: matched?.NOMBRE_VISIBLE || 'Parcial', keaEstado: matched?.NOMBRE || rawText, isCancelled: false };
  }
  if (norm.includes('recibida en laboratorio') || norm.includes('muestra recibida') || Number(matched?.ORDEN) === 3) {
    return { currentStep: 1, visibleLabel: matched?.NOMBRE_VISIBLE || 'Muestra recibida', keaEstado: matched?.NOMBRE || rawText, isCancelled: false };
  }
  return { currentStep: 0, visibleLabel: matched?.NOMBRE_VISIBLE || 'Solicitud creada', keaEstado: matched?.NOMBRE || rawText || 'Orden creada', isCancelled: false };
};

export const KEA_PROPIETARIOS_URL = 'https://osd.kea.tools/api/v1/databases/PROPIETARIO/records';
export const KEA_PROPIETARIOS_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIzIiwianRpIjoiZWQ2YWMyZWUwYzE4Njk0ZTU3ODE5Mjc1MjhkYzQ4MzJiMjhmMWI1MjlhNzE1ZjllNjVjNTBhZTViOWQxZDM1NWViM2ZiZjk0Y2Q0MTZlOTQiLCJpYXQiOjE3OTU4MTA4OTIuNTA4NDgsIm5iZiI6MTc5NTgxMDg5Mi41MDg0ODQsImV4cCI6MTgyNzM0Njg5Mi41MDI1MjMsInN1YiI6IjQiLCJzY29wZXMiOlsia2VhLmRhdGFiYXNlIl19.G5lzfGOcxFv9nxy7NSh3v7El24jcJUzsxt14Y5LDzTptbIh9_udkwjhbtwaWOcrgMJOqSQMAvn3kAWNZBUf4qyhiRcjK2xakphuq4_JnG1H5fMqibOinWbozfH7tudyCWTK1uMfQwH0OgaJuKzIU4wSyZkU-1dqKgqSPo_jkEw1sjEL-D5MXnnfocb6qbdW61ZeRC1WG4KX4vHSFCE8kHx-j1zxWB0JHK-91AvpwbsRUWGbJcErM7nf92W0r3WAWL8gH0NgsGu_ETZ2pcmVQq44jYwFFExp2rVnPf_MFmkFzqiqOJb3MHIV5ikmAZtgWnzl27auhw0iHmfv-sDToxtxpE9tgIg3urN26LnCjU1MuBw6OuArwAsPXvQsYUAB35n1L3jQ-7OZdQYbahZTlY7xEhAkkEfZVigECkgWRTwWpYKc4H7bI5GbFz1wQnObFIhBYSA96WHmYZvoVajSPBFILSELy_jAEn2YAdmlMapetszDDmkabmkejJhC6EjpKZ7hGjtkYA4AgyBnc4H8Q8wR3GvC866OKcxQvLWygoBLOt6a-gHtGU8Kcei_cy1amfiNS1tbfywAD1Lx4ZHNfglTd2hF3DMRYoGRVXVKHaSioZCoVKnF6JFFZqrKlZyXdn2R1BaQ9MF65-BeDIFqo6K9m20CYBUQG3UkY94ll4ss';

let cachedOwnersMap = null;
let lastOwnersFetchTimestamp = 0;

export const fetchOwnersMapFromKea = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && cachedOwnersMap && now - lastOwnersFetchTimestamp < 30000) {
    return cachedOwnersMap;
  }
  try {
    const res = await fetch(`${KEA_PROPIETARIOS_URL}?limit=100`, {
      headers: {
        Authorization: `Bearer ${KEA_PROPIETARIOS_TOKEN}`,
        Accept: 'application/json',
      },
    });
    if (res.ok) {
      const json = await res.json();
      const map = new Map();
      (json.data || []).forEach((p) => {
        if (p.CODIGO) {
          map.set(String(p.CODIGO).trim(), p);
          map.set(String(p.CODIGO).trim().toLowerCase(), p);
        }
        if (p.id) {
          map.set(String(p.id), p);
        }
        if (p.NUMERO_DOCUMENTO) {
          map.set(String(p.NUMERO_DOCUMENTO).trim(), p);
        }
        if (p.NOMBRE) {
          const fullName = `${p.NOMBRE} ${p.APELLIDOS || ''}`.trim();
          map.set(fullName.toLowerCase(), p);
          map.set(fullName, p);
          map.set(String(p.NOMBRE).trim().toLowerCase(), p);
        }
      });
      cachedOwnersMap = map;
      lastOwnersFetchTimestamp = now;
      return map;
    }
  } catch (err) {
    console.warn('[Kea DB PROPIETARIO] Aviso al consultar tabla PROPIETARIO:', err.message);
  }
  return cachedOwnersMap || new Map();
};

export const buildOwnerKeaPayload = (data, nit = '900000001') => {
  const rawFullName = data.ownerName || data.owner?.name || '';
  const firstName = data.ownerFirstName || data.owner?.firstName || (typeof rawFullName === 'string' && rawFullName ? rawFullName.split(' ')[0] : '') || data.firstName || 'Tutor';
  const lastName = data.ownerLastName || data.owner?.lastName || (typeof rawFullName === 'string' && rawFullName ? rawFullName.split(' ').slice(1).join(' ') : '') || data.lastName || 'General';
  const docType = (data.ownerDocumentType || data.documentType || data.owner?.documentType || 'CC').toUpperCase().replace(/[^A-Z]/g, '') || 'CC';
  const docNum = String(data.ownerDocumentNumber || data.documentNumber || data.owner?.documentNumber || Date.now().toString().slice(-8)).replace(/[^0-9A-Za-z-]/g, '');
  const code = data.ownerCode || data.code || data.owner?.code || (docNum ? `PROP-${docNum}` : `PROP-${Date.now().toString().slice(-6)}`);
  const dept = data.ownerDepartment || data.department || data.owner?.department || 'Bogotá D.C.';
  const city = data.ownerCity || data.city || data.municipality || data.owner?.city || 'Bogotá';
  const cleanNit = String(nit || data.clinicNit || data.nit || data.veterinaria || '900000001').replace(/[^0-9]/g, '') || '900000001';

  return {
    CODIGO: code,
    NOMBRE: firstName,
    APELLIDOS: lastName,
    TELEFONO: String(data.ownerPhone || data.phone || data.owner?.phone || '3000000000').replace(/[^0-9+]/g, ''),
    CORREO: data.ownerEmail || data.email || data.owner?.email || '',
    DIRECCION: data.ownerAddress || data.address || data.owner?.address || '',
    CIUDAD: city,
    DEPARTAMENTO: dept,
    MUNICIPIO: city,
    TIPO_DOCUMENTO_IDENTIDAD: docType,
    NUMERO_DOCUMENTO: docNum,
    ESTRATO: parseInt(data.ownerStratum || data.stratum || data.owner?.stratum) || 3,
    VETPLUS: Boolean(data.ownerHasVetPlus || data.hasVetPlus || data.owner?.hasVetPlus),
    CODIGO_VETPLUS: data.ownerVetPlusCode || data.vetPlusCode || data.owner?.vetPlusCode || '',
    VETERINARIA: cleanNit,
    ESTADO: 'activo',
    BUSQUEDA: `${firstName} ${lastName} · ${docType} ${docNum}`,
  };
};

export const createOwnerInKea = async (ownerData, nit = '900000001') => {
  const initialPayload = buildOwnerKeaPayload(ownerData, nit);
  let currentCode = initialPayload.CODIGO;
  let currentNit = initialPayload.VETERINARIA;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const payload = {
      ...initialPayload,
      CODIGO: currentCode,
      VETERINARIA: currentNit,
    };

    try {
      const res = await fetch(KEA_PROPIETARIOS_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${KEA_PROPIETARIOS_TOKEN}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (res.status === 201 || (res.ok && json.status === 'success')) {
        console.log(`[Kea DB PROPIETARIO] Propietario creado con éxito: ${currentCode}`);
        cachedOwnersMap = null;
        return { success: true, code: currentCode, data: json.data || json };
      }

      const errMsg = String(json.data?.message || json.message || '');
      console.warn(`[Kea DB PROPIETARIO] Intento ${attempt} no exitoso (${errMsg})`);

      // Si Kea rechaza porque el NIT de la clínica no existe en la base VETERINARIA, auto-reintentar con fallback '900000001'
      if (errMsg.includes('Veterinaria')) {
        currentNit = '900000001';
        continue;
      }

      // Si el registro ya existe (por código o documento) o status 422 de unicidad, buscar su ID para actualizarlo con PATCH
      if (errMsg.includes('ya existe') || errMsg.includes('único') || errMsg.includes('Código')) {
        try {
          const searchRes = await fetch(`${KEA_PROPIETARIOS_URL}?limit=100`, {
            headers: {
              'Authorization': `Bearer ${KEA_PROPIETARIOS_TOKEN}`,
              'Accept': 'application/json',
            },
          });
          const searchJson = await searchRes.json();
          const existing = (searchJson.data || []).find(
            (p) =>
              p.CODIGO === currentCode ||
              (p.NUMERO_DOCUMENTO && payload.NUMERO_DOCUMENTO && String(p.NUMERO_DOCUMENTO).trim() === String(payload.NUMERO_DOCUMENTO).trim()) ||
              (p.NOMBRE && payload.NOMBRE && p.NOMBRE.toLowerCase() === payload.NOMBRE.toLowerCase() &&
                p.APELLIDOS && payload.APELLIDOS && p.APELLIDOS.toLowerCase() === payload.APELLIDOS.toLowerCase())
          );
          if (existing && existing.id) {
            const updateUrl = `${KEA_PROPIETARIOS_URL}/${existing.id}`;
            const patchPayload = {
              NOMBRE: payload.NOMBRE,
              APELLIDOS: payload.APELLIDOS,
              TELEFONO: payload.TELEFONO,
              CORREO: payload.CORREO,
              CIUDAD: payload.CIUDAD,
              DEPARTAMENTO: payload.DEPARTAMENTO,
              MUNICIPIO: payload.MUNICIPIO,
              TIPO_DOCUMENTO_IDENTIDAD: payload.TIPO_DOCUMENTO_IDENTIDAD,
              NUMERO_DOCUMENTO: payload.NUMERO_DOCUMENTO,
              ESTRATO: payload.ESTRATO,
              VETERINARIA: existing.VETERINARIA || currentNit,
              ESTADO: 'activo',
              BUSQUEDA: `${payload.NOMBRE} ${payload.APELLIDOS} · ${payload.TIPO_DOCUMENTO_IDENTIDAD} ${payload.NUMERO_DOCUMENTO}`,
            };
            const patchRes = await fetch(updateUrl, {
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${KEA_PROPIETARIOS_TOKEN}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(patchPayload),
            });
            if (patchRes.ok || patchRes.status === 200) {
              console.log(`[Kea DB PROPIETARIO] Propietario ${existing.CODIGO} actualizado en Kea Tools (ID: ${existing.id})`);
              cachedOwnersMap = null;
              return { success: true, code: existing.CODIGO || currentCode, data: { ...existing, ...patchPayload } };
            }
          }
        } catch (patchErr) {
          console.warn('[Kea DB PROPIETARIO] Error en búsqueda/PATCH a propietario existente:', patchErr.message);
        }

        // Si no se pudo hacer patch a un registro existente, generar un nuevo código único y reintentar
        currentCode = `PROP-${payload.NUMERO_DOCUMENTO || 'TUT'}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        continue;
      }

      if (attempt === 4) {
        return { success: false, code: currentCode, error: json };
      }
    } catch (err) {
      console.warn(`[Kea DB PROPIETARIO] Error de red en intento ${attempt}:`, err.message);
      if (attempt === 4) {
        return { success: false, code: currentCode, error: err.message };
      }
    }
  }

  return { success: false, code: currentCode, error: 'No se pudo crear ni actualizar el tutor en Kea Tools' };
};

/**
 * Construye el payload exacto para la base de datos Kea Tools (SOLICITUD_MUESTRA)
 */
export const buildSolicitudMuestraPayload = (patient, examData) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let rand = '';
  for (let i = 0; i < 4; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
  const codigo = `SOL-${y}${m}${d}-${hh}${mm}${ss}-${rand}`;

  // Timezone Colombia UTC-5
  const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
  const bogotaDate = new Date(utcMs - (5 * 3600000));
  const by = bogotaDate.getFullYear();
  const bm = String(bogotaDate.getMonth() + 1).padStart(2, '0');
  const bd = String(bogotaDate.getDate()).padStart(2, '0');
  const bh = String(bogotaDate.getHours()).padStart(2, '0');
  const bmin = String(bogotaDate.getMinutes()).padStart(2, '0');
  const bs = String(bogotaDate.getSeconds()).padStart(2, '0');
  const fechaCreacion = `${by}-${bm}-${bd}T${bh}:${bmin}:${bs}-05:00`;

  const rawSampleDate = examData.sampleCollectionDate || examData.fechaTomaMuestra || '';
  const sampleDateOnly = rawSampleDate ? String(rawSampleDate).split('T')[0] : `${by}-${bm}-${bd}`;
  const rawSampleTime = examData.sampleCollectionTime || examData.horaTomaMuestra || '';
  const cleanSampleTime = rawSampleTime ? String(rawSampleTime).trim() : `${bh}:${bmin}:00`;
  const horaTomaMuestraForm = cleanSampleTime.slice(0, 5);
  const horaTomaMuestra = cleanSampleTime.length === 5 ? `${cleanSampleTime}:00` : cleanSampleTime;
  const fechaTomaMuestraDb = `${sampleDateOnly}T00:00:00-05:00`;

  let valorBruto = 0;
  if (typeof examData.totalPrice === 'number') {
    valorBruto = examData.totalPrice;
  } else if (typeof examData.price === 'number') {
    valorBruto = examData.price;
  } else if (examData.totalPrice) {
    const parsed = parseInt(String(examData.totalPrice).replace(/[^0-9]/g, ''), 10);
    valorBruto = isNaN(parsed) ? 0 : parsed;
  }

  let sessionClinic = null;
  try {
    const raw = localStorage.getItem('osd_auth_session') || sessionStorage.getItem('osd_auth_session');
    if (raw) sessionClinic = JSON.parse(raw);
  } catch (_) {}

  // VETERINARIA debe ser el NIT numérico (clave foránea en tabla VETERINARIA)
  const clinicNitRaw = examData.clinicNit || examData.clinic?.nit || examData.clinic?.NIT || sessionClinic?.nit || sessionClinic?.NIT || patient?.clinicNit || patient?.nit || '900000001';
  const clinicNit = String(clinicNitRaw).replace(/[^0-9]/g, '') || '900000001';

  // PACIENTE debe ser el código del paciente en Kea (clave foránea en tabla PACIENTE, e.g. PAC-PRUEBA-01)
  const pacienteCodigo = patient?.id || patient?.CODIGO_PACIENTE || patient?.CODIGO || examData.patientId || 'PAC-PRUEBA-01';

  const clinicCity = examData.clinicCity || examData.clinic?.recoleccion?.ciudad || examData.clinic?.ciudad || sessionClinic?.ciudad || patient?.owner?.city || 'Bogotá';
  const clinicAddress = examData.clinicAddress || examData.clinic?.recoleccion?.direccion || examData.clinic?.recoleccion?.direccionFisica || examData.clinic?.sedes?.[0]?.direccion || sessionClinic?.direccion || patient?.owner?.address || 'Sede Principal';
  const clinicPhone = examData.clinicPhone || examData.clinic?.directorMedico?.telefono || examData.clinic?.administrativa?.telefonoPagos || sessionClinic?.telefono || patient?.owner?.phone || '3002075292';
  const clinicEmail = examData.clinicEmail || examData.clinic?.correos?.resultados || examData.clinic?.correos?.facturacion || sessionClinic?.email || 'analistadedatos@osdiagnostic.com';

  // VETERINARIO: clave foránea en la tabla VETERINARIO (tarjeta profesional del médico).
  let veterinarioCodigo = examData.vetCode || examData.veterinarioCodigo || sessionClinic?.vetTarjetaProfesional || patient?.vetCode || null;
  if (!veterinarioCodigo && typeof examData.requestedBy === 'string' && examData.requestedBy.startsWith('TP-')) {
    veterinarioCodigo = examData.requestedBy;
  }
  if (!veterinarioCodigo && Array.isArray(examData.clinic?.veterinariosAsociados)) {
    const reqName = String(examData.requestedBy || patient?.attendingVet || '').trim().toLowerCase();
    const foundVet = examData.clinic.veterinariosAsociados.find(
      (v) => v?.nombre && v.nombre.trim().toLowerCase() === reqName && v.tarjetaProfesional
    );
    if (foundVet?.tarjetaProfesional) {
      veterinarioCodigo = foundVet.tarjetaProfesional;
    }
  }

  // En SOLICITUD_MUESTRA, PERFIL y AGENTES se integran en OBSERVACIONES
  let perfilSolicitud = '';
  if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
    perfilSolicitud = examData.profiles.map((p) => {
      const code = p.id || p.code || '';
      const title = p.title || p.name || '';
      return code ? `${code} · ${title} [qPCR]` : `${title} [qPCR]`;
    }).join(' + ');
  } else if (examData.testName) {
    perfilSolicitud = examData.testName.includes('[qPCR]') ? examData.testName : `${examData.testName} [qPCR]`;
  } else {
    perfilSolicitud = 'Panel Diagnóstico Molecular qPCR';
  }

  let agentesPerfil = '';
  if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
    const allProfileAgents = [];
    examData.profiles.forEach((p) => {
      const list = p.originalAgents || p.agents || [];
      list.forEach((a) => {
        if (typeof a === 'object') {
          const code = a.code || a.id || '';
          const name = a.name || a.title || '';
          allProfileAgents.push(code ? `${code} · ${name}` : name);
        } else if (typeof a === 'string') {
          allProfileAgents.push(a);
        }
      });
    });
    agentesPerfil = allProfileAgents.join('\n');
  } else if (examData.targets) {
    agentesPerfil = String(examData.targets).split(',').map((s) => s.trim()).filter(Boolean).join('\n');
  }

  let agentesAdicionales = '';
  if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
    const extraList = [];
    examData.profiles.forEach((p) => {
      const extras = p.extraAgents || p.customAgents || [];
      extras.forEach((a) => {
        if (typeof a === 'object') {
          const code = a.code || a.id || '';
          const name = a.name || a.title || '';
          extraList.push(code ? `${code} · ${name}` : name);
        } else if (typeof a === 'string') {
          extraList.push(a);
        }
      });
    });
    agentesAdicionales = extraList.join('\n');
  }

  const rfPayload = { ...(patient?.riskFactors || {}), ...(examData.riskFactors || {}) };
  const maPayload = {
    ...(patient?.medicalAdmission || {}),
    ...(examData.medicalAdmission || {}),
    ...(examData.consultationType ? { consultationType: examData.consultationType } : {}),
    ...(examData.generalCondition ? { generalCondition: examData.generalCondition } : {}),
  };
  const tipoViviendaObs = rfPayload.housingType === 'Otro' && rfPayload.otherHousingType
    ? rfPayload.otherHousingType
    : (rfPayload.housingType || '');

  const clinicalNotes = examData.clinicalObservations || examData.observations || examData.notes || '';
  const obsParts = [];
  if (perfilSolicitud) obsParts.push(`PERFIL: ${perfilSolicitud}`);
  if (agentesPerfil) obsParts.push(`AGENTES PERFIL:\n${agentesPerfil}`);
  if (agentesAdicionales) obsParts.push(`AGENTES ADICIONALES:\n${agentesAdicionales}`);
  obsParts.push(`TOMA DE MUESTRA: Fecha: ${sampleDateOnly} | Hora: ${horaTomaMuestraForm}`);
  obsParts.push(`ADMISIÓN CLÍNICA: Tipo consulta: ${maPayload.consultationType || 'Consulta'} | Estado general: ${maPayload.generalCondition || 'Estable'}`);
  obsParts.push(
    `ENTORNO DEL PACIENTE: Hábitat: ${rfPayload.habitat || 'No especificado'} | Zona de residencia: ${rfPayload.housingArea || 'No especificada'}${tipoViviendaObs ? ` | Vivienda: ${tipoViviendaObs}` : ''}`
  );
  if (clinicalNotes) obsParts.push(`OBSERVACIONES CLÍNICAS:\n${clinicalNotes}`);
  const observaciones = obsParts.join('\n\n') || 'Solicitud generada desde el portal veterinario';

  const payload = {
    CODIGO: codigo,
    VALOR_BRUTO: valorBruto,
    CORREO_REPORTE: clinicEmail,
    FECHA_CREACION: fechaCreacion,
    ORIGEN: 'portal_veterinarios',
    ESTADO: 'Orden creada',
    MODALIDAD: 'mensajero_propio',
    CIUDAD: clinicCity,
    TELEFONO_CONTACTO: clinicPhone,
    DIRECCION_RECOLECCION: clinicAddress,
    PACIENTE: pacienteCodigo,
    VETERINARIA: clinicNit,
    FECHA_TOMA_MUESTRA: fechaTomaMuestraDb,
    HORA_TOMA_MUESTRA: horaTomaMuestra,
    TIPO_SOLICITUD: String(examData.urgency || '').toLowerCase().includes('urgente') ? 'urgente' : 'normal',
    OBSERVACIONES: observaciones,
  };

  if (veterinarioCodigo) {
    payload.VETERINARIO = veterinarioCodigo;
  }

  return payload;
};

/**
 * Construye el payload completo para iniciar la actividad del flujo en Kea Tools (external-submissions)
 */
export const buildSolicitudWorkflowFormPayload = (patient, examData) => {
  const basePayload = buildSolicitudMuestraPayload(patient, examData);
  const fechaCreacion = basePayload.FECHA_CREACION;
  const [datePart, timeWithOffset] = fechaCreacion.split('T');
  const timePart = (timeWithOffset || '09:00:00').split('-')[0];

  const formatAgentList = (items = []) => items.map((a) => {
    if (typeof a === 'object' && a !== null) {
      const code = a.code || a.id || '';
      const name = a.name || a.title || '';
      return code ? `${code} · ${name}` : name;
    }
    return String(a || '').trim();
  }).filter(Boolean);

  let perfilCodes = '';
  let perfilSolicitud = '';
  if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
    perfilCodes = examData.profiles.map((p) => p.code || p.id || p.title || p.name).filter(Boolean).join(' + ');
    perfilSolicitud = examData.profiles.map((p) => {
      const code = p.id || p.code || '';
      const title = p.title || p.name || '';
      return code ? `${code} · ${title} [qPCR]` : `${title} [qPCR]`;
    }).join(' + ');
  } else if (examData.testName) {
    perfilCodes = examData.testName;
    perfilSolicitud = examData.testName.includes('[qPCR]') ? examData.testName : `${examData.testName} [qPCR]`;
  } else {
    perfilCodes = 'Panel qPCR';
    perfilSolicitud = 'Panel Diagnóstico Molecular qPCR';
  }

  let agentesOriginalesList = [];
  let agentesFinalesList = [];
  let agentesExtraList = [];
  if (Array.isArray(examData.profiles) && examData.profiles.length > 0) {
    examData.profiles.forEach((p) => {
      agentesOriginalesList.push(...formatAgentList(p.originalAgents || p.agents || []));
      agentesFinalesList.push(...formatAgentList(p.agents || []));
      agentesExtraList.push(...formatAgentList(p.extraAgents || []));
    });
  } else if (examData.targets) {
    const targetsList = String(examData.targets).split(',').map((s) => s.trim()).filter(Boolean);
    agentesOriginalesList = targetsList;
    agentesFinalesList = targetsList;
  }

  const sampleTypeText = examData.sampleType ||
    (Array.isArray(examData.samples) ? examData.samples.map((s) => s.name || s).filter(Boolean).join(', ') : '') ||
    'Muestra biológica';
  const sampleNorm = sampleTypeText.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const muestrasConfirmadas = {
    edta: sampleNorm.includes('edta') || sampleNorm.includes('sangre'),
    suero: sampleNorm.includes('suero'),
    orina: sampleNorm.includes('orina'),
    materia_fecal: sampleNorm.includes('fecal') || sampleNorm.includes('heces') || sampleNorm.includes('materia fecal'),
    hisopado: sampleNorm.includes('hisop'),
    raspado: sampleNorm.includes('raspado'),
    biopsia: sampleNorm.includes('biopsia'),
    otro: false,
  };
  if (!Object.values(muestrasConfirmadas).some(Boolean)) {
    muestrasConfirmadas.otro = true;
  }

  const isControl = examData.examType === 'control';
  const clinicalNotes = examData.clinicalObservations || examData.observations || examData.notes || '';
  const pesoKgNum = parseFloat(String(patient?.weight || '').replace(/[^0-9.]/g, ''));

  const toSiNo = (val) => (val === true ? 'si' : val === false ? 'no' : '');
  const rf = { ...(patient?.riskFactors || {}), ...(examData.riskFactors || {}) };
  const ma = {
    ...(patient?.medicalAdmission || {}),
    ...(examData.medicalAdmission || {}),
    ...(examData.prevention || {}),
    ...(examData.consultationType ? { consultationType: examData.consultationType } : {}),
    ...(examData.generalCondition ? { generalCondition: examData.generalCondition } : {}),
  };
  const vs = { ...(patient?.healthMetrics?.vitalSigns || {}), ...(examData.vitalSigns || {}) };
  const ch = { ...(patient?.cuadroHematico || patient?.medicalAdmission?.cuadroHematico || {}), ...(examData.cuadroHematico || {}) };
  const hc = { ...(patient?.historiaClinica || patient?.medicalAdmission?.historiaClinica || {}), ...(examData.historiaClinica || {}) };

  const detalleViaje = [
    rf.recentTravelDepartment,
    rf.recentTravelDetails,
    rf.lastVisitedCountry && rf.lastVisitedCountry !== 'Ninguno' ? rf.lastVisitedCountry : '',
  ].filter((v, i, arr) => v && arr.indexOf(v) === i).join(' - ');

  const toSlug = (val) => String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const mapConsultaSlug = (val) => {
    const s = toSlug(val);
    if (s.includes('urgencia')) return 'urgencias';
    if (s.includes('control') || s.includes('seguimiento')) return 'control';
    if (s.includes('remision') || s.includes('interconsulta')) return 'remision';
    if (s.includes('chequeo') || s.includes('preventivo') || s.includes('tamizaje')) return 'chequeo_preventivo';
    return 'consulta';
  };
  const mapEstadoSlug = (val) => {
    const s = toSlug(val);
    if (s.includes('critic')) return 'critico';
    if (s.includes('reservado')) return 'reservado';
    if (s.includes('leve') || s.includes('decaido')) return 'leve';
    return 'estable';
  };
  const mapHabitatSlug = (val) => {
    const s = toSlug(val);
    if (s.includes('exterior') && !s.includes('mixt')) return 'exterior';
    if (s.includes('mixt')) return 'mixto';
    if (s.includes('interior')) return 'interiores';
    return s || '';
  };
  const mapZonaSlug = (val) => {
    const s = toSlug(val);
    if (s.includes('rural')) return 'rural';
    if (s.includes('urban')) return 'urbana';
    return s || '';
  };

  const clinicNameResolved = examData.clinicName || examData.clinic?.nombreVeterinaria || examData.clinic?.nombreMedico || '';
  const mvCodigo = basePayload.VETERINARIO || '';
  const syndsArr = Array.isArray(examData.syndromes) ? examData.syndromes : [];
  const findingsArr = Array.isArray(examData.findings) ? examData.findings : [];

  return {
    basePayload,
    formPayload: {
      codeType: null,
      unit: null,
      quantity: null,
      form: {
        data: {
          clienteNuevo: 'no',
          clienteNuevoNombre: '',
          clienteNuevoNitCedula: '',
          clienteNuevoTarjetaProfesional: '',
          clienteNuevoCelular: '',
          clienteNuevoCorreo: '',
          clienteNuevoZona: '',
          filtroVetTexto: clinicNameResolved || basePayload.VETERINARIA,
          filtroVetQuery: basePayload.VETERINARIA ? `NIT__eq=${basePayload.VETERINARIA}` : 'NIT__eq=__NONE__',
          veterinariaSel: examData.veterinariaSel || (clinicNameResolved ? { NIT: basePayload.VETERINARIA, NOMBRE: clinicNameResolved } : {}),
          nit: basePayload.VETERINARIA,
          razonSocial: clinicNameResolved,
          tipoPago: examData.clinic?.tipoPago || 'contado',
          estadoCartera: examData.clinic?.estadoCartera || 'Habilitado',
          clienteNoFacturable: 'false',
          descuentoGeneralPct: '',
          sedeSel: examData.sedeSel || {},
          ciudadSel: examData.ciudadSel || {},
          ciudad: basePayload.CIUDAD,
          sedeNueva: false,
          nuevaSedeNombre: '',
          nuevaSedeTelefono: '',
          nuevaSedeCodigo: '',
          sedeExisteSel: {},
          nuevaSede: 'no',
          nitVeterinaria: basePayload.VETERINARIA,
          nombreSede: examData.clinic?.sedes?.[0]?.nombreSede || patient?.sedeNombre || '',
          zonaRecoleccion: examData.zonaRecoleccion || '',
          codigoSede: examData.codigoSede || '',
          direccionRecoleccion: basePayload.DIRECCION_RECOLECCION,
          mvClinicaSel: [],
          mvClinicaCodigos: mvCodigo ? `TARJETA_PROFESIONAL__eq=${mvCodigo}` : 'TARJETA_PROFESIONAL__eq=__NONE__',
          veterinarioSel: examData.veterinarioSel || {},
          veterinarioNuevo: false,
          nuevoMvNombre: '',
          nuevoMvTarjeta: '',
          nuevoMvTelefono: '',
          nuevoMvEmail: '',
          mvExisteSel: {},
          nuevoMvBusqueda: '',
          nuevoVeterinario: 'no',
          nombreVeterinario: examData.requestedBy || patient?.attendingVet || 'Dr. Asignado',
          tarjetaProfesional: mvCodigo,
          correoReporte: basePayload.CORREO_REPORTE,
          confirmarCorreoReporte: basePayload.CORREO_REPORTE,
          telefonoContacto: basePayload.TELEFONO_CONTACTO,
          propietarioSel: examData.propietarioSel || {},
          propietarioNuevo: false,
          nuevoPropTipoDoc: '',
          nuevoPropDocumento: '',
          nuevoPropNombre: '',
          nuevoPropApellidos: '',
          nuevoPropTelefono: '',
          nuevoPropCorreo: '',
          nuevoPropDireccion: '',
          nuevoPropEstrato: '',
          nuevoPropDepartamento: '',
          nuevoPropMunicipio: '',
          nuevoPropCodigo: '',
          nuevoPropBusqueda: '',
          propExisteSel: {},
          nuevoPropietario: 'no',
          pacienteSel: examData.pacienteSel || {},
          pacienteNuevo: false,
          nuevoPacNombre: '',
          nuevoPacEspecieSel: {},
          nuevoPacEspecieOtro: '',
          nuevoPacRaza: '',
          nuevoPacSexo: '',
          nuevoPacFechaNacimiento: '',
          nuevoPacEsterilizado: false,
          nuevoPacMicrochip: '',
          nuevoPacAlergias: false,
          nuevoPacAlergiasCual: '',
          nuevoPacViajeExterior: false,
          nuevoPacPais: '',
          nuevoPacEspecie: '',
          nuevoPacCodigo: '',
          pacExisteSel: {},
          nuevoPaciente: 'no',
          nombrePaciente: patient?.fullName || patient?.name || 'Paciente',
          especiePaciente: patient?.species || 'Canino',
          sexoPaciente: (patient?.sex || '').toLowerCase().startsWith('h') ? 'hembra' : 'macho',
          edadPaciente: String(patient?.age || ''),
          razaPaciente: patient?.breed || 'Mestizo',
          esterilizadoPaciente: patient?.isSterilized ? 'si' : 'no',
          alergiasPaciente: patient?.hasAllergies ? (patient?.allergies || 'si') : 'no',
          microchipPaciente: (patient?.microchip && patient.microchip !== 'Sin microchip') ? patient.microchip : '',
          viajeExteriorPaciente: rf.recentTravel ? 'si' : 'no',
          nombrePropietario: patient?.owner?.name || '',
          codigoPaciente: basePayload.PACIENTE,
          codigoPropietario: patient?.owner?.code || '',
          fechaNacimientoPaciente: patient?.birthDate
            ? (String(patient.birthDate).includes('T') ? patient.birthDate : `${patient.birthDate}T00:00:00-05:00`)
            : '',
          tipoConsulta: mapConsultaSlug(ma.consultationType),
          estadoGeneral: mapEstadoSlug(ma.generalCondition),
          asintomatico: Boolean(examData.isAsymptomatic),
          sindromesSel: syndsArr,
          sindromesCodigos: syndsArr.join(', '),
          hallazgosSel: findingsArr,
          hallazgosExamenFisico: findingsArr.join(', '),
          otrosSintomas: ma.otherSymptoms || '',
          sindromesTexto: syndsArr.join(', '),
          hallazgosTexto: findingsArr.join(', '),
          condicionClinica: examData.isAsymptomatic ? 'asintomatico' : 'sintomatico',
          resumenClinico: [perfilSolicitud, clinicalNotes].filter(Boolean).join(' | '),
          observacionesClinicas: clinicalNotes,
          pesoKg: isNaN(pesoKgNum) ? '' : pesoKgNum,
          condicionCorporal: ma.bodyCondition || '3/5',
          temperatura: vs.temperature && vs.temperature !== 'No registrada' ? vs.temperature : '',
          frecCardiaca: vs.heartRate && vs.heartRate !== 'No registrada' ? vs.heartRate : '',
          frecRespiratoria: vs.respiratoryRate && vs.respiratoryRate !== 'No registrada' ? vs.respiratoryRate : '',
          estadoMucosas: vs.mucosa && vs.mucosa !== 'No registrada' ? vs.mucosa : '',
          tllcSegundos: vs.capillaryRefillTime && vs.capillaryRefillTime !== 'No registrado' ? vs.capillaryRefillTime : '',
          antecedentes: patient?.medicalBackground || '',
          hematocritoPct: ch.hematocrito || '',
          hemoglobina: ch.hemoglobina || '',
          leucocitos: ch.leucocitos || '',
          plaquetas: ch.plaquetas || '',
          frotis: ch.frotis || '',
          obsHemograma: ch.observaciones || '',
          hemogramaPrevio: ch.hasPreviousClinicalExam === true ? 'si' : (ch.hasPreviousClinicalExam === false ? 'no' : ''),
          comentariosExamenesPrevios: hc.notes || '',
          historiaClinicaAdjunto: [],
          cuadroHematico: [],
          habitat: mapHabitatSlug(rf.habitat),
          zonaResidencia: mapZonaSlug(rf.housingArea),
          tipoVivienda: rf.housingType === 'Otro' && rf.otherHousingType ? rf.otherHousingType : (rf.housingType || ''),
          contactoExterno: toSiNo(rf.contactOutside?.hasContact),
          contactoExternoCual: rf.contactOutside?.contactType || '',
          conviveAnimales: toSiNo(rf.livesWithOtherAnimals),
          especiesConvive: Array.isArray(rf.cohabitingSpecies) ? rf.cohabitingSpecies.join(', ') : (rf.cohabitingSpecies || ''),
          viajesRecientes: toSiNo(rf.recentTravel),
          detalleViaje,
          aguaNoPotable: toSiNo(Boolean(rf.outdoorWater)),
          zonasRurales: toSiNo(Boolean(rf.ruralAccess)),
          ectoparasitos: toSiNo(Boolean(rf.parasiteExposure)),
          rescateCostero: toSiNo(Boolean(rf.coastalRescue)),
          lugarRescateCostero: rf.coastalRescueLocation || '',
          otrosRiesgos: rf.otherRiskFactors || '',
          vacunacionEstado: ma.vaccinationStatus || examData.vaccinationStatus || '',
          vacunacionFecha: ma.lastVaccinationDate || examData.lastVaccinationDate || '',
          desparasitacionEstado: ma.dewormingStatus || examData.dewormingStatus || '',
          desparasitacionFecha: ma.lastDewormingDate || examData.lastDewormingDate || '',
          notasPrevencion: ma.preventionNotes || examData.preventionNotes || '',
          tipoSolicitud: basePayload.TIPO_SOLICITUD === 'urgente' ? 'urgente' : (isControl ? 'control' : 'normal'),
          tipoExamen: isControl ? 'control' : 'normal',
          mvEntregaEnLaboratorio: false,
          muestraOriginalSel: {},
          codigoMuestraOriginal: examData.previousExamCode || '',
          muestraAnteriorSel: {},
          resultadoExamenAnterior: '',
          codigoMuestraAnterior: examData.previousExamCode || '',
          muestraOrigen: '',
          fechaPrimeraMuestra: '',
          dentroDeVentana: 'Sin fecha',
          agentesControlSel: [],
          agentesControl: '',
          nAgentesControl: 0,
          esControl: isControl,
          esContramuestra: false,
          especieFiltroPerfil: patient?.species || 'Canino',
          perfilSel: perfilCodes,
          agentesPerfilSel: agentesFinalesList,
          agentesExtraSel: agentesExtraList,
          agentesPerfilBaseSel: agentesOriginalesList,
          agentesPerfilOriginal: agentesOriginalesList.join('; '),
          agentesQuitados: '',
          agentesAgregados: agentesExtraList.join('; '),
          agentesFinales: agentesFinalesList.join('; '),
          cambiosPerfil: String(examData.replacementCount || 0),
          precioPerfilSel: [],
          verTodoCatalogo: false,
          filtroServicios: '',
          servicios: [{ servicioSel: {}, codigoServicio: '', matrizSel: {} }],
          valorEstimado: String(basePayload.VALOR_BRUTO),
          valorBruto: basePayload.VALOR_BRUTO,
          valorConDescuentos: basePayload.VALOR_BRUTO,
          resumenExamenes: perfilSolicitud,
          fechaTomaMuestra: (basePayload.FECHA_TOMA_MUESTRA || datePart).split('T')[0],
          horaTomaMuestra: (basePayload.HORA_TOMA_MUESTRA || timePart).slice(0, 5),
          muestrasConfirmadas,
          muestrasConfirmadasTexto: sampleTypeText,
          horaTomaMuestraBd: basePayload.HORA_TOMA_MUESTRA || timePart,
          medioPagoDeclarado: examData.clinic?.tipoPago || 'contado',
          observaciones: basePayload.OBSERVACIONES,
          vetplusAsegurado: Boolean(examData.hasVetPlusInsurance),
          codigoPoliza: examData.vetPlusCode || '',
          autorizacionMv: true,
          codigoSolicitud: basePayload.CODIGO,
          modalidad: 'mensajero_propio',
          fueraDeHorario: 'no',
          origen: 'portal_veterinarios',
          prefijoCodigo: 'SOL',
          laboratorioSugerido: basePayload.CIUDAD,
          estadoSolicitud: 'Orden creada',
          lineaNegocio: 'molecular',
          fechaCreacion,
          estadoActivo: 'activo',
          esPropietarioNuevo: 'no',
          esPacienteNuevo: 'no',
          esSedeNueva: 'no',
          esVeterinarioNuevo: 'no',
        },
        metadata: {},
      },
    },
  };
};

export const calculateAgeFromBirthDate = (birthDateString) => {
  if (!birthDateString) return 'No especificada';
  const birth = new Date(birthDateString);
  const now = new Date();
  if (isNaN(birth.getTime())) return 'Fecha inválida';

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();

  if (months < 0 || (months === 0 && now.getDate() < birth.getDate())) {
    years--;
    months += 12;
  }

  if (years > 0) {
    return `${years} ${years === 1 ? 'año' : 'años'}${months > 0 ? `, ${months} ${months === 1 ? 'mes' : 'meses'}` : ''}`;
  }
  return `${months} ${months === 1 ? 'mes' : 'meses'}`;
};

export const mapRawKeaRecord = (record, index = 0, ownersMap = null) => {
  const rawId = record.CODIGO_PACIENTE || record['Código del paciente'] || record.codigo_paciente || record.id;
  const patientId = rawId ? (String(rawId).startsWith('PAC-') || String(rawId).startsWith('ZZ-PAC-') ? String(rawId) : `PAC-${String(rawId)}`) : `PAC-KEA-${index + 1}`;

  const fullName = String(record.NOMBRE || record.Nombre || 'Paciente sin nombre').trim();
  const nameParts = fullName.split(' ');
  const firstName = nameParts[0] || 'Paciente';
  const lastName = nameParts.slice(1).join(' ') || '';

  const rawSpecies = String(record.ESPECIE || record.Especie || 'Canino').trim();
  const otherSpecies = String(record.ESPECIE_OTRO || record['Otra especie'] || '').trim();
  const species = rawSpecies.toLowerCase().includes('otro') && otherSpecies ? otherSpecies : rawSpecies;

  const breed = String(record.RAZA || record.Raza || 'Mestizo').trim();
  const rawSex = String(record.SEXO || record.Sexo || 'No especificado').trim();
  const sex = rawSex.toLowerCase().startsWith('h') ? 'Hembra' : (rawSex.toLowerCase().startsWith('m') ? 'Macho' : rawSex);

  const rawWeight = record.PESO_KG ?? record.Peso;
  const weight = rawWeight !== undefined && rawWeight !== null && rawWeight !== '' ? `${rawWeight} kg` : 'Sin registrar';

  const rawBirth = record.FECHA_NACIMIENTO || record['Fecha de nacimiento'] || '';
  const birthDate = rawBirth ? String(rawBirth).split('T')[0] : '';
  const rawAge = record.EDAD ?? record.Edad;
  let age = 'No especificada';
  if (birthDate) {
    age = calculateAgeFromBirthDate(birthDate);
  } else if (rawAge !== undefined && rawAge !== null && rawAge !== '') {
    age = typeof rawAge === 'number' ? `${rawAge} ${rawAge === 1 ? 'año' : 'años'}` : String(rawAge);
  }

  const rawVetVal = String(record.VETERINARIO || record['Veterinario actual'] || record.Veterinario || '').trim();
  const rawVet = (rawVetVal && rawVetVal !== 'Dr. Asignado') ? rawVetVal : 'Dr. Alejandro Morales';
  
  // Resolución de Propietario / Tutor desde la base PROPIETARIO
  const rawOwner = record.PROPIETARIO ?? record.Propietario;
  const ownerCodeOrVal = rawOwner !== undefined && rawOwner !== null && rawOwner !== '' ? String(rawOwner).trim() : '';

  let matchedOwner = null;
  if (ownersMap && ownerCodeOrVal) {
    matchedOwner =
      ownersMap.get(ownerCodeOrVal) ||
      ownersMap.get(ownerCodeOrVal.toLowerCase()) ||
      ownersMap.get(String(ownerCodeOrVal).replace(/[^0-9]/g, '')) ||
      ownersMap.get(`PROP-${ownerCodeOrVal}`);
  }

  const ownerParts = ownerCodeOrVal.split(' ');
  const realFirstName = matchedOwner?.NOMBRE || ownerParts[0] || (ownerCodeOrVal || 'Tutor no registrado');
  const realLastName = matchedOwner?.APELLIDOS || ownerParts.slice(1).join(' ') || '';
  const realFullName = matchedOwner
    ? `${matchedOwner.NOMBRE || ''} ${matchedOwner.APELLIDOS || ''}`.trim()
    : ((ownerCodeOrVal.startsWith('PROP-') || /^\d+$/.test(ownerCodeOrVal))
        ? (ownerParts[0] ? `Tutor (${ownerCodeOrVal})` : 'Tutor no registrado')
        : (ownerCodeOrVal || 'Tutor no registrado'));
  const realPhone = matchedOwner?.TELEFONO || '+57 300 000 0000';
  const realEmail = matchedOwner?.CORREO || 'tutor@ejemplo.com';
  const realCity = matchedOwner?.CIUDAD || matchedOwner?.MUNICIPIO || 'Bogotá';
  const realDept = matchedOwner?.DEPARTAMENTO || 'Bogotá D.C.';
  const realAddress = matchedOwner?.DIRECCION || '';
  const realDocType = matchedOwner?.TIPO_DOCUMENTO_IDENTIDAD || 'CC';
  const realDocNum = matchedOwner?.NUMERO_DOCUMENTO || '';
  const realStratum = matchedOwner?.ESTRATO || 3;
  const realVetPlus = Boolean(matchedOwner?.VETPLUS);
  const realVetPlusCode = matchedOwner?.CODIGO_VETPLUS || '';

  const cleanNit = String(record.VETERINARIA || '').replace(/[^0-9]/g, '').trim();
  const rawNit = cleanNit || '901991096';
  const isSterilized = Boolean(record.ESTERILIZADO === true || record.ESTERILIZADO === 'true' || record.ESTERILIZADO === 1);
  const isAsymptomatic = Boolean(record.ASINTOMATICO === true || record.ASINTOMATICO === 'true' || record.ASINTOMATICO === 1);
  const bodyCondition = String(record.CONDICION_CORPORAL || '3/5').trim();
  const status = String(record.ESTADO || 'activo').toLowerCase().trim();
  const clinicalStatus = String(record.ESTADO_CLINICO || (isAsymptomatic ? 'Asintomático' : 'Estable')).trim();

  let avatar = '🐾';
  const spLower = species.toLowerCase();
  if (spLower.includes('canin') || spLower.includes('perr') || breed.toLowerCase().includes('labrador')) avatar = '🐕';
  else if (spLower.includes('felin') || spLower.includes('gat')) avatar = '🐱';
  else if (spLower.includes('equin') || spLower.includes('caball')) avatar = '🐴';
  else if (spLower.includes('ave') || spLower.includes('loro')) avatar = '🦜';
  else if (spLower.includes('conejo')) avatar = '🐰';

  return {
    id: patientId,
    keaRecordId: record.id || null,
    name: firstName,
    lastName: lastName,
    fullName: `${firstName} ${lastName}`.trim(),
    avatar,
    species,
    otherSpecies,
    breed,
    sex,
    birthDate,
    age,
    weight,
    clinicNit: rawNit,
    nit: rawNit,
    veterinaria: rawNit,
    clinicId: rawNit ? `kea-vet-${rawNit}` : null,
    sedeId: 'sede-principal-80',
    sedeNombre: 'Sede Principal - Calle 80',
    codigoSedeNit: rawNit.startsWith('#') ? rawNit : `#nit-${rawNit}`,
    microchip: String(record.MICROCHIP || 'Sin microchip').trim(),
    owner: {
      name: realFullName,
      firstName: realFirstName,
      lastName: realLastName,
      phone: realPhone,
      email: realEmail,
      city: realCity,
      department: realDept,
      address: realAddress,
      documentType: realDocType,
      documentNumber: realDocNum,
      stratum: realStratum,
      hasVetPlus: realVetPlus,
      vetPlusCode: realVetPlusCode,
      code: matchedOwner?.CODIGO || ownerCodeOrVal,
    },
    riskFactors: {
      habitat: '',
      recentTravel: Boolean(record.VIAJE_EXTERIOR === true || record.VIAJE_EXTERIOR === 'true'),
      lastVisitedCountry: String(record.ULTIMO_PAIS_VISITADO || 'Ninguno').trim(),
      livesWithOtherAnimals: null,
      ruralAccess: false,
    },
    medicalAdmission: {
      isAsymptomatic,
      symptoms: record.SINTOMAS ? [record.SINTOMAS] : [],
      bodyCondition: bodyCondition || '3/5',
      generalCondition: clinicalStatus || 'Estable',
      physicalFindings: `Condición corporal ${bodyCondition || '3/5'}, ${clinicalStatus || 'Estable'}.`,
    },
    status: status || 'activo',
    isSterilized,
    hasAllergies: Boolean((record.ALERGIAS === true || record.ALERGIAS === 'true' || (record.ALERGIAS_CUAL && !isNegativeAllergyText(String(record.ALERGIAS_CUAL)))) && !isNegativeAllergyText(String(record.ALERGIAS_CUAL || ''))),
    allergies: !isNegativeAllergyText(String(record.ALERGIAS_CUAL || '')) ? String(record.ALERGIAS_CUAL).trim() : '',
    attendingVet: rawVet || 'Dr. Asignado',
    lastVisit: new Date().toLocaleDateString('es-CO'),
    source: 'Kea Tools DB',
    clinicalDocuments: [],
  };
};

export const patientApi = {
  async getStats(params = {}) {
    await ensureKeaSynced();
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      if (params.sedeId && params.sedeId !== 'all' && params.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === params.sedeId);
      }
      const active = list.filter((p) => p.status === 'activo').length;
      const inProgress = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep < 4).length;
      const ready = list.filter((p) => {
        const hasActiveFinished = p.activeExamOrder && p.activeExamOrder.currentStep === 4;
        const hasQpcr = Array.isArray(p.qpcrExams) && p.qpcrExams.length > 0;
        const hasClinical = Array.isArray(p.clinicalExams) && p.clinicalExams.length > 0;
        const hasMicro = Array.isArray(p.microbiotaExams) && p.microbiotaExams.length > 0;
        return hasActiveFinished || hasQpcr || hasClinical || hasMicro;
      }).length;
      const hosp = list.filter((p) => p.status === 'internado' || p.status === 'critico').length;
      return { activePatients: active, ordersInProgress: inProgress, resultsReady: ready, hospitalized: hosp };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/stats`, { params, timeout: 5000 });
        return response.data.data;
      } catch (_) {}
    }
    let list = [...localPatientsStore];
      const targetNit = String(params.nit || params.clinicNit || '').replace(/[^0-9]/g, '').trim();
      const targetClinicId = params.clinicId ? String(params.clinicId).trim().toLowerCase() : '';
      if (targetNit || targetClinicId) {
        list = list.filter((p) => {
          const isDefaultClinic = targetNit === '900845129' || targetClinicId === 'clinica-animal-health';
          const isDemoPatient = String(p.clinicNit || p.nit || '').replace(/[^0-9]/g, '') === '900000001' || p.clinicId === 'cli-001';
          if (isDefaultClinic && isDemoPatient) return true;

          if (targetNit) {
            const pNit = String(p.clinicNit || p.nit || p.veterinaria || '').replace(/[^0-9]/g, '').trim();
            if (pNit && pNit === targetNit) return true;
            if (p.codigoSedeNit && String(p.codigoSedeNit).replace(/[^0-9]/g, '').trim() === targetNit) return true;
          }
          if (targetClinicId && p.clinicId && String(p.clinicId).toLowerCase() === targetClinicId) return true;
          return false;
        });
      }

      if (params.sedeId && params.sedeId !== 'all' && params.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === params.sedeId);
      }
      const active = list.filter((p) => p.status === 'activo').length;
      const inProgress = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep < 4).length;
      const ready = list.filter((p) => p.activeExamOrder && p.activeExamOrder.currentStep === 4).length;
      const hosp = list.filter((p) => p.status === 'internado').length;
      return { activePatients: active, ordersInProgress: inProgress, resultsReady: ready, hospitalized: hosp };
  },

  async getPatients(filters = {}) {
    await ensureKeaSynced();
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      if (filters.sedeId && filters.sedeId !== 'all' && filters.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === filters.sedeId);
      }
      if (filters.search && filters.search.trim()) {
        const t = filters.search.toLowerCase().trim();
        list = list.filter(
          (p) =>
            (p.name && p.name.toLowerCase().includes(t)) ||
            (p.lastName && p.lastName.toLowerCase().includes(t)) ||
            (p.fullName && p.fullName.toLowerCase().includes(t)) ||
            (p.owner && p.owner.name && p.owner.name.toLowerCase().includes(t)) ||
            (p.id && p.id.toLowerCase().includes(t)) ||
            (p.breed && p.breed.toLowerCase().includes(t))
        );
      }
      if (filters.species && filters.species !== 'all' && filters.species !== 'Todas') {
        list = list.filter((p) => p.species && p.species.toLowerCase() === filters.species.toLowerCase());
      }
      if (filters.breed && filters.breed !== 'all' && filters.breed !== 'Todas') {
        list = list.filter((p) => p.breed && p.breed.toLowerCase() === filters.breed.toLowerCase());
      }
      if (filters.sampleStatus && filters.sampleStatus !== 'all' && filters.sampleStatus !== 'Todos') {
        list = list.filter((p) => {
          if (!p.activeExamOrder) return false;
          const step = p.activeExamOrder.steps[p.activeExamOrder.currentStep];
          const label = p.activeExamOrder.keaVisibleStatus || step?.label || '';
          return label.toLowerCase() === filters.sampleStatus.toLowerCase();
        });
      }
      if (filters.status && filters.status !== 'all' && filters.status !== 'Todos') {
        list = list.filter((p) => p.status && p.status.toLowerCase() === filters.status.toLowerCase());
      }
      return list;
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.get(API_BASE_URL, { params: filters, timeout: 5000 });
        return response.data.data;
      } catch (_) {}
    }
    if (!PAUSE_DATABASE_CONNECTION && Date.now() - lastLocalSolSyncTs > 8000 && Date.now() >= localSolRateLimitUntil) {
      await this.syncLocalSolicitudesStatuses();
      lastLocalSolSyncTs = Date.now();
    }
    let list = [...localPatientsStore];
      const targetNit = String(filters.nit || filters.clinicNit || '').replace(/[^0-9]/g, '').trim();
      const targetClinicId = filters.clinicId ? String(filters.clinicId).trim().toLowerCase() : '';
      if (targetNit || targetClinicId) {
        list = list.filter((p) => {
          const isDefaultClinic = targetNit === '900845129' || targetClinicId === 'clinica-animal-health';
          const isDemoPatient = String(p.clinicNit || p.nit || '').replace(/[^0-9]/g, '') === '900000001' || p.clinicId === 'cli-001';
          if (isDefaultClinic && isDemoPatient) return true;

          if (targetNit) {
            const pNit = String(p.clinicNit || p.nit || p.veterinaria || '').replace(/[^0-9]/g, '').trim();
            if (pNit && pNit === targetNit) return true;
            if (p.codigoSedeNit && String(p.codigoSedeNit).replace(/[^0-9]/g, '').trim() === targetNit) return true;
          }
          if (targetClinicId && p.clinicId && String(p.clinicId).toLowerCase() === targetClinicId) return true;
          return false;
        });
      }

      if (filters.sedeId && filters.sedeId !== 'all' && filters.sedeId !== 'Todas') {
        list = list.filter((p) => p.sedeId === filters.sedeId);
      }
      if (filters.search && filters.search.trim()) {
        const t = filters.search.toLowerCase().trim();
        list = list.filter(
          (p) =>
            p.name.toLowerCase().includes(t) ||
            (p.lastName && p.lastName.toLowerCase().includes(t)) ||
            (p.owner && p.owner.name.toLowerCase().includes(t)) ||
            p.id.toLowerCase().includes(t)
        );
      }
      if (filters.species && filters.species !== 'all' && filters.species !== 'Todas') {
        list = list.filter((p) => p.species.toLowerCase() === filters.species.toLowerCase());
      }
      if (filters.breed && filters.breed !== 'all' && filters.breed !== 'Todas') {
        list = list.filter((p) => p.breed.toLowerCase() === filters.breed.toLowerCase());
      }
      if (filters.sampleStatus && filters.sampleStatus !== 'all' && filters.sampleStatus !== 'Todos') {
        list = list.filter((p) => {
          if (!p.activeExamOrder) return false;
          const step = p.activeExamOrder.steps[p.activeExamOrder.currentStep];
          const label = p.activeExamOrder.keaVisibleStatus || step?.label || '';
          return label.toLowerCase() === filters.sampleStatus.toLowerCase();
        });
      }
      return list;
  },

  async getFilters() {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const species = [...new Set(list.map((p) => p.species).filter(Boolean))];
      const breeds = [...new Set(list.map((p) => p.breed).filter(Boolean))];
      return {
        species: species.length > 0 ? species : ['Canino', 'Felino'],
        breeds: breeds.length > 0 ? breeds : ['Mestizo', 'Siamés', 'Golden Retriever', 'Bulldog Francés', 'Rottweiler'],
        sampleStatuses: ['Resultado enviado', 'Validación médica', 'En análisis qPCR', 'Muestra recibida', 'Solicitud creada'],
        availableStatuses: PATIENT_STATUSES,
      };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.get(`${API_BASE_URL}/filters`, { timeout: 2000 });
        return response.data.data;
      } catch (_) {}
    }
    return {
      species: ['Felino', 'Canino'],
      breeds: ['Siamés', 'Golden Retriever', 'Bulldog Francés', 'Rottweiler'],
      sampleStatuses: ['Resultado enviado', 'En análisis qPCR', 'Muestra recibida', 'Solicitud creada'],
      availableStatuses: PATIENT_STATUSES,
    };
  },

  async updatePatient(id, updatedData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Paciente no encontrado');
      if (list[idx].status === 'fallecido') {
        throw new Error('Acceso denegado: La ficha de un paciente fallecido está bloqueada y no admite modificaciones.');
      }
      const currentPatient = list[idx];
      const isSterilized = currentPatient.isSterilized
        ? true
        : (updatedData.isSterilized !== undefined ? Boolean(updatedData.isSterilized) : Boolean(currentPatient.isSterilized));

      const auditChanges = [];
      if (updatedData.status && updatedData.status !== currentPatient.status) {
        auditChanges.push({ campo: 'Estado Clínico', categoria: 'Clínica', anterior: currentPatient.status, nuevo: updatedData.status });
      }
      if (updatedData.weight && updatedData.weight !== currentPatient.weight) {
        auditChanges.push({ campo: 'Peso', categoria: 'Medidas', anterior: currentPatient.weight || 'N/A', nuevo: updatedData.weight });
      }
      if (updatedData.isSterilized !== undefined && Boolean(updatedData.isSterilized) !== Boolean(currentPatient.isSterilized)) {
        auditChanges.push({ campo: 'Esterilización', categoria: 'Reproducción', anterior: currentPatient.isSterilized ? 'Esterilizado' : 'Entero', nuevo: updatedData.isSterilized ? 'Esterilizado' : 'Entero' });
      }
      if (updatedData.allergies !== undefined && updatedData.allergies !== currentPatient.allergies) {
        auditChanges.push({ campo: 'Alergias Conocidas', categoria: 'Clínica', anterior: currentPatient.allergies || 'Ninguna', nuevo: updatedData.allergies || 'Ninguna' });
      }
      if (updatedData.notes !== undefined && updatedData.notes !== currentPatient.notes) {
        auditChanges.push({ campo: 'Notas Médicas', categoria: 'Observaciones', anterior: currentPatient.notes || 'Sin notas', nuevo: updatedData.notes || 'Sin notas' });
      }
      if (updatedData.riskFactors) {
        const rf = updatedData.riskFactors;
        const crf = currentPatient.riskFactors || {};
        if (rf.habitat !== undefined && rf.habitat !== crf.habitat) {
          auditChanges.push({ campo: 'Hábitat', categoria: 'Factores de Riesgo', anterior: crf.habitat || 'No especificado', nuevo: rf.habitat });
        }
        if (rf.coastalRescue !== undefined && rf.coastalRescue !== crf.coastalRescue) {
          auditChanges.push({ campo: 'Rescate Zona Costera', categoria: 'Factores de Riesgo', anterior: crf.coastalRescue ? 'Sí' : 'No', nuevo: rf.coastalRescue ? 'Sí' : 'No' });
        }
        if (rf.recentTravel !== undefined && rf.recentTravel !== crf.recentTravel) {
          auditChanges.push({ campo: 'Viaje Reciente', categoria: 'Factores de Riesgo', anterior: crf.recentTravel ? 'Sí' : 'No', nuevo: rf.recentTravel ? 'Sí' : 'No' });
        }
        if (rf.parasiteExposure !== undefined && rf.parasiteExposure !== crf.parasiteExposure) {
          auditChanges.push({ campo: 'Exposición a Parásitos', categoria: 'Factores de Riesgo', anterior: crf.parasiteExposure ? 'Sí' : 'No', nuevo: rf.parasiteExposure ? 'Sí' : 'No' });
        }
      }
      if (updatedData.vitalSigns) {
        const vs = updatedData.vitalSigns;
        const cvs = currentPatient.healthMetrics?.vitalSigns || {};
        if (vs.temperature && vs.temperature !== cvs.temperature) {
          auditChanges.push({ campo: 'Temperatura', categoria: 'Constantes Vitales', anterior: cvs.temperature || 'N/A', nuevo: vs.temperature });
        }
        if (vs.heartRate && vs.heartRate !== cvs.heartRate) {
          auditChanges.push({ campo: 'Frecuencia Cardíaca', categoria: 'Constantes Vitales', anterior: cvs.heartRate || 'N/A', nuevo: vs.heartRate });
        }
        if (vs.respiratoryRate && vs.respiratoryRate !== cvs.respiratoryRate) {
          auditChanges.push({ campo: 'Frecuencia Respiratoria', categoria: 'Constantes Vitales', anterior: cvs.respiratoryRate || 'N/A', nuevo: vs.respiratoryRate });
        }
        if (vs.mucosa && vs.mucosa !== cvs.mucosa) {
          auditChanges.push({ campo: 'Color de Mucosas', categoria: 'Constantes Vitales', anterior: cvs.mucosa || 'N/A', nuevo: vs.mucosa });
        }
        if (vs.capillaryRefillTime && vs.capillaryRefillTime !== cvs.capillaryRefillTime) {
          auditChanges.push({ campo: 'TLLC', categoria: 'Constantes Vitales', anterior: cvs.capillaryRefillTime || 'N/A', nuevo: String(vs.capillaryRefillTime) + ' seg' });
        }
      }

      const now = new Date();
      const dateStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });

      const auditEntry = {
        id: 'AUD-' + String(Date.now()),
        fecha: dateStr,
        timestamp: now.toISOString(),
        veterinario: 'Dr. Alejandro Morales',
        rol: 'Director Médico / Admin',
        accion: auditChanges.length > 0 ? ('Modificación de ' + auditChanges.length + ' campo(s)') : 'Edición y verificación de ficha',
        cambios: auditChanges.length > 0 ? auditChanges : [{ campo: 'Expediente', categoria: 'General', anterior: 'Revisión médica', nuevo: 'Guardado actualizado' }],
      };

      const currentAuditHistory = Array.isArray(currentPatient.auditHistory) && currentPatient.auditHistory.length > 0
        ? currentPatient.auditHistory
        : [];

      list[idx] = {
        ...currentPatient,
        ...updatedData,
        isSterilized,
        auditHistory: [auditEntry, ...currentAuditHistory],
        owner: {
          ...currentPatient.owner,
          ...(updatedData.owner || {}),
        },
        riskFactors: {
          ...currentPatient.riskFactors,
          ...(updatedData.riskFactors || {}),
        },
        medicalAdmission: {
          ...currentPatient.medicalAdmission,
          ...(updatedData.medicalAdmission || {}),
        },
        healthMetrics: {
          ...currentPatient.healthMetrics,
          ...(updatedData.healthMetrics || {}),
          vitalSigns: {
            ...currentPatient.healthMetrics?.vitalSigns,
            ...(updatedData.vitalSigns || updatedData.healthMetrics?.vitalSigns || {}),
          },
        },
      };

      saveStoredMockPatients(list);
      return list[idx];
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.put(`${API_BASE_URL}/${id}`, updatedData);
        return response.data.data;
      } catch (err) {
        if (err.response && err.response.data && err.response.data.message) {
          throw new Error(err.response.data.message);
        }
      }
    }
    const idx = localPatientsStore.findIndex((p) => p.id === id);
      if (idx !== -1) {
        if (localPatientsStore[idx].status === 'fallecido') {
          throw new Error('Acceso denegado: La ficha de un paciente fallecido está bloqueada y no admite modificaciones.');
        }
        const currentPatient = localPatientsStore[idx];
        const isSterilized = currentPatient.isSterilized
          ? true
          : (updatedData.isSterilized !== undefined ? Boolean(updatedData.isSterilized) : Boolean(currentPatient.isSterilized));

        const now = new Date();
        const dateStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
          ' ' + now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });
        const dateOnlyStr = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });

        // Calcular historial de auditoría y registros evolutivos
        const auditChanges = [];

        // 1. Historial Evolutivo de Peso
        let updatedWeightHistory = Array.isArray(currentPatient.healthMetrics?.weightHistory)
          ? [...currentPatient.healthMetrics.weightHistory]
          : [];
        if (updatedData.weight && updatedData.weight !== currentPatient.weight) {
          auditChanges.push({
            campo: 'Peso Corporal',
            categoria: 'Medidas e Histórico',
            anterior: currentPatient.weight || 'N/A',
            nuevo: updatedData.weight,
          });
          updatedWeightHistory = [{ date: dateOnlyStr, weight: updatedData.weight }, ...updatedWeightHistory];
        }

        if (updatedData.status && updatedData.status !== currentPatient.status) {
          auditChanges.push({ campo: 'Estado Clínico', categoria: 'Clínica', anterior: currentPatient.status, nuevo: updatedData.status });
        }
        if (updatedData.isSterilized !== undefined && Boolean(updatedData.isSterilized) !== Boolean(currentPatient.isSterilized)) {
          auditChanges.push({ campo: 'Esterilización', categoria: 'Reproducción', anterior: currentPatient.isSterilized ? 'Esterilizado' : 'Entero', nuevo: updatedData.isSterilized ? 'Esterilizado' : 'Entero' });
        }
        if (updatedData.allergies !== undefined && updatedData.allergies !== currentPatient.allergies) {
          auditChanges.push({ campo: 'Alergias Conocidas', categoria: 'Clínica', anterior: currentPatient.allergies || 'Ninguna', nuevo: updatedData.allergies || 'Ninguna' });
        }
        if (updatedData.notes !== undefined && updatedData.notes !== currentPatient.notes) {
          auditChanges.push({ campo: 'Notas Médicas', categoria: 'Observaciones', anterior: currentPatient.notes || 'Sin notas', nuevo: updatedData.notes || 'Sin notas' });
        }
        if (updatedData.riskFactors) {
          const rf = updatedData.riskFactors;
          const crf = currentPatient.riskFactors || {};
          if (rf.habitat !== undefined && rf.habitat !== crf.habitat) {
            auditChanges.push({ campo: 'Hábitat', categoria: 'Factores de Riesgo', anterior: crf.habitat || 'No especificado', nuevo: rf.habitat });
          }
          if (rf.coastalRescue !== undefined && rf.coastalRescue !== crf.coastalRescue) {
            auditChanges.push({ campo: 'Rescate Zona Costera', categoria: 'Factores de Riesgo', anterior: crf.coastalRescue ? 'Sí' : 'No', nuevo: rf.coastalRescue ? 'Sí' : 'No' });
          }
          if (rf.recentTravel !== undefined && rf.recentTravel !== crf.recentTravel) {
            auditChanges.push({ campo: 'Viaje Reciente', categoria: 'Factores de Riesgo', anterior: crf.recentTravel ? 'Sí' : 'No', nuevo: rf.recentTravel ? 'Sí' : 'No' });
          }
          if (rf.parasiteExposure !== undefined && rf.parasiteExposure !== crf.parasiteExposure) {
            auditChanges.push({ campo: 'Exposición a Parásitos', categoria: 'Factores de Riesgo', anterior: crf.parasiteExposure ? 'Sí' : 'No', nuevo: rf.parasiteExposure ? 'Sí' : 'No' });
          }
        }

        // 2. Historial de Constantes Vitales
        let updatedVitalSignsHistory = Array.isArray(currentPatient.healthMetrics?.vitalSignsHistory)
          ? [...currentPatient.healthMetrics.vitalSignsHistory]
          : [];
        let hasVitalSignsChange = false;
        if (updatedData.vitalSigns || updatedData.healthMetrics?.vitalSigns) {
          const vs = updatedData.vitalSigns || updatedData.healthMetrics?.vitalSigns;
          const cvs = currentPatient.healthMetrics?.vitalSigns || {};
          if (vs.temperature && vs.temperature !== cvs.temperature) {
            hasVitalSignsChange = true;
            auditChanges.push({ campo: 'Temperatura', categoria: 'Constantes Vitales', anterior: cvs.temperature || 'N/A', nuevo: vs.temperature });
          }
          if (vs.heartRate && vs.heartRate !== cvs.heartRate) {
            hasVitalSignsChange = true;
            auditChanges.push({ campo: 'Frecuencia Cardíaca', categoria: 'Constantes Vitales', anterior: cvs.heartRate || 'N/A', nuevo: vs.heartRate });
          }
          if (vs.respiratoryRate && vs.respiratoryRate !== cvs.respiratoryRate) {
            hasVitalSignsChange = true;
            auditChanges.push({ campo: 'Frecuencia Respiratoria', categoria: 'Constantes Vitales', anterior: cvs.respiratoryRate || 'N/A', nuevo: vs.respiratoryRate });
          }
          if (vs.mucosa && vs.mucosa !== cvs.mucosa) {
            hasVitalSignsChange = true;
            auditChanges.push({ campo: 'Color de Mucosas', categoria: 'Constantes Vitales', anterior: cvs.mucosa || 'N/A', nuevo: vs.mucosa });
          }
          if (vs.capillaryRefillTime && vs.capillaryRefillTime !== cvs.capillaryRefillTime) {
            hasVitalSignsChange = true;
            auditChanges.push({ campo: 'TLLC (Llenado Capilar)', categoria: 'Constantes Vitales', anterior: cvs.capillaryRefillTime ? `${cvs.capillaryRefillTime} seg` : 'N/A', nuevo: `${vs.capillaryRefillTime} seg` });
          }
          if (hasVitalSignsChange) {
            updatedVitalSignsHistory = [
              {
                id: `VS-${Date.now()}`,
                date: dateStr,
                temperature: vs.temperature || cvs.temperature || 'N/A',
                heartRate: vs.heartRate || cvs.heartRate || 'N/A',
                respiratoryRate: vs.respiratoryRate || cvs.respiratoryRate || 'N/A',
                mucosa: vs.mucosa || cvs.mucosa || 'N/A',
                capillaryRefillTime: vs.capillaryRefillTime || cvs.capillaryRefillTime || 'N/A',
              },
              ...updatedVitalSignsHistory,
            ];
          }
        }

        // 3. Historial de Estado Preventivo (Vacunación y Desparasitación)
        let updatedPreventiveHistory = Array.isArray(currentPatient.medicalAdmission?.preventiveHistory)
          ? [...currentPatient.medicalAdmission.preventiveHistory]
          : [];
        let hasPreventiveChange = false;
        if (updatedData.medicalAdmission) {
          const ma = updatedData.medicalAdmission;
          const cma = currentPatient.medicalAdmission || {};
          if (ma.vaccinationStatus && ma.vaccinationStatus !== cma.vaccinationStatus) {
            hasPreventiveChange = true;
            auditChanges.push({ campo: 'Estado de Vacunación', categoria: 'Estado Preventivo', anterior: cma.vaccinationStatus || 'N/A', nuevo: ma.vaccinationStatus });
          }
          if (ma.lastVaccinationDate && ma.lastVaccinationDate !== cma.lastVaccinationDate) {
            hasPreventiveChange = true;
            auditChanges.push({ campo: 'Fecha Última Vacunación', categoria: 'Estado Preventivo', anterior: cma.lastVaccinationDate || 'N/A', nuevo: ma.lastVaccinationDate });
          }
          if (ma.dewormingStatus && ma.dewormingStatus !== cma.dewormingStatus) {
            hasPreventiveChange = true;
            auditChanges.push({ campo: 'Estado de Desparasitación', categoria: 'Estado Preventivo', anterior: cma.dewormingStatus || 'N/A', nuevo: ma.dewormingStatus });
          }
          if (ma.lastDewormingDate && ma.lastDewormingDate !== cma.lastDewormingDate) {
            hasPreventiveChange = true;
            auditChanges.push({ campo: 'Fecha Última Desparasitación', categoria: 'Estado Preventivo', anterior: cma.lastDewormingDate || 'N/A', nuevo: ma.lastDewormingDate });
          }
          if (hasPreventiveChange) {
            updatedPreventiveHistory = [
              {
                id: `PREV-${Date.now()}`,
                date: dateStr,
                vaccinationStatus: ma.vaccinationStatus || cma.vaccinationStatus || 'Al día',
                lastVaccinationDate: ma.lastVaccinationDate || cma.lastVaccinationDate || '',
                dewormingStatus: ma.dewormingStatus || cma.dewormingStatus || 'Al día',
                lastDewormingDate: ma.lastDewormingDate || cma.lastDewormingDate || '',
              },
              ...updatedPreventiveHistory,
            ];
          }
        }

        if (updatedData.owner) {
          const ow = updatedData.owner;
          const cow = currentPatient.owner || {};
          if (ow.phone && ow.phone !== cow.phone) {
            auditChanges.push({ campo: 'Teléfono Tutor', categoria: 'Tutor', anterior: cow.phone || 'N/A', nuevo: ow.phone });
          }
          if (ow.address && ow.address !== cow.address) {
            auditChanges.push({ campo: 'Dirección Tutor', categoria: 'Tutor', anterior: cow.address || 'N/A', nuevo: ow.address });
          }
        }

        const auditEntry = {
          id: `AUD-${Date.now()}`,
          fecha: dateStr,
          timestamp: now.toISOString(),
          veterinario: 'Dr. Alejandro Morales',
          rol: 'Director Médico / Admin',
          accion: auditChanges.length > 0 ? `Modificación de ${auditChanges.length} campo(s)` : 'Edición y verificación de ficha',
          cambios: auditChanges.length > 0 ? auditChanges : [{ campo: 'Expediente', categoria: 'General', anterior: 'Revisión médica', nuevo: 'Guardado actualizado' }],
        };

        const currentAuditHistory = Array.isArray(currentPatient.auditHistory) && currentPatient.auditHistory.length > 0
          ? currentPatient.auditHistory
          : [
              {
                id: 'AUD-0',
                fecha: currentPatient.lastVisit || '10/01/2026',
                timestamp: new Date(Date.now() - 86400000 * 30).toISOString(),
                veterinario: 'Dr. Alejandro Morales',
                rol: 'Director Médico',
                accion: 'Registro y admisión inicial de paciente',
                cambios: [
                  { campo: 'Expediente Inicial', categoria: 'General', anterior: 'No existía', nuevo: 'Ficha médica creada' },
                  { campo: 'Hábitat Inicial', categoria: 'Factores de Riesgo', anterior: '-', nuevo: currentPatient.riskFactors?.habitat || 'Casa urbana' },
                ],
              },
            ];

        localPatientsStore[idx] = {
          ...currentPatient,
          ...updatedData,
          isSterilized,
          auditHistory: [auditEntry, ...currentAuditHistory],
          owner: {
            ...localPatientsStore[idx].owner,
            ...(updatedData.owner || {}),
          },
          riskFactors: {
            ...localPatientsStore[idx].riskFactors,
            ...(updatedData.riskFactors || {}),
          },
          medicalAdmission: {
            ...localPatientsStore[idx].medicalAdmission,
            ...(updatedData.medicalAdmission || {}),
            preventiveHistory: updatedPreventiveHistory,
          },
          healthMetrics: {
            ...localPatientsStore[idx].healthMetrics,
            ...(updatedData.healthMetrics || {}),
            weightHistory: updatedWeightHistory,
            vitalSignsHistory: updatedVitalSignsHistory,
            vitalSigns: {
              ...localPatientsStore[idx].healthMetrics?.vitalSigns,
              ...(updatedData.vitalSigns || updatedData.healthMetrics?.vitalSigns || {}),
            },
          },
        };

        // Sincronizar actualización directamente con Kea Tools vía PATCH /records/{keaRecordId}
        if (currentPatient.keaRecordId) {
          try {
            const keaPayload = {};
            if (updatedData.weight !== undefined) {
              keaPayload.PESO_KG = parseFloat(String(updatedData.weight).replace(/[^0-9.]/g, '')) || 5;
            }
            if (updatedData.status !== undefined) {
              keaPayload.ESTADO = updatedData.status.toLowerCase();
            }
            if (updatedData.age !== undefined) {
              keaPayload.EDAD = String(updatedData.age);
            }
            if (updatedData.sex !== undefined) {
              keaPayload.SEXO = (updatedData.sex || 'Macho').toLowerCase().startsWith('h') ? 'Hembra' : 'Macho';
            }
            if (updatedData.breed !== undefined) {
              keaPayload.RAZA = updatedData.breed;
            }
            if (updatedData.species !== undefined) {
              keaPayload.ESPECIE = updatedData.species;
            }
            if (updatedData.name !== undefined || updatedData.lastName !== undefined) {
              keaPayload.NOMBRE = `${updatedData.name || currentPatient.name || ''} ${updatedData.lastName || currentPatient.lastName || ''}`.trim();
            }

            if (Object.keys(keaPayload).length > 0) {
              const keaUpdateUrl = `${KEA_API_URL}/${currentPatient.keaRecordId}`;
              await fetch(keaUpdateUrl, {
                method: 'PATCH',
                headers: {
                  'Authorization': `Bearer ${KEA_BEARER_TOKEN}`,
                  'Content-Type': 'application/json',
                  'Accept': 'application/json',
                },
                body: JSON.stringify(keaPayload),
              });
            }
          } catch (keaErr) {
            console.warn('Advertencia al sincronizar PATCH con Kea:', keaErr.message);
          }
        }

        // Sincronizar actualización del Propietario en Kea Tools (tabla PROPIETARIO)
        if (updatedData.owner || updatedData.ownerName || updatedData.ownerPhone) {
          try {
            const mergedOwner = {
              ...(currentPatient.owner || {}),
              ...(updatedData.owner || {}),
              ownerName: updatedData.owner?.name || updatedData.ownerName || currentPatient.owner?.name,
              ownerPhone: updatedData.owner?.phone || updatedData.ownerPhone || currentPatient.owner?.phone,
              ownerEmail: updatedData.owner?.email || updatedData.ownerEmail || currentPatient.owner?.email,
              ownerAddress: updatedData.owner?.address || updatedData.ownerAddress || currentPatient.owner?.address,
              ownerCity: updatedData.owner?.city || updatedData.ownerCity || currentPatient.owner?.city,
              ownerDepartment: updatedData.owner?.department || updatedData.ownerDepartment || currentPatient.owner?.department,
              ownerDocumentType: updatedData.owner?.documentType || currentPatient.owner?.documentType || 'CC',
              ownerDocumentNumber: updatedData.owner?.documentNumber || currentPatient.owner?.documentNumber || '',
              ownerCode: updatedData.owner?.code || currentPatient.owner?.code || '',
            };
            const ownerSaveRes = await createOwnerInKea(mergedOwner, currentPatient.clinicNit || '900000001');
            if (ownerSaveRes && ownerSaveRes.code) {
              localPatientsStore[idx].owner.code = ownerSaveRes.code;
            }
          } catch (ownerKeaErr) {
            console.warn('[Kea DB PROPIETARIO] Aviso al actualizar tutor en Kea:', ownerKeaErr.message);
          }
        }

        return localPatientsStore[idx];
      }
      throw new Error('Paciente no encontrado');
  },

  async deletePatient(id) {
    if (PAUSE_DATABASE_CONNECTION) {
      let list = getStoredMockPatients();
      list = list.filter((p) => p.id !== id);
      saveStoredMockPatients(list);
      return { success: true, message: 'Paciente eliminado correctamente' };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.delete(`${API_BASE_URL}/${id}`);
        return response.data;
      } catch (err) {
        console.warn('Backend local no disponible, inactivando en Kea Tools...', err.message);
      }
    }
    const patient = localPatientsStore.find((p) => p.id === id);
      if (patient && patient.keaRecordId) {
        try {
          const keaUrl = `${KEA_API_URL}/${patient.keaRecordId}`;
          await fetch(keaUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${KEA_BEARER_TOKEN}`,
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: JSON.stringify({ ESTADO: 'inactivo' }),
          });
        } catch (keaErr) {
          console.warn('Advertencia al inactivar en Kea:', keaErr.message);
        }
      }
      localPatientsStore = localPatientsStore.filter((p) => p.id !== id);
      return { success: true, message: 'Paciente inactivado correctamente' };
  },

  async requestExam(id, examData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const patient = list.find((p) => p.id === id);
      if (!patient) throw new Error('Paciente no encontrado');
      if (patient.status === 'fallecido') throw new Error('No se pueden solicitar exámenes para un paciente fallecido.');

      const now = new Date();
      const formattedDate = now.toLocaleDateString('es-ES') + ' - ' + now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const resolvedDoctor = (examData.requestedBy && examData.requestedBy !== 'Dr. Asignado')
        ? examData.requestedBy
        : (patient.attendingVet && patient.attendingVet !== 'Dr. Asignado' ? patient.attendingVet : 'Dr. Alejandro Morales');

      if ((!patient.attendingVet || patient.attendingVet === 'Dr. Asignado') && resolvedDoctor && resolvedDoctor !== 'Dr. Asignado') {
        patient.attendingVet = resolvedDoctor;
      }

      const reqCat = examData.requestCategory || (
        (examData.category && examData.category.toLowerCase().includes('clínic')) ||
        (examData.selectedClinicalExams && examData.selectedClinicalExams.length > 0) ? 'clinicas' :
        (examData.category && examData.category.toLowerCase().includes('microbiota')) ? 'microbiota' : 'qpcr'
      );
      const isClinicas = reqCat === 'clinicas';
      const isMicrobiota = reqCat === 'microbiota';

      const orderCategory = isClinicas
        ? 'Portafolio Clínico de Laboratorio'
        : isMicrobiota
        ? 'Microbiota Gastrointestinal (16S rRNA NGS)'
        : (examData.category || 'Biología Molecular Cuantitativa (qPCR)');

      const randomNum = Math.floor(100 + Math.random() * 900);
      const orderPrefix = isClinicas ? 'CLN' : isMicrobiota ? 'MIC' : 'ORD';
      const orderId = examData.id || (orderPrefix + '-2026-' + randomNum);
      const examCode = isClinicas ? ('CLN-2026-' + randomNum) : isMicrobiota ? ('MIC-2026-' + randomNum) : ('QPCR-2026-' + randomNum);

      patient.activeExamOrder = {
        ...examData,
        id: orderId,
        examCode,
        testName: examData.testName || (isClinicas ? 'Pruebas Diagnósticas Clínicas' : isMicrobiota ? 'Microbiota Gastrointestinal' : 'Panel Diagnóstico Molecular qPCR'),
        category: orderCategory,
        requestCategory: reqCat,
        sampleType: examData.sampleType || (isClinicas ? 'Muestra biológica de laboratorio clínico' : isMicrobiota ? 'Muestra fecal en tubo estabilizador' : 'Hisopado / Muestra biológica'),
        priority: examData.urgency || 'Normal (24-48h)',
        requestedBy: resolvedDoctor,
        doctor: resolvedDoctor,
        laboratory: isClinicas ? 'VetLab Central - Laboratorio Clínico y Hematología' : isMicrobiota ? 'VetLab Central - Plataforma Metagenómica' : 'VetLab Central - Unidad de Genómica',
        targets: examData.targets || (isClinicas ? 'Parámetros de laboratorio clínico' : isMicrobiota ? 'Perfil taxonómico bacteriano' : 'Detección cuantitativa de patógenos diana'),
        syndromes: examData.syndromes || [],
        findings: examData.findings || [],
        totalPrice: examData.totalPrice || (isClinicas ? '$45.000' : '$145.000'),
        examType: examData.examType || 'nuevo',
        previousExamCode: examData.previousExamCode || null,
        cuadroHematico: examData.cuadroHematico || null,
        historiaClinica: examData.historiaClinica || null,
        requestedAt: formattedDate,
        currentStep: 0,
        steps: isClinicas ? [
          { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Ingreso al laboratorio clínico y código de barras', date: 'Pendiente', completed: false },
          { label: 'En análisis clínico', desc: 'Procesamiento en analizador hematológico / químico / coagulación', date: 'Pendiente', completed: false },
          { label: 'Validación médica', desc: 'Resultados validados por bacteriólogo y patólogo clínico', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe clínico emitido y disponible para descarga', date: 'Pendiente', completed: false },
        ] : isMicrobiota ? [
          { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Recepción del tubo estabilizador en laboratorio', date: 'Pendiente', completed: false },
          { label: 'En secuenciación NGS', desc: 'Extracción metagenómica y secuenciación masiva 16S rRNA', date: 'Pendiente', completed: false },
          { label: 'Bioinformática médica', desc: 'Perfil taxonómico y cálculo del índice de disbiosis', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe metagenómico emitido', date: 'Pendiente', completed: false },
        ] : [
          { label: 'Solicitud creada', desc: 'Orden médica generada', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Ingreso a laboratorio', date: 'Pendiente', completed: false },
          { label: 'En análisis qPCR', desc: 'Extracción y amplificación en termociclador', date: 'Pendiente', completed: false },
          { label: 'Validación médica', desc: 'Curvas de amplificación verificadas por patólogo molecular', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: 'Pendiente', completed: false },
        ],
      };

      if (examData.isSterilized !== undefined && examData.isSterilized !== null) {
        patient.isSterilized = Boolean(examData.isSterilized);
      }
      if (examData.allergies !== undefined) {
        patient.allergies = examData.allergies;
        patient.hasAllergies = Boolean(examData.allergies && examData.allergies.trim().length > 0);
      }
      if (examData.riskFactors) {
        patient.riskFactors = { ...(patient.riskFactors || {}), ...examData.riskFactors };
      }
      if (examData.cuadroHematico) {
        patient.cuadroHematico = examData.cuadroHematico;
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        patient.medicalAdmission.cuadroHematico = examData.cuadroHematico;
      }
      if (examData.historiaClinica) {
        patient.historiaClinica = examData.historiaClinica;
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        patient.medicalAdmission.historiaClinica = examData.historiaClinica;
      }
      if (examData.consultationType || examData.generalCondition || examData.medicalAdmission) {
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        if (examData.consultationType || examData.medicalAdmission?.consultationType) {
          patient.medicalAdmission.consultationType = examData.consultationType || examData.medicalAdmission.consultationType;
        }
        if (examData.generalCondition || examData.medicalAdmission?.generalCondition) {
          patient.medicalAdmission.generalCondition = examData.generalCondition || examData.medicalAdmission.generalCondition;
        }
      }

      let examAgents = [];
      if (isClinicas && examData.selectedClinicalExams && Array.isArray(examData.selectedClinicalExams) && examData.selectedClinicalExams.length > 0) {
        examAgents = examData.selectedClinicalExams.map((e) => ({
          name: e.nombre || e.name,
          isPositive: false,
          isAltered: false,
          result: 'Normal / En rango',
          ct: '',
          load: 'En análisis de laboratorio',
        }));
      } else if (examData.profiles && Array.isArray(examData.profiles)) {
        examData.profiles.forEach((p) => {
          if (p.agents && Array.isArray(p.agents)) {
            p.agents.forEach((agentName) => {
              examAgents.push({
                name: agentName,
                isPositive: false,
                result: 'En análisis molecular',
                ct: 'Pendiente',
                load: 'En cola',
              });
            });
          }
        });
      } else if (examData.targets && typeof examData.targets === 'string') {
        examAgents = examData.targets
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .map((agentName) => ({
            name: agentName,
            isPositive: false,
            result: isClinicas ? 'Normal / En rango' : 'En análisis molecular',
            ct: isClinicas ? '' : 'Pendiente',
            load: isClinicas ? 'En análisis' : 'En cola',
          }));
      }

      if (examAgents.length === 0) {
        examAgents = [
          {
            name: patient.activeExamOrder.testName,
            isPositive: false,
            isAltered: false,
            result: isClinicas ? 'Normal / En rango' : 'Negativo / En análisis',
            ct: '',
            load: isClinicas ? 'Parámetros esperados' : 'En cola',
          }
        ];
      }

      const examEntry = {
        id: examCode,
        examCode,
        orderId,
        testName: patient.activeExamOrder.testName,
        category: orderCategory,
        requestCategory: reqCat,
        date: now.toLocaleDateString('es-ES'),
        requestedAt: formattedDate,
        receivedAt: 'Pendiente (en recepción)',
        status: 'Solicitud creada',
        sampleType: patient.activeExamOrder.sampleType,
        doctor: resolvedDoctor,
        requestedBy: resolvedDoctor,
        resultSummary: isClinicas
          ? 'En procesamiento de laboratorio clínico'
          : isMicrobiota
          ? 'En secuenciación metagenómica 16S'
          : 'En cola de extracción y amplificación molecular',
        methodology: isClinicas
          ? 'Analítica clínica / Bioquímica / Coagulación / Hematología'
          : isMicrobiota
          ? 'Secuenciación masiva 16S rRNA (NGS)'
          : 'qPCR TaqMan multiplex en tiempo real',
        agents: examAgents,
        reportUrl: '#',
      };

      if (!patient.qpcrExams) patient.qpcrExams = [];
      patient.qpcrExams.unshift(examEntry);

      if (isClinicas) {
        if (!patient.clinicalExams) patient.clinicalExams = [];
        patient.clinicalExams.unshift(examEntry);
      } else if (isMicrobiota) {
        if (!patient.microbiotaExams) patient.microbiotaExams = [];
        patient.microbiotaExams.unshift(examEntry);
      }

      saveStoredMockPatients(list);
      return patient.activeExamOrder;
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.post(`${API_BASE_URL}/${id}/exam`, examData, { timeout: 15000 });
        return response.data.data;
      } catch (err) {
        if (err.response) {
          throw new Error(err.response.data?.message || `Error del servidor (${err.response.status}) al generar la solicitud`);
        }
      }
    }
    await ensureKeaSynced();
    const patient = localPatientsStore.find((p) => p.id === id || p.id === `PAC-${id}` || `PAC-${p.id}` === id);
      if (!patient) throw new Error('Paciente no encontrado');
      if (patient.status === 'fallecido') throw new Error('No se pueden solicitar exámenes para un paciente fallecido.');

      const now = new Date();
      const formattedDate = `${now.toLocaleDateString('es-ES')} - ${now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;

      // Resolver responsable médico respetando sesión autenticada y descartando 'Dr. Asignado'
      const resolvedDoctor = (examData.requestedBy && examData.requestedBy !== 'Dr. Asignado')
        ? examData.requestedBy
        : (patient.attendingVet && patient.attendingVet !== 'Dr. Asignado' ? patient.attendingVet : 'Dr. Alejandro Morales');

      if ((!patient.attendingVet || patient.attendingVet === 'Dr. Asignado') && resolvedDoctor && resolvedDoctor !== 'Dr. Asignado') {
        patient.attendingVet = resolvedDoctor;
      }

      // Determinar categoría exacta del examen
      const reqCat = examData.requestCategory || (
        (examData.category && examData.category.toLowerCase().includes('clínic')) ||
        (examData.selectedClinicalExams && examData.selectedClinicalExams.length > 0) ? 'clinicas' :
        (examData.category && examData.category.toLowerCase().includes('microbiota')) ? 'microbiota' : 'qpcr'
      );
      const isClinicas = reqCat === 'clinicas';
      const isMicrobiota = reqCat === 'microbiota';

      const orderCategory = isClinicas
        ? 'Portafolio Clínico de Laboratorio'
        : isMicrobiota
        ? 'Microbiota Gastrointestinal (16S rRNA NGS)'
        : (examData.category || 'Biología Molecular Cuantitativa (qPCR)');

      const randomNum = Math.floor(100 + Math.random() * 900);
      const orderPrefix = isClinicas ? 'CLN' : isMicrobiota ? 'MIC' : 'ORD';

      let keaSolicitud = null;
      if (reqCat === 'qpcr') {
        const { basePayload, formPayload } = buildSolicitudWorkflowFormPayload(patient, examData);
        let payload = basePayload;
        let workflowStarted = false;

        try {
          const formResp = await fetch(KEA_SOLICITUD_FORM_URL, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${KEA_SOLICITUD_FORM_TOKEN}`,
              'Accept': 'application/json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(formPayload),
          });
          const formJson = await formResp.json();
          if (formResp.ok) {
            workflowStarted = true;
            keaSolicitud = {
              CODIGO: basePayload.CODIGO,
              id: formJson.instance_id || formJson.historyprocess || null,
              instanceId: formJson.instance_id || null,
              workflowStarted: true,
              ...formJson,
            };
            console.log(`[Kea Workflow] Actividad iniciada en Kea Tools: ${basePayload.CODIGO} (instance_id: ${formJson.instance_id})`);
          } else {
            console.warn(`[Kea Workflow] external-submissions rechazado (HTTP ${formResp.status}):`, formJson);
          }
        } catch (wfErr) {
          console.warn('[Kea Workflow] Error al invocar external-submissions, usando fallback BD:', wfErr.message);
        }

        if (!workflowStarted) {
          for (let attempt = 1; attempt <= 4; attempt++) {
            try {
              const resp = await fetch(KEA_SOLICITUDES_URL, {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${KEA_SOLICITUDES_TOKEN}`,
                  'Content-Type': 'application/json',
                  'Accept': 'application/json',
                },
                body: JSON.stringify(payload),
              });
              const resJson = await resp.json();
              if (resp.ok && (resJson.status === 'success' || !resJson.status)) {
                keaSolicitud = { ...(resJson.data || resJson), workflowStarted: false };
                console.log(`[Kea DB SOLICITUD_MUESTRA] Solicitud creada por fallback en Kea Tools: ${keaSolicitud.CODIGO || payload.CODIGO}`);
                break;
              } else {
                const msg = (resJson.message || JSON.stringify(resJson)).toLowerCase();
                console.warn(`[Kea DB SOLICITUD_MUESTRA] Intento ${attempt} rechazado:`, resJson.message || resJson);
                if (msg.includes('veterinaria') && payload.VETERINARIA !== '900000001') {
                  payload.VETERINARIA = '900000001';
                  continue;
                }
                if (msg.includes('paciente') && payload.PACIENTE !== 'PAC-PRUEBA-01') {
                  payload.PACIENTE = 'PAC-PRUEBA-01';
                  continue;
                }
                if (msg.includes('veterinario') && payload.VETERINARIO) {
                  delete payload.VETERINARIO;
                  continue;
                }
                keaSolicitud = { ...payload, workflowStarted: false };
                break;
              }
            } catch (keaErr) {
              console.warn(`[Kea DB SOLICITUD_MUESTRA] Error en intento ${attempt}:`, keaErr.message);
              if (attempt === 4) {
                keaSolicitud = { ...payload, workflowStarted: false };
              }
            }
          }
        }
      }

      const orderId = keaSolicitud?.CODIGO || examData.id || `${orderPrefix}-2026-${randomNum}`;
      const examCode = keaSolicitud?.CODIGO || (isClinicas ? `CLN-2026-${randomNum}` : isMicrobiota ? `MIC-2026-${randomNum}` : `QPCR-2026-${randomNum}`);

      patient.activeExamOrder = {
        ...examData,
        id: orderId,
        examCode,
        solicitudCodigo: keaSolicitud?.CODIGO || null,
        keaRecordId: keaSolicitud?.id || null,
        keaInstanceId: keaSolicitud?.instanceId || keaSolicitud?.instance_id || null,
        workflowStarted: Boolean(keaSolicitud?.workflowStarted),
        testName: examData.testName || (isClinicas ? 'Pruebas Diagnósticas Clínicas' : isMicrobiota ? 'Microbiota Gastrointestinal' : 'Panel Diagnóstico Molecular qPCR'),
        category: orderCategory,
        requestCategory: reqCat,
        sampleType: examData.sampleType || (isClinicas ? 'Muestra biológica de laboratorio clínico' : isMicrobiota ? 'Muestra fecal en tubo estabilizador' : 'Hisopado / Muestra biológica'),
        priority: examData.urgency || 'Normal (24-48h)',
        requestedBy: resolvedDoctor,
        doctor: resolvedDoctor,
        laboratory: isClinicas ? 'VetLab Central - Laboratorio Clínico y Hematología' : isMicrobiota ? 'VetLab Central - Plataforma Metagenómica' : 'VetLab Central - Unidad de Genómica',
        targets: examData.targets || (isClinicas ? 'Parámetros de laboratorio clínico' : isMicrobiota ? 'Perfil taxonómico bacteriano' : 'Detección cuantitativa de patógenos diana'),
        syndromes: examData.syndromes || [],
        findings: examData.findings || [],
        totalPrice: examData.totalPrice || (isClinicas ? '$45.000' : '$145.000'),
        examType: examData.examType || 'nuevo',
        previousExamCode: examData.previousExamCode || null,
        cuadroHematico: examData.cuadroHematico || null,
        historiaClinica: examData.historiaClinica || null,
        requestedAt: formattedDate,
        currentStep: 0,
        steps: isClinicas ? [
          { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Ingreso al laboratorio clínico y código de barras', date: 'Pendiente', completed: false },
          { label: 'En análisis clínico', desc: 'Procesamiento en analizador hematológico / químico / coagulación', date: 'Pendiente', completed: false },
          { label: 'Validación médica', desc: 'Resultados validados por bacteriólogo y patólogo clínico', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe clínico emitido y disponible para descarga', date: 'Pendiente', completed: false },
        ] : isMicrobiota ? [
          { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Recepción del tubo estabilizador en laboratorio', date: 'Pendiente', completed: false },
          { label: 'En secuenciación NGS', desc: 'Extracción metagenómica y secuenciación masiva 16S rRNA', date: 'Pendiente', completed: false },
          { label: 'Bioinformática médica', desc: 'Perfil taxonómico y cálculo del índice de disbiosis', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe metagenómico emitido', date: 'Pendiente', completed: false },
        ] : [
          { label: 'Solicitud creada', desc: 'Orden médica generada', date: formattedDate, completed: true },
          { label: 'Muestra recibida', desc: 'Recepción y código de barras en laboratorio', date: 'Pendiente', completed: false },
          { label: 'En análisis qPCR', desc: 'Extracción y amplificación en termociclador', date: 'Pendiente', completed: false },
          { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: 'Pendiente', completed: false },
        ],
      };

      if (examData.isSterilized !== undefined && examData.isSterilized !== null) {
        patient.isSterilized = Boolean(examData.isSterilized);
      }
      if (examData.allergies !== undefined) {
        patient.allergies = examData.allergies;
        patient.hasAllergies = Boolean(examData.allergies && examData.allergies.trim().length > 0);
      }
      if (examData.riskFactors) {
        patient.riskFactors = {
          ...(patient.riskFactors || {}),
          ...examData.riskFactors,
        };
      }
      if (examData.cuadroHematico) {
        patient.cuadroHematico = examData.cuadroHematico;
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        patient.medicalAdmission.cuadroHematico = examData.cuadroHematico;
      }
      if (examData.historiaClinica) {
        patient.historiaClinica = examData.historiaClinica;
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        patient.medicalAdmission.historiaClinica = examData.historiaClinica;
      }
      if (examData.consultationType || examData.generalCondition || examData.medicalAdmission) {
        if (!patient.medicalAdmission) patient.medicalAdmission = {};
        if (examData.consultationType || examData.medicalAdmission?.consultationType) {
          patient.medicalAdmission.consultationType = examData.consultationType || examData.medicalAdmission.consultationType;
        }
        if (examData.generalCondition || examData.medicalAdmission?.generalCondition) {
          patient.medicalAdmission.generalCondition = examData.generalCondition || examData.medicalAdmission.generalCondition;
        }
      }

      let examAgents = [];
      if (isClinicas && examData.selectedClinicalExams && Array.isArray(examData.selectedClinicalExams) && examData.selectedClinicalExams.length > 0) {
        examAgents = examData.selectedClinicalExams.map((e) => ({
          name: e.nombre || e.name,
          isPositive: false,
          isAltered: false,
          result: 'Normal / En rango',
          ct: '',
          load: 'En análisis de laboratorio',
        }));
      } else if (examData.profiles && Array.isArray(examData.profiles)) {
        examData.profiles.forEach((p) => {
          if (p.agents && Array.isArray(p.agents)) {
            p.agents.forEach((agentName) => {
              examAgents.push({
                name: agentName,
                isPositive: false,
                result: 'En análisis molecular',
                ct: 'Pendiente',
                load: 'En cola',
              });
            });
          }
        });
      } else if (examData.targets && typeof examData.targets === 'string') {
        examAgents = examData.targets
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .map((agentName) => ({
            name: agentName,
            isPositive: false,
            result: isClinicas ? 'Normal / En rango' : 'En análisis molecular',
            ct: isClinicas ? '' : 'Pendiente',
            load: isClinicas ? 'En análisis' : 'En cola',
          }));
      }

      if (examAgents.length === 0) {
        examAgents = [
          {
            name: patient.activeExamOrder.testName,
            isPositive: false,
            isAltered: false,
            result: isClinicas ? 'Normal / En rango' : 'Negativo / En análisis',
            ct: '',
            load: isClinicas ? 'Parámetros esperados' : 'En cola',
          }
        ];
      }

      const examEntry = {
        id: examCode,
        examCode,
        orderId,
        solicitudCodigo: keaSolicitud?.CODIGO || null,
        keaRecordId: keaSolicitud?.id || null,
        testName: patient.activeExamOrder.testName,
        category: reqCat,
        requestCategory: reqCat,
        date: now.toLocaleDateString('es-ES'),
        requestedAt: formattedDate,
        receivedAt: 'Pendiente (en recepción)',
        status: 'Solicitud creada',
        sampleType: patient.activeExamOrder.sampleType,
        doctor: resolvedDoctor,
        requestedBy: resolvedDoctor,
        resultSummary: isClinicas
          ? 'En procesamiento de laboratorio clínico'
          : isMicrobiota
          ? 'En secuenciación metagenómica 16S'
          : 'En cola de extracción y amplificación molecular',
        methodology: isClinicas
          ? 'Analítica clínica / Bioquímica / Coagulación / Hematología'
          : isMicrobiota
          ? 'Secuenciación masiva 16S rRNA (NGS)'
          : 'qPCR TaqMan multiplex en tiempo real',
        agents: examAgents,
        reportUrl: '#',
      };

      if (!patient.qpcrExams) patient.qpcrExams = [];
      patient.qpcrExams.unshift(examEntry);

      if (isClinicas) {
        if (!patient.clinicalExams) patient.clinicalExams = [];
        patient.clinicalExams.unshift(examEntry);
      } else if (isMicrobiota) {
        if (!patient.microbiotaExams) patient.microbiotaExams = [];
        patient.microbiotaExams.unshift(examEntry);
      }

      return patient.activeExamOrder;
  },

  async addConsultation(patientId, consultationData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      const patient = list.find((p) => p.id === patientId);
      if (!patient) throw new Error('Paciente no encontrado');

      if (patient.status === 'fallecido') {
        const deceasedError = new Error('No se pueden registrar consultas médicas para un paciente fallecido.');
        deceasedError.statusCode = 403;
        throw deceasedError;
      }

      const now = new Date();
      const formattedDate = consultationData.date || now.toLocaleDateString('es-ES');
      const formattedTime = consultationData.time || now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const newConsultation = {
        id: 'CONS-' + String(Date.now()).slice(-4),
        date: formattedDate,
        time: formattedTime,
        vet: consultationData.vet || consultationData.doctorName || patient.attendingVet || 'Dr. Alejandro Morales',
        weight: consultationData.weight || patient.weight || '',
        clinicalStatus: consultationData.clinicalStatus || 'Bueno',
        vitalSigns: {
          heartRate: consultationData.vitalSigns?.heartRate || consultationData.vitalSignsHeartRate || 'No registrada',
          temperature: consultationData.vitalSigns?.temperature || consultationData.vitalSignsTemp || 'No registrada',
          respiratoryRate: consultationData.vitalSigns?.respiratoryRate || consultationData.vitalSignsResp || 'No registrada',
          mucosa: consultationData.vitalSigns?.mucosa || consultationData.vitalSignsMucosa || 'No registrada',
        },
        reason: consultationData.reason || '',
        medication: consultationData.medication || '',
        relevantBackground: consultationData.relevantBackground || '',
        observationsAndFollowUp: consultationData.observationsAndFollowUp || '',
      };

      if (!patient.consultations) patient.consultations = [];
      patient.consultations.unshift(newConsultation);

      if (consultationData.weight) {
        patient.weight = consultationData.weight;
        if (!patient.healthMetrics) patient.healthMetrics = {};
        if (!patient.healthMetrics.weightHistory) patient.healthMetrics.weightHistory = [];
        patient.healthMetrics.weightHistory.unshift({ date: formattedDate, weight: consultationData.weight });
      }

      if (consultationData.vitalSigns || consultationData.vitalSignsHeartRate) {
        if (!patient.healthMetrics) patient.healthMetrics = {};
        patient.healthMetrics.vitalSigns = {
          ...patient.healthMetrics.vitalSigns,
          ...newConsultation.vitalSigns,
        };
      }

      patient.lastVisit = formattedDate;

      saveStoredMockPatients(list);
      return {
        consultation: newConsultation,
        patient: { ...patient },
      };
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.post(`${API_BASE_URL}/${patientId}/consultations`, consultationData);
        return response.data.data;
      } catch (_) {}
    }
    const patient = localPatientsStore.find((p) => p.id === patientId);
      if (!patient) throw new Error('Paciente no encontrado');

      if (patient.status === 'fallecido') {
        const deceasedError = new Error('No se pueden registrar consultas médicas para un paciente fallecido.');
        deceasedError.statusCode = 403;
        throw deceasedError;
      }

      const now = new Date();
      const formattedDate = consultationData.date || now.toLocaleDateString('es-ES');
      const formattedTime = consultationData.time || now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

      const newConsultation = {
        date: formattedDate,
        time: formattedTime,
        vet: consultationData.vet || consultationData.doctorName || patient.attendingVet || 'Dr. Alejandro Morales',
        weight: consultationData.weight || patient.weight || '',
        clinicalStatus: consultationData.clinicalStatus || 'Bueno',
        vitalSigns: {
          heartRate: consultationData.vitalSigns?.heartRate || consultationData.vitalSignsHeartRate || 'No registrada',
          temperature: consultationData.vitalSigns?.temperature || consultationData.vitalSignsTemp || 'No registrada',
          respiratoryRate: consultationData.vitalSigns?.respiratoryRate || consultationData.vitalSignsResp || 'No registrada',
          mucosa: consultationData.vitalSigns?.mucosa || consultationData.vitalSignsMucosa || 'No registrada',
        },
        reason: consultationData.reason || '',
        medication: consultationData.medication || '',
        relevantBackground: consultationData.relevantBackground || '',
        observationsAndFollowUp: consultationData.observationsAndFollowUp || '',
      };

      if (!patient.consultations) patient.consultations = [];
      patient.consultations.unshift(newConsultation);

      if (consultationData.weight) {
        patient.weight = consultationData.weight;
        if (!patient.healthMetrics) patient.healthMetrics = {};
        if (!patient.healthMetrics.weightHistory) patient.healthMetrics.weightHistory = [];
        patient.healthMetrics.weightHistory.unshift({ date: formattedDate, weight: consultationData.weight });
      }

      if (consultationData.vitalSigns || consultationData.vitalSignsHeartRate) {
        if (!patient.healthMetrics) patient.healthMetrics = {};
        patient.healthMetrics.vitalSigns = {
          ...patient.healthMetrics.vitalSigns,
          ...newConsultation.vitalSigns,
        };
      }

      patient.lastVisit = formattedDate;

      return {
        consultation: newConsultation,
        patient: { ...patient },
      };
  },

  async createPatient(patientData) {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      let maxNum = 0;
      for (const p of list) {
        if (p.id && typeof p.id === 'string') {
          const m = p.id.match(/^PAC-(?:PRUEBA-|TEST-)?(d+)$/i);
          if (m) {
            const num = parseInt(m[1], 10);
            if (!isNaN(num) && num > maxNum) maxNum = num;
          }
        }
      }
      const newId = patientData.id || ('PAC-' + String(maxNum + 1).padStart(3, '0'));
      const ownerName = patientData.ownerName || (String(patientData.ownerFirstName || '') + ' ' + String(patientData.ownerLastName || '')).trim() || 'Tutor no registrado';
      const parsedWeight = patientData.weight ? (parseFloat(String(patientData.weight).replace(/[^0-9.]/g, '')) || 5) : 5;

      const newPatient = {
        id: newId,
        keaRecordId: Date.now(),
        avatar: patientData.avatar || (patientData.species?.toLowerCase().includes('felin') ? '🐱' : '🐶'),
        name: patientData.name,
        lastName: patientData.lastName || patientData.ownerLastName || '',
        fullName: (String(patientData.name || '') + ' ' + String(patientData.lastName || '')).trim(),
        species: patientData.species,
        otherSpecies: patientData.otherSpecies || '',
        breed: patientData.breed,
        sex: patientData.sex,
        birthDate: patientData.birthDate,
        age: patientData.age || '1 año',
        weight: patientData.weight ? (String(patientData.weight) + ' kg') : (String(parsedWeight) + ' kg'),
        sedeId: patientData.sedeId || 'sede-principal-80',
        sedeNombre: patientData.sedeNombre || 'Sede Principal - Calle 80',
        codigoSedeNit: patientData.codigoSedeNit || '#nit-900000001',
        clinicNit: patientData.clinicNit || '900000001',
        isSterilized: Boolean(patientData.isSterilized),
        hasAllergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)),
        allergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)) ? patientData.allergies.trim() : '',
        medicalBackground: patientData.medicalBackground || 'Sin antecedentes patológicos previos',
        owner: {
          code: finalOwnerCode,
          name: ownerName,
          firstName: patientData.ownerFirstName || ownerName.split(' ')[0] || '',
          lastName: patientData.ownerLastName || ownerName.split(' ').slice(1).join(' ') || '',
          phone: patientData.ownerPhone || '+57 300 000 0000',
          email: patientData.ownerEmail || 'tutor@ejemplo.com',
          city: patientData.ownerCity || 'Bogotá',
          address: patientData.ownerAddress || '',
        },
        riskFactors: {
          habitat: patientData.habitat || 'Interiores',
          livesWithOtherAnimals: Boolean(patientData.livesWithOtherAnimals),
          recentTravel: Boolean(patientData.recentTravel),
          ruralAccess: Boolean(patientData.ruralAccess),
          parasiteExposure: Boolean(patientData.parasiteExposure),
        },
        medicalAdmission: {
          isAsymptomatic: Boolean(patientData.isAsymptomatic),
          symptoms: patientData.symptoms || [],
          physicalFindings: patientData.physicalFindings || '',
          generalCondition: patientData.generalCondition || 'Estable',
          vaccinationStatus: patientData.vaccinationStatus || 'No registrado',
          lastVaccinationDate: patientData.vaccinationStatus === 'Desconocido' ? '' : (patientData.lastVaccinationDate || ''),
          dewormingStatus: patientData.dewormingStatus || 'No registrado',
          lastDewormingDate: patientData.dewormingStatus === 'Desconocido' ? '' : (patientData.lastDewormingDate || ''),
        },
        status: patientData.status || 'activo',
        lastVisit: new Date().toLocaleDateString('es-CO'),
        attendingVet: patientData.attendingVet || 'Dr. Alejandro Morales',
        notes: patientData.physicalFindings ? ('Admisión: ' + patientData.physicalFindings) : '',
        healthMetrics: {
          weightHistory: [{ date: new Date().toLocaleDateString('es-CO'), weight: String(parsedWeight) + ' kg' }],
          vitalSigns: {
            heartRate: patientData.vitalSignsHeartRate || patientData.vitalSigns?.heartRate || 'No registrada',
            temperature: patientData.vitalSignsTemp || patientData.vitalSigns?.temperature || 'No registrada',
            respiratoryRate: patientData.vitalSignsResp || patientData.vitalSigns?.respiratoryRate || 'No registrada',
            mucosa: patientData.vitalSignsMucosa || patientData.vitalSigns?.mucosa || 'No registrada',
          },
        },
        activeExamOrder: null,
        consultations: [
          {
            id: 'CON-' + String(Date.now()).slice(-4),
            date: new Date().toLocaleDateString('es-ES'),
            vet: patientData.attendingVet || 'Dr. Alejandro Morales',
            reason: 'Apertura de expediente',
            diagnosis: 'Evaluación inicial.',
            treatment: 'Apertura de ficha clínica y anamnesis.',
          },
        ],
        qpcrExams: [],
        clinicalExams: [],
        microbiotaExams: [],
        createdAt: new Date().toISOString(),
      };
      list.unshift(newPatient);
      saveStoredMockPatients(list);
      return newPatient;
    }
    if (API_BASE_URL) {
      try {
        const response = await axios.post(API_BASE_URL, patientData, { timeout: 2500 });
        if (response.data?.data) return response.data.data;
      } catch (err) {
        console.warn('Backend local no disponible o error al conectar, registrando directamente en Kea Tools...', err.message);
      }
    }

    let maxNum = 0;
    for (const p of localPatientsStore) {
      if (p.id && typeof p.id === 'string') {
        const m = p.id.match(/(?:ZZ-PAC-|PAC-)(\d+)/i);
        if (m) {
          const num = parseInt(m[1], 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      }
    }
    const safeBaseId = patientData.id && !patientData.id.startsWith('PAC-KEA-') && !patientData.id.startsWith('ZZ-PAC-')
      ? patientData.id
      : `PAC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const ownerName = patientData.ownerName || `${patientData.ownerFirstName || ''} ${patientData.ownerLastName || ''}`.trim() || 'Tutor no registrado';
    const parsedWeight = patientData.weight ? (parseFloat(String(patientData.weight).replace(/[^0-9.]/g, '')) || 5) : 5;
    const parsedAge = parseInt(patientData.age) || 1;
    const rawNit = String(patientData.clinicNit || patientData.nit || patientData.veterinaria || patientData.codigoSedeNit || '').replace(/[^0-9]/g, '');
    const nit = rawNit || '900000001';
    const preferredOwner = patientData.ownerCode || patientData.owner?.code || (patientData.ownerDocumentNumber ? `PROP-${patientData.ownerDocumentNumber}` : null) || 'PROP-PRUEBA-01';

    const symptoms = Array.isArray(patientData.medicalAdmission?.symptoms)
      ? patientData.medicalAdmission.symptoms.join(', ')
      : (patientData.symptoms || '');

    const birthDateStr = patientData.birthDate
      ? (String(patientData.birthDate).includes('T') ? patientData.birthDate : `${patientData.birthDate}T00:00:00-05:00`)
      : new Date().toISOString();

    // 1. Guardar Propietario en Kea Tools (base PROPIETARIO)
    let finalOwnerCode = preferredOwner;
    try {
      const ownerKeaRes = await createOwnerInKea(patientData, nit);
      if (ownerKeaRes && ownerKeaRes.success && ownerKeaRes.code) {
        finalOwnerCode = ownerKeaRes.code;
        console.log(`[Kea DB PROPIETARIO] Tutor confirmado para vincular a paciente: ${finalOwnerCode}`);
      } else {
        console.warn('[Kea DB PROPIETARIO] Aviso: No se pudo verificar la creación del tutor, asignando fallback a tutor activo existente.');
        finalOwnerCode = 'PROP-PRUEBA-01';
      }
    } catch (ownerErr) {
      console.warn('[Kea DB PROPIETARIO] Error al sincronizar tutor con Kea:', ownerErr.message);
      finalOwnerCode = 'PROP-PRUEBA-01';
    }

    // 2. Guardar Paciente en Kea Tools vía POST (base PACIENTE) con Auto-Healing Cascade
    const rawVetCode = patientData.attendingVetCode || patientData.vetCode || patientData.professionalCard || '';
    const safeVet = rawVetCode || (patientData.attendingVet && String(patientData.attendingVet).startsWith('TP-') ? patientData.attendingVet : undefined);

    let currentPatientCode = safeBaseId;
    let currentOwnerVal = finalOwnerCode;
    let currentNitVal = nit;
    let currentVetVal = safeVet;

    let keaRecordId = null;
    let lastKeaError = null;

    for (let attempt = 1; attempt <= 4; attempt++) {
      const pPayload = {
        CODIGO_PACIENTE: currentPatientCode,
        NOMBRE: `${patientData.name || ''} ${patientData.lastName || ''}`.trim() || 'Paciente sin nombre',
        ESPECIE: patientData.species || 'Canino',
        RAZA: patientData.breed || 'Mestizo',
        SEXO: (patientData.sex || 'macho').toLowerCase().startsWith('h') ? 'hembra' : 'macho',
        EDAD: parsedAge,
        PESO_KG: parsedWeight,
        FECHA_NACIMIENTO: birthDateStr,
        PROPIETARIO: currentOwnerVal,
        VETERINARIA: currentNitVal,
        ESTADO: (patientData.status || 'activo').toLowerCase(),
        ESPECIE_OTRO: patientData.otherSpecies || '',
        SINTOMAS: symptoms,
        CONDICION_CORPORAL: patientData.medicalAdmission?.bodyCondition || patientData.bodyCondition || '3/5',
        ESTERILIZADO: Boolean(patientData.isSterilized),
        ASINTOMATICO: Boolean(patientData.medicalAdmission?.isAsymptomatic ?? patientData.isAsymptomatic ?? true),
        MICROCHIP: patientData.microchip || '',
        ALERGIAS: Boolean(patientData.hasAllergies),
        ALERGIAS_CUAL: patientData.allergies || '',
        VIAJE_EXTERIOR: Boolean(patientData.riskFactors?.recentTravel ?? patientData.recentTravel),
        ULTIMO_PAIS_VISITADO: patientData.riskFactors?.lastVisitedCountry || '',
        ESTADO_CLINICO: patientData.medicalAdmission?.generalCondition || patientData.generalCondition || 'Estable',
      };
      if (currentVetVal) pPayload.VETERINARIO = currentVetVal;

      try {
        const keaRes = await fetch(KEA_API_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${KEA_BEARER_TOKEN}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify(pPayload),
        });

        const keaJson = await keaRes.json();

        if (keaRes.status === 201 || (keaRes.ok && (keaJson.status === 'success' || !keaJson.status))) {
          const rec = keaJson.data || keaJson;
          keaRecordId = rec.id || null;
          console.log(`[Kea DB PACIENTE] Paciente creado con éxito: ${currentPatientCode} (ID: ${keaRecordId})`);
          break;
        }

        const errMsg = String(keaJson.data?.message || keaJson.message || '');
        lastKeaError = errMsg;
        console.warn(`[Kea DB PACIENTE] Intento ${attempt} no exitoso (${errMsg})`);

        // Correcciones adaptativas según el error devuelto por Kea Tools
        if (errMsg.includes('único') || errMsg.includes('Código') || errMsg.includes('ya existe')) {
          currentPatientCode = `PAC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        }
        if (errMsg.includes('Propietario')) {
          currentOwnerVal = 'PROP-PRUEBA-01';
        }
        if (errMsg.includes('Veterinaria')) {
          currentNitVal = '900000001';
        }
        if (errMsg.includes('Veterinario')) {
          currentVetVal = undefined;
        }
      } catch (keaErr) {
        lastKeaError = keaErr.message;
        console.warn(`[Kea DB PACIENTE] Error de red en intento ${attempt}:`, keaErr.message);
      }
    }

    if (!keaRecordId && lastKeaError) {
      console.error('[Kea DB PACIENTE] Error al guardar en base de datos Kea Tools:', lastKeaError);
      throw new Error(`Error en base de datos Kea Tools: ${lastKeaError}`);
    }

    const newId = currentPatientCode;
    const newPatient = {
      id: newId,
      keaRecordId,
        avatar: patientData.avatar || (patientData.species?.toLowerCase().includes('felin') ? '🐱' : '🐶'),
        name: patientData.name,
        lastName: patientData.lastName || patientData.ownerLastName || '',
        fullName: `${patientData.name || ''} ${patientData.lastName || ''}`.trim(),
        species: patientData.species,
        otherSpecies: patientData.otherSpecies || '',
        breed: patientData.breed,
        sex: patientData.sex,
        birthDate: patientData.birthDate,
        age: patientData.age || '1 año',
        weight: patientData.weight ? `${patientData.weight} kg` : `${parsedWeight} kg`,
        clinicNit: nit,
        nit: nit,
        veterinaria: nit,
        clinicId: nit ? `kea-vet-${nit}` : null,
        sedeId: patientData.sedeId || 'sede-principal-80',
        sedeNombre: patientData.sedeNombre || 'Sede Principal - Calle 80',
        codigoSedeNit: patientData.codigoSedeNit || `#nit-${nit}`,
        isSterilized: Boolean(patientData.isSterilized),
        hasAllergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)),
        allergies: Boolean(patientData.hasAllergies && patientData.allergies?.trim() && !isNegativeAllergyText(patientData.allergies)) ? patientData.allergies.trim() : '',
        medicalBackground: patientData.medicalBackground || 'Sin antecedentes patológicos previos',
        owner: {
          code: finalOwnerCode,
          name: ownerName,
          firstName: patientData.ownerFirstName || ownerName.split(' ')[0] || '',
          lastName: patientData.ownerLastName || ownerName.split(' ').slice(1).join(' ') || '',
          documentType: patientData.ownerDocumentType || 'C.C.',
          documentNumber: patientData.ownerDocumentNumber || '',
          document: patientData.ownerDocumentNumber ? `${patientData.ownerDocumentType || 'C.C.'} ${patientData.ownerDocumentNumber}` : (patientData.ownerDocument || ''),
          phone: patientData.ownerPhone || '+57 300 000 0000',
          emergencyPhone: patientData.ownerEmergencyPhone || '',
          email: patientData.ownerEmail || 'tutor@ejemplo.com',
          department: patientData.ownerDepartment || 'Bogotá D.C.',
          city: patientData.ownerCity || 'Bogotá',
          address: patientData.ownerAddress || '',
          stratum: patientData.ownerStratum || 'Estrato 3',
          hasVetPlus: Boolean(patientData.ownerHasVetPlus),
          vetPlusCode: patientData.ownerVetPlusCode || '',
        },
        riskFactors: {
          habitat: patientData.habitat || 'Interiores',
          housingArea: patientData.housingArea || '',
          housingType: patientData.housingType || '',
          contactOutside: patientData.contactOutside || { hasContact: false, contactType: '' },
          livesWithOtherAnimals: Boolean(patientData.livesWithOtherAnimals),
          cohabitingSpecies: patientData.cohabitingSpecies || [],
          recentTravel: Boolean(patientData.recentTravel),
          recentTravelDetails: patientData.recentTravelDetails || '',
          ruralAccess: Boolean(patientData.ruralAccess),
          parasiteExposure: Boolean(patientData.parasiteExposure),
          outdoorWater: Boolean(patientData.outdoorWater),
          coastalRescue: Boolean(patientData.coastalRescue),
          coastalRescueLocation: patientData.coastalRescue ? (patientData.coastalRescueLocation || '') : '',
          otherRiskFactors: patientData.otherRiskFactors || '',
        },
        medicalAdmission: {
          isAsymptomatic: Boolean(patientData.isAsymptomatic),
          symptoms: patientData.symptoms || [],
          otherSymptoms: patientData.otherSymptoms || '',
          physicalFindings: patientData.physicalFindings || '',
          consultationType: patientData.consultationType || 'Consulta',
          generalCondition: patientData.generalCondition || 'Estable',
          vaccinationStatus: patientData.vaccinationStatus || 'No registrado',
          lastVaccinationDate: patientData.vaccinationStatus === 'Desconocido' ? '' : (patientData.lastVaccinationDate || ''),
          dewormingStatus: patientData.dewormingStatus || 'No registrado',
          lastDewormingDate: patientData.dewormingStatus === 'Desconocido' ? '' : (patientData.lastDewormingDate || ''),
          preventionNotes: patientData.preventionNotes || '',
          hasMicrochip: Boolean(patientData.hasMicrochip),
          microchipNumber: patientData.microchipNumber || '',
          hasTraveledAbroad: Boolean(patientData.hasTraveledAbroad),
          lastCountryVisited: patientData.lastCountryVisited || '',
        },
        status: patientData.status || 'activo',
        lastVisit: new Date().toLocaleDateString('es-CO'),
        attendingVet: patientData.attendingVet || 'Dr. Alejandro Morales',
        notes: patientData.physicalFindings ? `Admisión: ${patientData.physicalFindings}` : '',
        healthMetrics: {
          weightHistory: [{ date: new Date().toLocaleDateString('es-CO'), weight: `${parsedWeight} kg` }],
          vitalSigns: {
            heartRate: patientData.vitalSignsHeartRate || patientData.vitalSigns?.heartRate || 'No registrada',
            temperature: patientData.vitalSignsTemp || patientData.vitalSigns?.temperature || 'No registrada',
            respiratoryRate: patientData.vitalSignsResp || patientData.vitalSigns?.respiratoryRate || 'No registrada',
            mucosa: patientData.vitalSignsMucosa || patientData.vitalSigns?.mucosa || 'No registrada',
          },
          lastDiagnosticScore: 'Sin registros previos',
        },
        activeExamOrder: null,
        consultations: [
          {
            id: `CON-${Date.now().toString().slice(-4)}`,
            date: new Date().toLocaleDateString('es-ES'),
            vet: patientData.attendingVet || 'Dr. Alejandro Morales',
            reason: 'Apertura de expediente',
            diagnosis: 'Evaluación inicial.',
            treatment: 'Apertura de ficha clínica y anamnesis.',
          },
        ],
        qpcrExams: [],
        createdAt: new Date().toISOString(),
      };
      localPatientsStore.unshift(newPatient);
      return newPatient;
  },

  async testKea() {
    if (PAUSE_DATABASE_CONNECTION) {
      return {
        connected: true,
        message: 'Modo demostración activo (Conexión a base de datos externa en pausa).',
        code: 'MOCK_DEMO_MODE',
      };
    }
    if (API_BASE_URL) {
      try {
        const res = await axios.get(`${API_BASE_URL}/kea/test`, { timeout: 6000 });
        return res.data;
      } catch (err) {
        return {
          connected: false,
          message: err.response?.data?.message || err.message,
          code: err.response?.data?.code || 'ERROR',
          details: err.response?.data?.details,
        };
      }
    }
    try {
      const resp = await fetch(KEA_API_URL, {
        headers: {
          Authorization: `Bearer ${KEA_BEARER_TOKEN}`,
          Accept: 'application/json',
        },
      });
      return {
        connected: resp.ok,
        message: resp.ok ? 'Conexión exitosa a Kea Tools' : `Error HTTP ${resp.status}`,
      };
    } catch (err) {
      return {
        connected: false,
        message: err.message,
        code: 'ERROR',
      };
    }
  },

  async syncKea() {
    if (PAUSE_DATABASE_CONNECTION) {
      const list = getStoredMockPatients();
      return {
        success: true,
        message: 'Conexión a base de datos pausada temporalmente. Datos demostrativos activos.',
        data: {
          totalInKea: 0,
          added: 0,
          updated: 0,
          totalLocal: list.length,
          patients: [...list],
        },
      };
    }
    if (API_BASE_URL) {
      try {
        const res = await axios.post(`${API_BASE_URL}/kea/sync`, {}, { timeout: 10000 });
        return res.data;
      } catch (_) {}
    }
      // Fallback directo a Kea Tools API
      const [resp, ownersMap] = await Promise.all([
        fetch(`${KEA_API_URL}?limit=100`, {
          headers: {
            Authorization: `Bearer ${KEA_BEARER_TOKEN}`,
            Accept: 'application/json',
          },
        }),
        fetchOwnersMapFromKea(true),
      ]);
      const data = await resp.json();
      if ((resp.ok || data.status === 'success') && Array.isArray(data.data)) {
        let added = 0;
        let updated = 0;
        data.data.forEach((rec, idx) => {
          const mapped = mapRawKeaRecord(rec, idx, ownersMap);
          const existingIdx = localPatientsStore.findIndex(
            (p) =>
              p.id === mapped.id ||
              p.keaRecordId === mapped.keaRecordId ||
              (p.name && mapped.name && p.name.toLowerCase() === mapped.name.toLowerCase() &&
                p.lastName && mapped.lastName && p.lastName.toLowerCase() === mapped.lastName.toLowerCase())
          );
          if (existingIdx !== -1) {
            const current = localPatientsStore[existingIdx];
            const prevKeaStatus = current.lastKeaStatus;
            const keaStatusChanged = prevKeaStatus !== undefined
              ? mapped.status !== prevKeaStatus
              : (!current.status || ['activo', 'inactivo'].includes(String(current.status).toLowerCase()));
            const resolvedStatus = keaStatusChanged ? mapped.status : (current.status || mapped.status);
            localPatientsStore[existingIdx] = {
              ...current,
              ...mapped,
              status: resolvedStatus,
              lastKeaStatus: mapped.status,
              name: current.name || mapped.name,
              lastName: (current.lastName && !current.lastName.includes('PRUEBA')) ? current.lastName : (mapped.lastName || current.lastName),
              fullName: (current.fullName && !current.fullName.includes('(PRUEBA)')) ? current.fullName : (mapped.fullName || current.fullName),
              attendingVet: (current.attendingVet && current.attendingVet !== 'Dr. Asignado') ? current.attendingVet : (mapped.attendingVet || current.attendingVet),
              owner: {
                ...(current.owner || {}),
                ...mapped.owner,
                name: (mapped.owner?.name && !mapped.owner.name.startsWith('PROP-') && !/^\d+$/.test(mapped.owner.name))
                  ? mapped.owner.name
                  : (current.owner?.name || mapped.owner?.name),
              },
              riskFactors: {
                ...mapped.riskFactors,
                ...(current.riskFactors || {}),
              },
              medicalAdmission: {
                ...mapped.medicalAdmission,
                ...(current.medicalAdmission || {}),
                cuadroHematico: current.medicalAdmission?.cuadroHematico || current.cuadroHematico || null,
                historiaClinica: current.medicalAdmission?.historiaClinica || current.historiaClinica || null,
              },
              healthMetrics: {
                ...mapped.healthMetrics,
                ...(current.healthMetrics || {}),
                weightHistory: current.healthMetrics?.weightHistory || [{ date: mapped.lastVisit || 'Hoy', weight: mapped.weight || '5 kg' }],
                vitalSignsHistory: current.healthMetrics?.vitalSignsHistory || [],
                vitalSigns: current.healthMetrics?.vitalSigns || {
                  heartRate: 'No registrada',
                  temperature: 'No registrada',
                  respiratoryRate: 'No registrada',
                  mucosa: 'No registrada',
                },
              },
              activeExamOrder: current.activeExamOrder || mapped.activeExamOrder || null,
              consultations: (current.consultations && current.consultations.length > 0) ? current.consultations : (mapped.consultations || []),
              qpcrExams: current.qpcrExams || [],
              clinicalExams: current.clinicalExams || [],
              microbiotaExams: current.microbiotaExams || [],
              documents: current.documents || [],
              clinicalDocuments: current.clinicalDocuments || [],
              auditHistory: current.auditHistory || [],
            };
            updated++;
          } else {
            localPatientsStore.unshift({ ...mapped, lastKeaStatus: mapped.status });
            added++;
          }
        });
        await this.syncLocalSolicitudesStatuses(true);
        return {
          success: true,
          data: {
            totalInKea: data.data.length,
            added,
            updated,
            totalLocal: localPatientsStore.length,
            patients: [...localPatientsStore],
          },
        };
      }
      throw new Error(data.message || 'Error en respuesta de Kea Tools');
  },

  /**
   * Consulta las solicitudes registradas en Kea Tools (SOLICITUD_MUESTRA) paginadas
   */
  async getSolicitudesMuestra() {
    try {
      const all = [];
      let offset = 0;
      const limit = 100;
      for (let page = 0; page < 20; page++) {
        const resp = await fetch(`${KEA_SOLICITUDES_URL}?limit=${limit}&offset=${offset}`, {
          headers: {
            'Authorization': `Bearer ${KEA_SOLICITUDES_TOKEN}`,
            'Accept': 'application/json',
          },
        });
        if (!resp.ok) {
          if (resp.status === 429) {
            localSolRateLimitUntil = Date.now() + 60000;
          }
          break;
        }
        const data = await resp.json();
        if (data.status !== 'success' || !Array.isArray(data.data) || data.data.length === 0) break;
        all.push(...data.data);
        const total = data.meta?.total ?? data.data.length;
        offset += data.data.length;
        if (offset >= total || data.data.length < limit) break;
      }
      return all;
    } catch (err) {
      console.warn('[Kea DB SOLICITUD_MUESTRA] Error al consultar solicitudes:', err.message);
      return [];
    }
  },

  /**
   * Sincroniza los estados en localPatientsStore cuando el backend local no está disponible
   */
  async syncLocalSolicitudesStatuses(force = false) {
    if (PAUSE_DATABASE_CONNECTION || (!force && Date.now() < localSolRateLimitUntil)) return;
    if (inflightLocalSolSync) return inflightLocalSolSync;
    inflightLocalSolSync = (async () => {
    try {
      const [catalog, solicitudes] = await Promise.all([
        fetchEstadoMuestraFromKea(force),
        this.getSolicitudesMuestra(),
      ]);
      if (!Array.isArray(solicitudes) || solicitudes.length === 0) return;

      const byCode = new Map();
      const latestByPatient = new Map();
      const sorted = [...solicitudes].sort((a, b) => {
        const da = a.FECHA_CREACION ? new Date(a.FECHA_CREACION).getTime() : 0;
        const db = b.FECHA_CREACION ? new Date(b.FECHA_CREACION).getTime() : 0;
        return db !== da ? db - da : (Number(b.id) || 0) - (Number(a.id) || 0);
      });
      for (const s of sorted) {
        if (s.CODIGO) byCode.set(String(s.CODIGO).trim(), s);
        if (s.PACIENTE && !latestByPatient.has(String(s.PACIENTE).trim())) {
          latestByPatient.set(String(s.PACIENTE).trim(), s);
        }
      }

      for (const p of localPatientsStore) {
        const active = p.activeExamOrder;
        let matched = null;
        if (active) {
          const key = active.solicitudCodigo || active.id || active.examCode;
          if (key && byCode.has(String(key).trim())) matched = byCode.get(String(key).trim());
        } else if (p.id && latestByPatient.has(String(p.id).trim())) {
          matched = latestByPatient.get(String(p.id).trim());
        }
        if (!matched) continue;

        const info = resolveKeaSampleStatus(matched.ESTADO, catalog, active?.currentStep ?? 0, active?.keaVisibleStatus || p.sampleStatus || '');
        const buildSyncedFourSteps = (existingArr, curStep, isCanc, visLbl) => {
          const isPartial = String(visLbl || '').toLowerCase() === 'parcial';
          const createdDate = matched.FECHA_CREACION ? String(matched.FECHA_CREACION).split('T')[0] : (existingArr?.[0]?.date || 'Reciente');
          return [
            { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: createdDate, completed: !isCanc && curStep >= 0 },
            { label: isPartial ? 'Parcial' : 'Muestra recibida', desc: 'Recepción y código de barras en laboratorio', date: !isCanc && curStep >= 1 ? (existingArr?.[1]?.date && existingArr[1].date !== 'Pendiente' ? existingArr[1].date : 'Confirmado en Kea') : 'Pendiente', completed: !isCanc && curStep >= 1 },
            { label: 'En análisis qPCR', desc: 'Extracción y amplificación en termociclador', date: !isCanc && curStep >= 2 ? 'En progreso' : 'Pendiente', completed: !isCanc && curStep >= 2 },
            { label: 'Resultado enviado', desc: 'Informe emitido y disponible para descarga', date: !isCanc && curStep >= 3 ? 'Completado' : 'Pendiente', completed: !isCanc && curStep >= 3 },
          ];
        };
        if (active) {
          active.currentStep = info.currentStep;
          active.keaEstado = info.keaEstado;
          active.keaVisibleStatus = info.visibleLabel;
          active.isCancelled = info.isCancelled;
          if (matched.CODIGO_MUESTRA) active.keaCodigoMuestra = matched.CODIGO_MUESTRA;
          active.steps = buildSyncedFourSteps(active.steps, info.currentStep, info.isCancelled, info.visibleLabel);
          p.sampleStatus = info.visibleLabel;
        } else {
          p.activeExamOrder = {
            id: matched.CODIGO,
            examCode: matched.CODIGO,
            solicitudCodigo: matched.CODIGO,
            keaRecordId: matched.id || null,
            keaEstado: info.keaEstado,
            keaVisibleStatus: info.visibleLabel,
            keaCodigoMuestra: matched.CODIGO_MUESTRA || null,
            isCancelled: info.isCancelled,
            testName: matched.PERFIL ? `qPCR · ${matched.PERFIL}` : 'Panel Diagnóstico Molecular qPCR',
            category: 'Biología Molecular Cuantitativa (qPCR)',
            requestCategory: 'qpcr',
            sampleType: matched.MUESTRAS_CONFIRMADAS || 'Muestra biológica',
            priority: String(matched.TIPO_SOLICITUD || '').toLowerCase().includes('urgente') ? 'Urgente' : 'Normal (24-48h)',
            requestedBy: matched.VETERINARIO || p.attendingVet || 'Dr. Asignado',
            targets: matched.AGENTES_FINALES || 'Patógenos moleculares específicos del panel',
            requestedAt: matched.FECHA_CREACION ? String(matched.FECHA_CREACION).split('T')[0] : 'Reciente',
            currentStep: info.currentStep,
            steps: buildSyncedFourSteps(null, info.currentStep, info.isCancelled, info.visibleLabel),
          };
          p.sampleStatus = info.visibleLabel;
        }
      }
    } catch (err) {
      console.warn('[Kea Status Sync] Error en sync fallback:', err.message);
    } finally {
      inflightLocalSolSync = null;
    }
    })();
    return inflightLocalSolSync;
  },
};

export default patientApi;

