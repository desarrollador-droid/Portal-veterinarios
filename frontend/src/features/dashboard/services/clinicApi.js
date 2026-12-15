import axios from 'axios';
import { INITIAL_CLINICS, AVAILABLE_PERMISSIONS, ROLE_PRESETS } from '../data/clinicModelData.js';
import { colombiaGeoApi } from './colombiaGeoApi.js';

export { AVAILABLE_PERMISSIONS, ROLE_PRESETS };

const isLocalhost = typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/clinics`
  : (isLocalhost ? 'http://localhost:5000/api/clinics' : null);

// Almacén en memoria en el cliente sincronizado con localStorage para persistencia offline / Vercel
const STORAGE_KEY = 'vetlab_clinics_data_v6';
const ACTIVE_STORAGE_KEY = 'vetlab_active_clinic_id';

const BACKEND_UNAVAILABLE_MSG = 'No hay conexión con el servidor. Los cambios no se guardaron; intenta de nuevo en unos minutos.';

/** Error legible a partir de una respuesta fallida del backend (o de su ausencia). */
function backendError(err) {
  return new Error(err?.response?.data?.message || BACKEND_UNAVAILABLE_MSG);
}

/** Exige que el backend esté configurado: toda escritura hacia la base de datos pasa por él. */
function requireBackend() {
  if (!API_BASE_URL) throw new Error(BACKEND_UNAVAILABLE_MSG);
}

const onlyDigits = (v) => (v ? String(v).replace(/[^0-9]/g, '').trim() : '');

/** Compara NIT ignorando puntos, guiones y el dígito de verificación opcional. */
function nitMatches(a, b) {
  const x = onlyDigits(a);
  const y = onlyDigits(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length === y.length + 1 && x.startsWith(y)) return true;
  if (y.length === x.length + 1 && y.startsWith(x)) return true;
  return false;
}

/**
 * Un médico pertenece a la veterinaria solo si su NIT coincide con el de la clínica.
 * Los médicos de Kea sin NIT no se asocian; los registros locales sin NIT se conservan.
 */
export function vetBelongsToClinic(vet, clinic) {
  const vetNit = onlyDigits(vet?.veterinariaNit || vet?.clinicNit);
  if (vetNit) return nitMatches(vetNit, clinic?.nit || clinic?.cedula);
  return !vet?.keaId;
}

function withOwnVetsOnly(clinic) {
  if (!clinic || !Array.isArray(clinic.veterinariosAsociados)) return clinic;
  return { ...clinic, veterinariosAsociados: clinic.veterinariosAsociados.filter((v) => vetBelongsToClinic(v, clinic)) };
}

function getStoredClinics() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Migración de datos: asegurar consecutivoNit en sedes, departamento, permisos y sedes rotativas
        return parsed.map((c) => {
          if (c.recoleccion && !c.recoleccion.departamento) {
            const foundDept = colombiaGeoApi.findDepartmentByCity(c.recoleccion.ciudad);
            c.recoleccion.departamento = foundDept?.name || 'Bogotá';
          }
          if (c.type === 'veterinaria' && Array.isArray(c.sedes)) {
            c.sedes = c.sedes.map((s, idx) => ({
              ...s,
              departamento: s.departamento || colombiaGeoApi.findDepartmentByCity(s.ciudad)?.name || c.recoleccion?.departamento || 'Bogotá',
              consecutivoNit: s.consecutivoNit || (idx + 1),
              codigoSedeNit: s.codigoSedeNit || `#nit-${s.consecutivoNit || (idx + 1)}`,
            }));
          } else if (c.type === 'independiente') {
            c.asociadoVeterinaria = null;
            c.asociacionClinica = 'Sin asociación a clínica (Profesional Autónomo)';
            c.esIndependiente = true;
            if (!Array.isArray(c.veterinariosAsociados)) c.veterinariosAsociados = [];
            if (Array.isArray(c.sedes)) {
              c.sedes = c.sedes.map((s, idx) => ({
                ...s,
                departamento: s.departamento || colombiaGeoApi.findDepartmentByCity(s.ciudad)?.name || c.recoleccion?.departamento || 'Bogotá',
              }));
            }
          }

          // Migración de veterinarios asociados: permisos, sedes rotativas y bloqueo
          if (Array.isArray(c.veterinariosAsociados)) {
            // Incorporar nuevos veterinarios de demostración de INITIAL_CLINICS si no existen aún
            const initClinic = INITIAL_CLINICS.find((ic) => ic.id === c.id);
            if (initClinic && Array.isArray(initClinic.veterinariosAsociados)) {
              initClinic.veterinariosAsociados.forEach((iv) => {
                if (!c.veterinariosAsociados.some((existing) => existing.id === iv.id)) {
                  c.veterinariosAsociados.push(iv);
                }
              });
            }

            c.veterinariosAsociados = c.veterinariosAsociados.map((v) => {
              const roleKey = v.rol || (v.esDirector ? 'director_medico' : 'veterinario_planta');
              const preset = ROLE_PRESETS[roleKey] || ROLE_PRESETS.veterinario_planta;
              return {
                ...v,
                rol: roleKey,
                rolNombre: v.rolNombre || preset.nombre,
                tipoAsignacion: v.tipoAsignacion || (v.esDirector ? 'todas_las_sedes' : 'fija'),
                sedesRotativas: Array.isArray(v.sedesRotativas) ? v.sedesRotativas : [],
                sedesRotativasNombres: Array.isArray(v.sedesRotativasNombres) ? v.sedesRotativasNombres : [],
                diasRotacion: v.diasRotacion || '',
                bloqueadoPorAdmin: Boolean(v.bloqueadoPorAdmin),
                motivoBloqueo: v.motivoBloqueo || null,
                permisos: v.permisos || preset.permisos,
              };
            });
          }

          return withOwnVetsOnly(c);
        });
      }
    }
  } catch (_) {}
  return [...INITIAL_CLINICS];
}

function saveStoredClinics(list) {
  try {
    const clean = Array.isArray(list) ? list.map(withOwnVetsOnly) : list;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch (_) {}
}

/**
 * Borra la copia local de veterinarias. Versiones anteriores guardaban aquí el listado completo
 * (con datos de otras clínicas); ahora solo se guarda la veterinaria de la sesión.
 */
export function clearClinicCache() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    ['vetlab_clinics_data', 'vetlab_clinics_data_v2', 'vetlab_clinics_data_v3', 'vetlab_clinics_data_v4', 'vetlab_clinics_data_v5']
      .forEach((k) => localStorage.removeItem(k));
  } catch (_) {}
}

export function formatSedeNitLabel(clinicNit, sede) {
  if (!sede) return '';
  const consecutivo = sede.consecutivoNit || 1;
  const codigo = sede.codigoSedeNit || `#nit-${consecutivo}`;
  if (!clinicNit) return codigo;
  return `NIT ${clinicNit} ${codigo}`;
}

export const COLOMBIAN_CITIES = [
  'Bogotá D.C.',
  'Medellín',
  'Cali',
  'Barranquilla',
  'Bucaramanga',
  'Cartagena',
  'Pereira',
  'Manizales',
  'Santa Marta',
  'Cúcuta',
  'Ibagué',
  'Pasto',
  'Villavicencio',
  'Armenia',
  'Neiva',
  'Montería',
  'Valledupar',
  'Popayán',
  'Tunja',
  'Sincelejo',
  'Riohacha',
  'Rionegro / Oriente Antioqueño',
  'Chía / Cajicá / Cota',
  'Floridablanca / Girón / Piedecuesta',
  'Soledad / Atlántico',
  'Otra ciudad / Municipio',
];

export const VETERINARY_SPECIALTIES = [
  'Medicina General',
  'Medicina Interna',
  'Infectología & Diagnóstico Molecular',
  'Oncología Veterinaria',
  'Patología Clínica & Laboratorio',
  'Cardiología Veterinaria',
  'Dermatología Veterinaria',
  'Cirugía de Tejidos Blandos & Ortopedia',
  'Neurología & Neurocirugía',
  'Gastroenterología & Endoscopia',
  'Nefrología & Urología',
  'Oftalmología Veterinaria',
  'Urgencias & Cuidados Críticos (UCI)',
  'Anestesiología & Manejo del Dolor',
  'Medicina Felina',
  'Fauna Silvestre & No Convencionales',
];

export const clinicApi = {
  /**
   * Obtiene todas las veterinarias y médicos registrados
   */
  async getAll(params = {}) {
    return this.getClinics(params);
  },

  async getClinics(params = {}) {
    if (API_BASE_URL) {
      try {
        const res = await axios.get(API_BASE_URL, { params, timeout: 3000 });
        if (res.data?.success && Array.isArray(res.data?.data)) {
          saveStoredClinics(res.data.data);
          return res.data.data;
        }
      } catch (_) {}
    }

    let list = getStoredClinics();
    if (params.type && params.type !== 'all') {
      list = list.filter((c) => c.type === params.type);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter((c) => {
        return (
          (c.nombreVeterinaria && c.nombreVeterinaria.toLowerCase().includes(q)) ||
          (c.nombreMedico && c.nombreMedico.toLowerCase().includes(q)) ||
          (c.nit && c.nit.includes(q)) ||
          (c.cedula && c.cedula.includes(q)) ||
          (c.recoleccion?.ciudad && c.recoleccion.ciudad.toLowerCase().includes(q)) ||
          (c.recoleccion?.direccionFisica && c.recoleccion.direccionFisica.toLowerCase().includes(q))
        );
      });
    }
    return list;
  },

  /**
   * Obtiene la clínica actualmente activa para la sesión
   */
  async getActiveClinic(preferredClinicId = null, preferredNit = null) {
    let targetId = preferredClinicId;
    let targetNit = preferredNit;

    // Si no se pasaron explícitamente, recuperar de la sesión autenticada
    if (!targetId && !targetNit) {
      try {
        const rawSession = localStorage.getItem('osd_auth_session') || sessionStorage.getItem('osd_auth_session');
        if (rawSession) {
          const session = JSON.parse(rawSession);
          targetId = session.clinicId || null;
          targetNit = session.nit || null;
        }
      } catch (_) {}
    }

    if (!targetId) {
      try {
        targetId = localStorage.getItem(ACTIVE_STORAGE_KEY) || sessionStorage.getItem(ACTIVE_STORAGE_KEY);
      } catch (_) {}
    }

    const cleanTargetNit = targetNit ? String(targetNit).replace(/[^0-9]/g, '').trim() : '';

    // Consultar al backend pasando los identificadores
    if (API_BASE_URL) {
      try {
        const res = await axios.get(`${API_BASE_URL}/active`, {
          params: { clinicId: targetId, nit: cleanTargetNit },
          timeout: 3000,
        });
        if (res.data?.success && res.data?.data) {
          // Verificar que coincida si teníamos sesión activa
          if (!cleanTargetNit && !targetId) {
            return res.data.data;
          }
          const resNit = String(res.data.data.nit || res.data.data.cedula || '').replace(/[^0-9]/g, '').trim();
          if ((cleanTargetNit && resNit === cleanTargetNit) || (targetId && res.data.data.id === targetId)) {
            return res.data.data;
          }
        }
      } catch (_) {}
    }

    // Buscar en el almacén local
    const list = getStoredClinics();
    if (targetId) {
      const found = list.find((c) => c.id === targetId);
      if (found) return found;
    }

    if (cleanTargetNit) {
      const found = list.find((c) => {
        const cNit = String(c.nit || c.cedula || '').replace(/[^0-9]/g, '').trim();
        return cNit && cNit === cleanTargetNit;
      });
      if (found) return found;

      // Intentar sincronizar con Kea Tools DB para traerla en caliente
      try {
        const syncRes = await this.syncKea();
        if (syncRes?.clinics && Array.isArray(syncRes.clinics)) {
          const syncedFound = syncRes.clinics.find((c) => {
            const cNit = String(c.nit || c.cedula || '').replace(/[^0-9]/g, '').trim();
            return cNit && cNit === cleanTargetNit;
          });
          if (syncedFound) return syncedFound;
        }
      } catch (_) {}
    }

    // Solo si NO hay ningún usuario autenticado en sesión, se usa fallback
    if (!targetId && !cleanTargetNit) {
      const foundActive = list.find((c) => c.esClinicaActiva);
      return foundActive || list[0] || INITIAL_CLINICS[0];
    }

    // Si había sesión pero no está en backend/local, sintetizar estructura segura sin filtrar datos ajenos
    try {
      const rawSession = localStorage.getItem('osd_auth_session') || sessionStorage.getItem('osd_auth_session');
      if (rawSession) {
        const session = JSON.parse(rawSession);
        return {
          id: session.clinicId || `clinic-${Date.now()}`,
          nit: session.nit || cleanTargetNit,
          cedula: session.nit || cleanTargetNit,
          nombreVeterinaria: session.nombre || 'Mi Clínica',
          nombreMedico: session.nombre || 'Mi Clínica',
          type: session.type || 'veterinaria',
          directorMedico: { nombre: session.director || 'Director Médico', telefono: session.telefono || '' },
          recoleccion: { ciudad: session.ciudad || 'Bogotá D.C.', direccionFisica: '' },
          correos: { facturacion: session.email || '', resultados: session.email || '' },
          sedes: [
            {
              id: 'sede-principal-1',
              nombreSede: `${session.nombre || 'Sede Principal'} - Sede Principal`,
              esPrincipal: true,
              consecutivoNit: 1,
              codigoSedeNit: '#nit-1',
              ciudad: session.ciudad || 'Bogotá D.C.',
              direccionFisica: '',
            },
          ],
          veterinariosAsociados: [],
          esClinicaActiva: true,
        };
      }
    } catch (_) {}

    return list[0] || INITIAL_CLINICS[0];
  },

  /**
   * Cambia la clínica activa para la sesión
   */
  async setActiveClinic(id) {
    if (API_BASE_URL) {
      try {
        const res = await axios.post(`${API_BASE_URL}/active/${id}`, {}, { timeout: 3000 });
        if (res.data?.success && res.data?.data) {
          try {
            localStorage.setItem(ACTIVE_STORAGE_KEY, id);
          } catch (_) {}
          return res.data.data;
        }
      } catch (_) {}
    }

    const list = getStoredClinics().map((c) => ({
      ...c,
      esClinicaActiva: c.id === id,
    }));
    saveStoredClinics(list);
    try {
      localStorage.setItem(ACTIVE_STORAGE_KEY, id);
    } catch (_) {}
    return list.find((c) => c.id === id);
  },

  /**
   * Sincroniza la lista de veterinarias desde la base de datos (a través del backend)
   */
  async syncKea() {
    if (API_BASE_URL) {
      try {
        const res = await axios.get(`${API_BASE_URL}/sync-kea`, { timeout: 15000 });
        if (res.data?.success && res.data?.data?.clinics) {
          saveStoredClinics(res.data.data.clinics);
          return res.data.data;
        }
      } catch (err) {
        console.warn('[clinicApi] No se pudo sincronizar las veterinarias con el servidor:', err.message);
      }
    }

    return { success: false, clinics: getStoredClinics() };
  },

  /** Deja en el almacén local únicamente la veterinaria de la sesión */
  cacheOwnClinic(clinic) {
    if (clinic?.id) saveStoredClinics([clinic]);
  },

  /**
   * Registro público de un cliente nuevo. El servidor crea la cuenta y devuelve la sesión iniciada.
   * @returns {Promise<{ clinic: object, session: object }>}
   */
  async registerClinic(clinicData) {
    requireBackend();
    let res;
    try {
      res = await axios.post(API_BASE_URL, clinicData, { timeout: 30000 });
    } catch (err) {
      throw backendError(err);
    }
    if (!res.data?.success || !res.data?.data || !res.data?.session?.token) {
      throw new Error(res.data?.message || 'No se pudo completar el registro. Intenta de nuevo.');
    }
    return { clinic: res.data.data, session: res.data.session };
  },

  /**
   * Busca una veterinaria por NIT exacto (sin sesión) para el autorregistro del médico asociado.
   * Devuelve solo nombre, ciudad y sedes, o null si no existe.
   */
  async lookupByNit(nit) {
    requireBackend();
    try {
      const res = await axios.get(`${API_BASE_URL}/public/lookup`, { params: { nit: onlyDigits(nit) }, timeout: 10000 });
      return res.data?.data || null;
    } catch (err) {
      if (err.response?.status === 404) return null;
      throw backendError(err);
    }
  },

  /** Autorregistro del médico asociado (sin sesión): queda pendiente de que la veterinaria le dé permisos */
  async selfRegisterVeterinarian(clinicId, vetData) {
    requireBackend();
    try {
      const res = await axios.post(`${API_BASE_URL}/${encodeURIComponent(clinicId)}/veterinarians/registro`, vetData, { timeout: 30000 });
      return res.data;
    } catch (err) {
      throw backendError(err);
    }
  },

  /**
   * Registra una nueva veterinaria o médico independiente (en Kea Tools DB y local)
   */
  async createClinic(clinicData) {
    try {
      const res = await axios.post(API_BASE_URL, clinicData, { timeout: 4000 });
      if (res.data?.success && res.data?.data) {
        const list = getStoredClinics();
        list.unshift(res.data.data);
        saveStoredClinics(list);
        return res.data.data;
      }
    } catch (err) {
      if (err.response?.data?.message) {
        throw new Error(err.response.data.message);
      }
    }

    // Fallback local
    const type = clinicData.type === 'independiente' ? 'independiente' : 'veterinaria';
    const cleanNumber = (v) => (v ? String(v).replace(/[^0-9]/g, '').trim() : '');

    const recoleccionDept = (clinicData.recoleccion?.departamento || '').trim() ||
      colombiaGeoApi.findDepartmentByCity(clinicData.recoleccion?.ciudad)?.name || 'Bogotá';

    const initialSedes = Array.isArray(clinicData.sedes) && clinicData.sedes.length > 0 ? clinicData.sedes : [
      {
        id: `sede-${Date.now().toString().slice(-4)}`,
        nombreSede: type === 'veterinaria'
          ? (clinicData.nombreVeterinaria ? `${clinicData.nombreVeterinaria} - Sede Principal` : 'Sede Principal')
          : 'Consultorio Particular',
        esPrincipal: true,
        consecutivoNit: type === 'veterinaria' ? 1 : null,
        codigoSedeNit: type === 'veterinaria' ? '#nit-1' : '',
        tipoPunto: type === 'veterinaria' ? 'sede_principal' : 'consultorio_independiente',
        departamento: recoleccionDept,
        ciudad: clinicData.recoleccion?.ciudad || 'Bogotá D.C.',
        direccionFisica: clinicData.recoleccion?.direccionFisica || '',
        detallesAdicionales: clinicData.recoleccion?.detallesAdicionales || '',
        telefonoContacto: type === 'veterinaria' ? clinicData.directorMedico?.telefono || '' : clinicData.administrativa?.telefonoPagos || '',
        responsableSede: type === 'veterinaria' ? clinicData.directorMedico?.nombre || '' : clinicData.nombreMedico || '',
        indicacionesRuta: clinicData.recoleccion?.indicacionesRuta || 'Donde el repartidor recogerá las muestras',
        correoResultadosSede: clinicData.correos?.resultados || '',
      },
    ];

    const initialVets = Array.isArray(clinicData.veterinariosAsociados) && clinicData.veterinariosAsociados.length > 0
      ? clinicData.veterinariosAsociados
      : [];

    const newClinic = {
      id: `${type}-${Date.now().toString().slice(-6)}`,
      type,
      esIndependiente: type === 'independiente',
      asociadoVeterinaria: null, // Profesional independiente: no se encuentra asociado a ninguna veterinaria
      asociacionClinica: type === 'independiente' ? 'Sin asociación a clínica (Profesional Autónomo)' : null,
      especialidad: type === 'independiente' ? (clinicData.especialidad || 'Medicina General') : '',
      nit: type === 'veterinaria' ? cleanNumber(clinicData.nit) : '',
      contrasena: clinicData.contrasena || clinicData.password || '',
      password: clinicData.contrasena || clinicData.password || '',
      nombreVeterinaria: type === 'veterinaria' ? clinicData.nombreVeterinaria?.trim() : '',
      tieneMultiplesSedes: Boolean(clinicData.tieneMultiplesSedes ?? (initialSedes.length > 1)),
      directorMedico: {
        nombre: type === 'veterinaria' ? (clinicData.directorMedico?.nombre || '').trim() : '',
        telefono: type === 'veterinaria' ? (clinicData.directorMedico?.telefono || '').trim() : '',
      },
      cedula: type === 'independiente' ? cleanNumber(clinicData.cedula) : '',
      nombreMedico: type === 'independiente' ? clinicData.nombreMedico?.trim() : '',
      tarjetaProfesional: type === 'independiente' ? (clinicData.tarjetaProfesional || '').trim() : '',
      administrativa: {
        nombreResponsable: (clinicData.administrativa?.nombreResponsable || '').trim(),
        telefonoPagos: (clinicData.administrativa?.telefonoPagos || '').trim(),
      },
      recoleccion: {
        departamento: recoleccionDept,
        ciudad: (clinicData.recoleccion?.ciudad || '').trim() || 'Bogotá D.C.',
        direccionFisica: (clinicData.recoleccion?.direccionFisica || '').trim(),
        detallesAdicionales: (clinicData.recoleccion?.detallesAdicionales || '').trim(),
        indicacionesRuta: (clinicData.recoleccion?.indicacionesRuta || 'Donde el repartidor recogerá las muestras').trim(),
      },
      sedes: initialSedes,
      veterinariosAsociados: initialVets,
      correos: {
        facturacion: (clinicData.correos?.facturacion || '').trim().toLowerCase(),
        resultados: (clinicData.correos?.resultados || clinicData.correos?.facturacion || '').trim().toLowerCase(),
      },
      documentos: {
        rutNumero: cleanNumber(clinicData.documentos?.rutNumero || clinicData.nit || clinicData.cedula),
        rutArchivo: clinicData.documentos?.rutArchivo || 'RUT_Cargado.pdf',
        tarjetaProfesionalArchivo: type === 'independiente' ? clinicData.documentos?.tarjetaProfesionalArchivo || 'TP_Documento.pdf' : null,
      },
      // Campos de caracterización y bienvenida OSD
      capacitacionOSD: clinicData.capacitacionOSD || '',
      capacitacionQpcr: clinicData.capacitacionQpcr || '',
      capacitacionQpcrOtro: clinicData.capacitacionQpcrOtro || '',
      cantidadVeterinarios: clinicData.cantidadVeterinarios || '',
      cuentaConEspecialistas: clinicData.cuentaConEspecialistas || '',
      especialistas: Array.isArray(clinicData.especialistas) ? clinicData.especialistas : [],
      frecuenciaPcrMensual: clinicData.frecuenciaPcrMensual || '',
      medioConocisteOSD: clinicData.medioConocisteOSD || '',
      observaciones: clinicData.observaciones || '',
      terminosAceptados: clinicData.terminosAceptados ?? true,
      fechaAceptacionTerminos: new Date().toISOString(),
      estado: clinicData.estado || 'activo',
      esClinicaActiva: Boolean(clinicData.esClinicaActiva),
      totalMuestrasHistoricas: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    let list = getStoredClinics();
    if (newClinic.esClinicaActiva) {
      list = list.map((c) => ({ ...c, esClinicaActiva: false }));
      try {
        localStorage.setItem(ACTIVE_STORAGE_KEY, newClinic.id);
      } catch (_) {}
    }
    list.unshift(newClinic);
    saveStoredClinics(list);
    return newClinic;
  },

  /**
   * Actualiza el perfil de una veterinaria o médico existente
   */
  async updateClinic(id, updates) {
    requireBackend();
    let res;
    try {
      res = await axios.put(`${API_BASE_URL}/${id}`, updates, { timeout: 20000 });
    } catch (err) {
      // Error del backend (p. ej. la base de datos rechazó el cambio) o sin conexión: no se reporta como guardado
      throw backendError(err);
    }
    if (!res.data?.success || !res.data?.data) {
      throw new Error(res.data?.message || 'No se pudieron guardar los cambios. Intenta de nuevo.');
    }
    const list = getStoredClinics().map((c) => (c.id === id ? res.data.data : c));
    saveStoredClinics(list);
    return res.data.data;
  },

  // ==========================================
  // GESTIÓN DE SEDES
  // ==========================================
  async addSede(clinicId, sedeData) {
    try {
      const res = await axios.post(`${API_BASE_URL}/${clinicId}/sedes`, sedeData, { timeout: 3500 });
      if (res.data?.success && res.data?.data) {
        this._updateLocalClinic(clinicId, res.data.data);
        return res.data.data;
      }
    } catch (_) {}

    // Fallback local
    const list = getStoredClinics();
    const clinic = list.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    // Consecutivo de NIT: si la clínica es veterinaria, las sedes comparten el mismo NIT con consecutivo #nit-1, #nit-2, #nit-3...
    let consecutivo = null;
    let codigoSedeNit = '';
    if (clinic.type === 'veterinaria') {
      const maxConsecutivo = (clinic.sedes || []).reduce((max, s) => {
        const n = Number(s.consecutivoNit) || 0;
        return n > max ? n : max;
      }, 0);
      consecutivo = Number(sedeData.consecutivoNit) || (maxConsecutivo + 1);
      codigoSedeNit = `#nit-${consecutivo}`;
    }

    const sedeDept = (sedeData.departamento || '').trim() ||
      colombiaGeoApi.findDepartmentByCity(sedeData.ciudad)?.name ||
      clinic.recoleccion?.departamento || 'Bogotá';

    const newSede = {
      id: `sede-${Date.now().toString().slice(-6)}`,
      nombreSede: sedeData.nombreSede.trim(),
      esPrincipal: Boolean(sedeData.esPrincipal),
      consecutivoNit: consecutivo,
      codigoSedeNit: codigoSedeNit,
      tipoPunto: clinic.type === 'independiente' ? 'consultorio_independiente' : 'sede_sucursal',
      departamento: sedeDept,
      ciudad: sedeData.ciudad.trim(),
      direccionFisica: sedeData.direccionFisica.trim(),
      detallesAdicionales: sedeData.detallesAdicionales?.trim() || '',
      telefonoContacto: sedeData.telefonoContacto?.trim() || '',
      responsableSede: sedeData.responsableSede?.trim() || '',
      indicacionesRuta: sedeData.indicacionesRuta?.trim() || 'Donde el repartidor recogerá las muestras',
      correoResultadosSede: sedeData.correoResultadosSede?.trim() || clinic.correos?.resultados || '',
    };

    if (!clinic.sedes) clinic.sedes = [];
    if (newSede.esPrincipal) {
      clinic.sedes.forEach((s) => (s.esPrincipal = false));
      clinic.recoleccion.departamento = newSede.departamento;
      clinic.recoleccion.ciudad = newSede.ciudad;
      clinic.recoleccion.direccionFisica = newSede.direccionFisica;
    }
    clinic.sedes.push(newSede);
    clinic.tieneMultiplesSedes = clinic.sedes.length > 1;
    clinic.updatedAt = new Date().toISOString();

    saveStoredClinics(list);
    return clinic;
  },

  async updateSede(clinicId, sedeId, sedeData) {
    try {
      const res = await axios.put(`${API_BASE_URL}/${clinicId}/sedes/${sedeId}`, sedeData, { timeout: 3500 });
      if (res.data?.success && res.data?.data) {
        this._updateLocalClinic(clinicId, res.data.data);
        return res.data.data;
      }
    } catch (_) {}

    const list = getStoredClinics();
    const clinic = list.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const sIdx = (clinic.sedes || []).findIndex((s) => s.id === sedeId);
    if (sIdx !== -1) {
      const prevSede = clinic.sedes[sIdx];
      let consecutivo = prevSede.consecutivoNit;
      let codigoSedeNit = prevSede.codigoSedeNit;

      if (clinic.type === 'veterinaria') {
        if (sedeData.consecutivoNit !== undefined && sedeData.consecutivoNit !== null && sedeData.consecutivoNit !== '') {
          consecutivo = Number(sedeData.consecutivoNit);
          codigoSedeNit = `#nit-${consecutivo}`;
        } else if (!consecutivo) {
          consecutivo = sIdx + 1;
          codigoSedeNit = `#nit-${consecutivo}`;
        }
      }

      const updatedSede = {
        ...prevSede,
        ...sedeData,
        consecutivoNit: consecutivo,
        codigoSedeNit: codigoSedeNit,
      };

      if (updatedSede.esPrincipal) {
        clinic.sedes.forEach((s) => (s.esPrincipal = false));
        if (updatedSede.departamento) clinic.recoleccion.departamento = updatedSede.departamento;
        clinic.recoleccion.ciudad = updatedSede.ciudad;
        clinic.recoleccion.direccionFisica = updatedSede.direccionFisica;
      }
      clinic.sedes[sIdx] = updatedSede;
      clinic.updatedAt = new Date().toISOString();
      saveStoredClinics(list);
    }
    return clinic;
  },

  async deleteSede(clinicId, sedeId) {
    try {
      const res = await axios.delete(`${API_BASE_URL}/${clinicId}/sedes/${sedeId}`, { timeout: 3500 });
      if (res.data?.success && res.data?.data) {
        this._updateLocalClinic(clinicId, res.data.data);
        return res.data.data;
      }
    } catch (_) {}

    const list = getStoredClinics();
    const clinic = list.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    clinic.sedes = (clinic.sedes || []).filter((s) => s.id !== sedeId);
    if (clinic.sedes.length > 0 && !clinic.sedes.some((s) => s.esPrincipal)) {
      clinic.sedes[0].esPrincipal = true;
    }
    clinic.tieneMultiplesSedes = clinic.sedes.length > 1;
    clinic.updatedAt = new Date().toISOString();

    saveStoredClinics(list);
    return clinic;
  },

  // ==========================================
  // GESTIÓN DE VETERINARIOS ASOCIADOS
  // ==========================================
  /**
   * Ejecuta una operación sobre un veterinario asociado en el backend (que la registra en la base de datos)
   * y actualiza la copia local con la clínica devuelta. Sin backend no se guarda nada.
   */
  async _vetRequest(clinicId, method, path, body) {
    requireBackend();
    let res;
    try {
      res = await axios({ method, url: `${API_BASE_URL}/${clinicId}/veterinarians${path}`, data: body, timeout: 15000 });
    } catch (err) {
      throw backendError(err);
    }
    if (!res.data?.success || !res.data?.data) {
      throw new Error(res.data?.message || 'No se pudo completar la operación. Intenta de nuevo.');
    }
    this._updateLocalClinic(clinicId, res.data.data);
    return res.data;
  },

  async addVeterinarian(clinicId, vetData) {
    const data = await this._vetRequest(clinicId, 'post', '', vetData);
    return data.data;
  },

  async updateVeterinarian(clinicId, vetId, updates) {
    const data = await this._vetRequest(clinicId, 'put', `/${vetId}`, updates);
    return data.data;
  },

  async toggleVeterinarianStatus(clinicId, vetId) {
    const data = await this._vetRequest(clinicId, 'patch', `/${vetId}/toggle-status`, {});
    return { clinic: data.data, vet: data.vet };
  },

  async deleteVeterinarian(clinicId, vetId) {
    const data = await this._vetRequest(clinicId, 'delete', `/${vetId}`);
    return data.data;
  },

  async blockVeterinarian(clinicId, vetId, { motivoBloqueo, bloqueadoPor } = {}) {
    const data = await this._vetRequest(clinicId, 'patch', `/${vetId}/block`, { motivoBloqueo, bloqueadoPor });
    return { clinic: data.data, vet: data.vet };
  },

  async unblockVeterinarian(clinicId, vetId) {
    const data = await this._vetRequest(clinicId, 'patch', `/${vetId}/unblock`, {});
    return { clinic: data.data, vet: data.vet };
  },

  async updateVeterinarianPermissions(clinicId, vetId, { permisos, rol, aprobar = false } = {}) {
    // Dar acceso a un asociado pendiente debe quedar en el servidor (y en Kea): sin backend no se permite
    if (aprobar) {
      const data = await this._vetRequest(clinicId, 'put', `/${vetId}/permissions`, { permisos, rol, aprobar: true });
      return { clinic: data.data, vet: data.vet, keaSync: data.keaSync };
    }

    let backendResult = null;
    if (API_BASE_URL) {
      try {
        const res = await axios.put(
          `${API_BASE_URL}/${clinicId}/veterinarians/${vetId}/permissions`,
          { permisos, rol },
          { timeout: 3500 }
        );
        if (res.data?.success && res.data?.data) {
          backendResult = { clinic: res.data.data, vet: res.data.vet };
          this._updateLocalClinic(clinicId, res.data.data);
        }
      } catch (_) {}
    }

    const list = getStoredClinics();
    const clinic = list.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    if (rol) {
      vet.rol = rol;
      if (ROLE_PRESETS[rol]?.nombre) {
        vet.rolNombre = ROLE_PRESETS[rol].nombre;
      }
    }

    if (permisos && typeof permisos === 'object') {
      vet.permisos = {
        ...(vet.permisos || {}),
        ...permisos,
      };
    }

    clinic.updatedAt = new Date().toISOString();
    saveStoredClinics(list);
    return backendResult || { clinic, vet };
  },

  async assignVeterinarianSedes(clinicId, vetId, { tipoAsignacion, sedeId, sedeNombre, sedesRotativas, sedesRotativasNombres, diasRotacion } = {}) {
    let backendResult = null;
    if (API_BASE_URL) {
      try {
        const res = await axios.put(
          `${API_BASE_URL}/${clinicId}/veterinarians/${vetId}/sedes`,
          { tipoAsignacion, sedeId, sedeNombre, sedesRotativas, sedesRotativasNombres, diasRotacion },
          { timeout: 3500 }
        );
        if (res.data?.success && res.data?.data) {
          backendResult = { clinic: res.data.data, vet: res.data.vet };
          this._updateLocalClinic(clinicId, res.data.data);
        }
      } catch (_) {}
    }

    const list = getStoredClinics();
    const clinic = list.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    if (tipoAsignacion) vet.tipoAsignacion = tipoAsignacion;
    if (sedeId) vet.sedeId = sedeId;
    if (sedeNombre) vet.sedeNombre = sedeNombre;
    if (Array.isArray(sedesRotativas)) vet.sedesRotativas = sedesRotativas;
    if (Array.isArray(sedesRotativasNombres)) vet.sedesRotativasNombres = sedesRotativasNombres;
    if (diasRotacion !== undefined) vet.diasRotacion = diasRotacion;

    if (tipoAsignacion === 'todas_las_sedes') {
      if (!vet.permisos) vet.permisos = {};
      vet.permisos.accesoTodasLasSedes = true;
    }

    clinic.updatedAt = new Date().toISOString();
    saveStoredClinics(list);
    return backendResult || { clinic, vet };
  },

  /**
   * Sincroniza en vivo los veterinarios asociados a una clínica desde la base de datos (a través del backend)
   */
  async syncVeterinarians(clinicId) {
    if (API_BASE_URL) {
      try {
        const res = await axios.get(`${API_BASE_URL}/${clinicId}/veterinarians/sync-kea`, { timeout: 10000 });
        if (res.data?.success && res.data?.data?.clinic) {
          this._updateLocalClinic(clinicId, res.data.data.clinic);
          return res.data.data;
        }
      } catch (err) {
        console.warn('[clinicApi] No se pudo sincronizar el equipo médico con el servidor:', err.message);
      }
    }

    const clinic = getStoredClinics().find((c) => c.id === clinicId);
    return clinic ? { success: false, clinic } : { success: false };
  },

  _updateLocalClinic(clinicId, updatedClinic) {
    const list = getStoredClinics().map((c) => (c.id === clinicId ? updatedClinic : c));
    saveStoredClinics(list);
  },
};
