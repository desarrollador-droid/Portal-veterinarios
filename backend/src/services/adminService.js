import { clinicService } from './clinicService.js';
import { patientService } from './patientService.js';
import { keaService, matchKeaCity, getUbicacionPacienteKea } from './keaService.js';
import qpcrService from './qpcrService.js';
import { resultadosService } from './resultadosService.js';
import { patientsStore, calculateAgeFromBirthDate } from '../models/patientModel.js';
import { ROLE_PRESETS, AVAILABLE_PERMISSIONS } from '../models/clinicModel.js';
import { normalizePermissions } from '../utils/permissions.js';
import { sanitizeClinic as sanitizeClinicBase, sanitizeVet } from '../utils/sanitize.js';

/**
 * Módulos del portal veterinario que el administrador puede habilitar / deshabilitar por cliente.
 * Los ids coinciden con los de BarraLateralAdmin en el frontend.
 */
export const PORTAL_MODULES = [
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'nuevo-examen', label: 'Nuevo Examen' },
  { id: 'seguimiento', label: 'Seguimiento' },
  { id: 'resultados', label: 'Resultados' },
  { id: 'catalogo', label: 'Catálogo qPCR' },
  { id: 'catalogo-clinicas', label: 'Catálogo Clínicas' },
  { id: 'evolucion-temporal', label: 'Evolución Temporal' },
  { id: 'clinica-equipo', label: 'Clínica & Equipo' },
];

const SOLICITUDES_CACHE_TTL_MS = 30 * 1000;
const VETS_CACHE_TTL_MS = 60 * 1000;
let solicitudesCache = { ts: 0, data: null, promise: null };
let keaVetsCache = { ts: 0, data: null, promise: null };

const cleanNumber = (val) => (val ? String(val).replace(/[^0-9]/g, '').trim() : '');

const clinicDisplayName = (c) => (c?.type === 'independiente'
  ? (c.nombreMedico || c.nombreVeterinaria || 'Médico independiente')
  : (c?.nombreVeterinaria || c?.nombreMedico || 'Veterinaria'));

const clinicNit = (c) => cleanNumber(c?.nit || c?.cedula);

const normalizeText = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const DEPARTAMENTOS_COLOMBIA = [
  'Amazonas', 'Antioquia', 'Arauca', 'Atlántico', 'Bogotá D.C.', 'Bolívar', 'Boyacá', 'Caldas', 'Caquetá',
  'Casanare', 'Cauca', 'Cesar', 'Chocó', 'Córdoba', 'Cundinamarca', 'Guainía', 'Guaviare', 'Huila',
  'La Guajira', 'Magdalena', 'Meta', 'Nariño', 'Norte de Santander', 'Putumayo', 'Quindío', 'Risaralda',
  'San Andrés y Providencia', 'Santander', 'Sucre', 'Tolima', 'Valle del Cauca', 'Vaupés', 'Vichada',
];

/** Departamento con su ortografía oficial; vacío si no es un departamento reconocible (p. ej. "441") */
const normalizarDepartamento = (valor) => {
  const limpio = normalizeText(valor).replace(/[.,]/g, '').replace(/\s+/g, ' ');
  if (!limpio) return '';
  if (/^bogota\b/.test(limpio)) return 'Bogotá D.C.';
  return DEPARTAMENTOS_COLOMBIA.find((d) => normalizeText(d).replace(/[.,]/g, '') === limpio) || '';
};

/**
 * Ubicación con la que se agrupan los resultados en el panel de admin:
 *  1. Paciente rescatado de zona costera → lugar del rescate (o "Zona costera" si no se registró).
 *  2. Residencia del paciente = municipio/ciudad y departamento del propietario en Kea (PROPIETARIO).
 * Sin datos del propietario no se adivina la ubicación con la ciudad de la clínica o de la recolección.
 */
const zonaDelInforme = (patient) => {
  const rf = patient?.riskFactors || {};
  const kea = getUbicacionPacienteKea(patient) || {};
  if (rf.coastalRescue || kea.rescateCostero) {
    const lugar = String(rf.coastalRescueLocation || '').trim();
    return {
      zonaCiudad: lugar ? `${matchKeaCity(lugar)} (rescate costero)` : 'Zona costera (lugar de rescate sin registrar)',
      zonaOrigen: 'rescate_costero',
    };
  }
  const ciudad = kea.ciudadTutor ? matchKeaCity(kea.ciudadTutor) : '';
  const departamento = normalizarDepartamento(kea.departamentoTutor);
  if (ciudad && departamento) {
    // Bogotá ya es su propio departamento: "Bogotá, Bogotá D.C." sería redundante
    const etiqueta = departamento === 'Bogotá D.C.' && ciudad === 'Bogotá' ? 'Bogotá D.C.' : `${ciudad}, ${departamento}`;
    return { zonaCiudad: etiqueta, zonaOrigen: 'residencia' };
  }
  if (ciudad) return { zonaCiudad: ciudad, zonaOrigen: 'residencia' };
  if (departamento) return { zonaCiudad: `${departamento} (municipio sin registrar)`, zonaOrigen: 'residencia' };
  return { zonaCiudad: 'Sin ubicación del propietario', zonaOrigen: '' };
};

/** Estado de SOLICITUD_MUESTRA en el que el laboratorio ya emitió el resultado */
const isResultadoEmitido = (estado) => ['resultado emitido', 'resultado enviado'].includes(normalizeText(estado));

/**
 * Índice NIT -> clínica para resolver relaciones de pacientes, solicitudes y veterinarios
 */
const buildClinicIndex = () => {
  const byNit = new Map();
  const byId = new Map();
  for (const c of clinicService.getAll()) {
    const nit = clinicNit(c);
    if (nit && !byNit.has(nit)) byNit.set(nit, c);
    byId.set(c.id, c);
  }
  return { byNit, byId };
};

const resolvePatientClinic = (p, index) => {
  const nit = cleanNumber(p.clinicNit || p.nit || p.veterinaria);
  return (nit && index.byNit.get(nit)) || (p.clinicId && index.byId.get(p.clinicId)) || null;
};

/** Quita datos sensibles antes de enviar al panel (el panel conserva el código del QR) */
const sanitizeClinic = (c) => sanitizeClinicBase(c, { keepIntakeCode: true });

const fetchAllKeaVets = async (force = false) => {
  const now = Date.now();
  if (!force && keaVetsCache.data && now - keaVetsCache.ts < VETS_CACHE_TTL_MS) return keaVetsCache.data;
  if (keaVetsCache.promise) return keaVetsCache.promise;

  keaVetsCache.promise = (async () => {
    let all = [];
    try {
      all = (await keaService.fetchAllVeterinariosFromKea()).veterinarians || [];
      keaVetsCache = { ts: Date.now(), data: all, promise: null };
    } catch (err) {
      console.warn('[Admin] No se pudieron consultar veterinarios en Kea:', err.message);
      keaVetsCache.promise = null;
      return keaVetsCache.data || [];
    }
    return all;
  })();
  return keaVetsCache.promise;
};

const fetchSolicitudes = async (force = false) => {
  const now = Date.now();
  if (!force && solicitudesCache.data && now - solicitudesCache.ts < SOLICITUDES_CACHE_TTL_MS) return solicitudesCache.data;
  if (solicitudesCache.promise) return solicitudesCache.promise;

  solicitudesCache.promise = (async () => {
    try {
      const [catalog, records] = await Promise.all([
        keaService.fetchEstadoMuestraFromKea(),
        keaService.fetchSolicitudesMuestraFromKea(),
      ]);
      const data = { catalog, records: Array.isArray(records) ? records : [] };
      solicitudesCache = { ts: Date.now(), data, promise: null };
      return data;
    } catch (err) {
      solicitudesCache.promise = null;
      throw err;
    }
  })();
  return solicitudesCache.promise;
};

/** Índice de pacientes por código (con y sin prefijo PAC-) */
const buildPatientIndex = () => {
  const map = new Map();
  for (const p of patientsStore) {
    const id = String(p.id || '').trim();
    if (!id) continue;
    map.set(id, p);
    map.set(id.replace(/^PAC-/i, ''), p);
  }
  return map;
};

const mapSolicitud = (rec, catalog, clinicIndex, patientByCode) => {
  const nit = cleanNumber(rec.VETERINARIA);
  const clinic = nit ? clinicIndex.byNit.get(nit) : null;
  const patientCode = String(rec.PACIENTE || '').trim();
  const patient = patientCode
    ? (patientByCode.get(patientCode) || patientByCode.get(patientCode.replace(/^PAC-/i, '')))
    : null;
  const status = keaService.resolveKeaSampleStatus(rec.ESTADO, catalog);

  return {
    keaRecordId: rec.id ?? null,
    codigo: rec.CODIGO || `SOL-${rec.id}`,
    codigoMuestra: rec.CODIGO_MUESTRA || '',
    estadoKea: rec.ESTADO || 'Orden creada',
    estadoVisible: status.visibleLabel,
    paso: status.currentStep,
    cancelada: status.isCancelled,
    fechaCreacion: rec.FECHA_CREACION || null,
    valorNeto: rec.VALOR_NETO ?? null,
    fechaIngresoLab: rec.FECHA_INGRESO_LAB || null,
    fechaTomaMuestra: rec.FECHA_TOMA_MUESTRA || null,
    tipoSolicitud: rec.TIPO_SOLICITUD || 'normal',
    perfil: rec.PERFIL || '',
    agentes: rec.AGENTES_FINALES || '',
    valorBruto: rec.VALOR_BRUTO ?? null,
    modalidad: rec.MODALIDAD || '',
    origen: rec.ORIGEN || '',
    ciudad: rec.CIUDAD || clinic?.recoleccion?.ciudad || '',
    direccionRecoleccion: rec.DIRECCION_RECOLECCION || '',
    telefonoContacto: rec.TELEFONO_CONTACTO || '',
    correoReporte: rec.CORREO_REPORTE || '',
    observaciones: rec.OBSERVACIONES || '',
    veterinario: rec.VETERINARIO || '',
    veterinariaNit: nit,
    clinicId: clinic?.id || null,
    clinicNombre: clinic ? clinicDisplayName(clinic) : (nit ? `NIT ${nit}` : 'Sin veterinaria'),
    pacienteCodigo: patientCode,
    pacienteNombre: patient ? (patient.fullName || patient.name) : '',
    pacienteEspecie: patient?.species || '',
  };
};

/** Índice de perfiles qPCR por id, código corto (P1) e ID_PERFIL (PPL-001) → nombre comercial */
const buildProfileIndex = async () => {
  const map = new Map();
  try {
    const profiles = await qpcrService.getAllProfiles({});
    for (const p of profiles) {
      const nombre = p.title || p.name || p.code;
      for (const key of [p.id, p.code, p.idPerfil]) {
        if (key) map.set(String(key).trim().toLowerCase(), { codigo: p.idPerfil || p.code || p.id, nombre });
      }
    }
  } catch (_) { /* sin catálogo: se muestran los códigos */ }
  return map;
};

/** Lunes (00:00, hora local) de la semana de una fecha */
const weekStart = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - day);
  return d;
};
const toIsoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PERIODOS_VALIDOS = new Set([7, 30, 90, 365]);

export const adminService = {
  PORTAL_MODULES,

  /**
   * Analítica de solicitudes para el dashboard del administrador.
   * dias: 7 | 30 | 90 | 365; cualquier otro valor = todo el histórico.
   */
  async getSolicitudesAnalytics({ dias } = {}) {
    const periodo = PERIODOS_VALIDOS.has(Number(dias)) ? Number(dias) : null;
    const { catalog, records } = await fetchSolicitudes();
    const clinicIndex = buildClinicIndex();
    const [profileIndex, keaVets] = await Promise.all([buildProfileIndex(), fetchAllKeaVets()]);

    const vetByTp = new Map();
    for (const v of keaVets) {
      const tp = String(v.tarjetaProfesional || '').trim().toLowerCase();
      if (tp && !vetByTp.has(tp)) vetByTp.set(tp, v);
    }
    for (const c of clinicService.getAll()) {
      for (const v of c.veterinariosAsociados || []) {
        const tp = String(v.tarjetaProfesional || '').trim().toLowerCase();
        if (tp && !vetByTp.has(tp)) vetByTp.set(tp, v);
      }
    }

    const all = records.map((r) => ({ ...mapSolicitud(r, catalog, clinicIndex, new Map()), perfilRaw: r.PERFIL || '' }));
    const desde = periodo ? new Date(Date.now() - periodo * 24 * 60 * 60 * 1000) : null;
    const list = desde ? all.filter((s) => s.fechaCreacion && new Date(s.fechaCreacion) >= desde) : all;

    const valorDe = (s) => Number(s.valorNeto ?? s.valorBruto ?? 0) || 0;
    const activas = list.filter((s) => !s.cancelada);
    const canceladas = list.filter((s) => s.cancelada);
    const valorTotal = activas.reduce((n, s) => n + valorDe(s), 0);
    const conValor = activas.filter((s) => valorDe(s) > 0);

    // --- Veterinarias ---
    const porClinica = new Map();
    for (const s of list) {
      const key = s.clinicId || s.veterinariaNit || 'sin';
      const row = porClinica.get(key) || { clinicId: s.clinicId, nit: s.veterinariaNit, nombre: s.clinicNombre, total: 0, canceladas: 0, valor: 0 };
      row.total += 1;
      if (s.cancelada) row.canceladas += 1;
      else row.valor += valorDe(s);
      porClinica.set(key, row);
    }
    const clinicas = [...porClinica.values()].map((r) => ({ ...r, tasaCancelacion: r.total ? r.canceladas / r.total : 0 }));
    const topVeterinarias = [...clinicas].sort((a, b) => b.total - a.total || b.valor - a.valor).slice(0, 10);
    const topCancelaciones = clinicas.filter((c) => c.canceladas > 0)
      .sort((a, b) => b.canceladas - a.canceladas || b.tasaCancelacion - a.tasaCancelacion).slice(0, 10);

    // --- Perfiles (un registro puede traer varios perfiles separados por coma) ---
    const porPerfil = new Map();
    let sinPerfil = 0;
    for (const s of list) {
      const codes = String(s.perfilRaw || '').split(/[,;]/).map((c) => c.trim()).filter(Boolean);
      if (codes.length === 0) { sinPerfil += 1; continue; }
      for (const code of codes) {
        const known = profileIndex.get(code.toLowerCase());
        const key = known ? `cat:${known.codigo}` : `raw:${code.toUpperCase()}`;
        const row = porPerfil.get(key) || {
          codigo: known ? known.codigo : code.toUpperCase(),
          nombre: known ? known.nombre : code.toUpperCase(),
          enCatalogo: Boolean(known),
          total: 0, canceladas: 0, valor: 0,
        };
        row.total += 1;
        if (s.cancelada) row.canceladas += 1;
        else row.valor += valorDe(s) / codes.length;
        porPerfil.set(key, row);
      }
    }
    const topPerfiles = [...porPerfil.values()].sort((a, b) => b.total - a.total).slice(0, 10);

    // --- Médicos solicitantes ---
    const porMedico = new Map();
    for (const s of list) {
      const tp = String(s.veterinario || '').trim();
      if (!tp) continue;
      const vet = vetByTp.get(tp.toLowerCase());
      const row = porMedico.get(tp.toLowerCase()) || {
        tarjetaProfesional: tp, nombre: vet?.nombre || tp, clinicNombre: s.clinicNombre, total: 0, canceladas: 0,
      };
      row.total += 1;
      if (s.cancelada) row.canceladas += 1;
      porMedico.set(tp.toLowerCase(), row);
    }
    const topMedicos = [...porMedico.values()].sort((a, b) => b.total - a.total).slice(0, 10);

    // --- Ciudades, estados, tipo de solicitud y origen ---
    const countBy = (fn) => {
      const m = new Map();
      for (const s of list) { const k = fn(s) || 'Sin dato'; m.set(k, (m.get(k) || 0) + 1); }
      return [...m.entries()].map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total);
    };
    const ORIGEN_LABEL = { portal_veterinarios: 'Portal veterinario', formulario_kea: 'Formulario Kea' };
    const TIPO_LABEL = { normal: 'Normal', complementario: 'Complementaria' };

    // --- Tendencia semanal ---
    const fechas = list.map((s) => s.fechaCreacion && new Date(s.fechaCreacion)).filter((d) => d && !Number.isNaN(d.getTime()));
    const semanas = [];
    if (fechas.length > 0) {
      const inicio = weekStart(desde || new Date(Math.min(...fechas)));
      const fin = weekStart(new Date());
      const byWeek = new Map();
      for (const s of list) {
        if (!s.fechaCreacion) continue;
        const k = toIsoDay(weekStart(s.fechaCreacion));
        const row = byWeek.get(k) || { total: 0, canceladas: 0 };
        row.total += 1;
        if (s.cancelada) row.canceladas += 1;
        byWeek.set(k, row);
      }
      for (let d = new Date(inicio); d <= fin; d.setDate(d.getDate() + 7)) {
        const k = toIsoDay(d);
        semanas.push({ semana: k, ...(byWeek.get(k) || { total: 0, canceladas: 0 }) });
      }
    }

    return {
      periodoDias: periodo,
      desde: desde ? desde.toISOString() : (fechas.length ? new Date(Math.min(...fechas)).toISOString() : null),
      hasta: new Date().toISOString(),
      kpis: {
        total: list.length,
        canceladas: canceladas.length,
        tasaCancelacion: list.length ? canceladas.length / list.length : 0,
        finalizadas: activas.filter((s) => s.paso >= 3).length,
        enCurso: activas.filter((s) => s.paso < 3).length,
        valorTotal,
        ticketPromedio: conValor.length ? valorTotal / conValor.length : 0,
        clientesActivos: clinicas.filter((c) => c.clinicId || c.nit).length,
        sinPerfil,
      },
      topVeterinarias,
      topCancelaciones,
      topPerfiles,
      topMedicos,
      porCiudad: countBy((s) => s.ciudad).slice(0, 8),
      porEstado: countBy((s) => s.estadoKea),
      porTipo: countBy((s) => TIPO_LABEL[s.tipoSolicitud] || s.tipoSolicitud),
      porOrigen: countBy((s) => ORIGEN_LABEL[s.origen] || s.origen),
      semanas,
    };
  },

  getPermissionsCatalog() {
    return {
      modulos: PORTAL_MODULES,
      permisosVeterinario: AVAILABLE_PERMISSIONS,
      roles: Object.entries(ROLE_PRESETS).map(([id, r]) => ({ id, nombre: r.nombre, descripcion: r.descripcion, permisos: r.permisos })),
    };
  },

  async getOverview() {
    await patientService.syncPatientsWithKeaIfStale().catch(() => {});
    const clinics = clinicService.getAll();
    const veterinarias = clinics.filter((c) => c.type !== 'independiente');
    const independientes = clinics.filter((c) => c.type === 'independiente');
    const isActive = (c) => (c.estado || 'activo') === 'activo';

    let solicitudes = [];
    let solicitudesError = null;
    try {
      const { catalog, records } = await fetchSolicitudes();
      const index = buildClinicIndex();
      solicitudes = records.map((r) => mapSolicitud(r, catalog, index, new Map()));
    } catch (err) {
      solicitudesError = err.message;
    }

    const porEstado = solicitudes.reduce((acc, s) => {
      acc[s.estadoKea] = (acc[s.estadoKea] || 0) + 1;
      return acc;
    }, {});

    const vetsAsociados = clinics.reduce((n, c) => n + (c.veterinariosAsociados?.length || 0), 0);

    // Top veterinarias por número de solicitudes
    const porClinica = new Map();
    for (const s of solicitudes) {
      const key = s.clinicId || s.veterinariaNit || 'sin';
      const prev = porClinica.get(key) || { clinicId: s.clinicId, nombre: s.clinicNombre, total: 0 };
      prev.total += 1;
      porClinica.set(key, prev);
    }
    const topClinicas = [...porClinica.values()].sort((a, b) => b.total - a.total).slice(0, 5);

    const recientes = [...solicitudes]
      .sort((a, b) => new Date(b.fechaCreacion || 0) - new Date(a.fechaCreacion || 0))
      .slice(0, 8);

    // Positivos y negativos de todas las pruebas emitidas (RESULTADO_AGENTE)
    let resultados = null;
    try {
      const { porAgente, ...resumen } = resultadosService.summarize(await resultadosService.fetchAll());
      resultados = { ...resumen, porAgente: porAgente.slice(0, 6), error: null };
    } catch (err) {
      resultados = { error: err.message };
    }

    return {
      resultados,
      veterinarias: { total: veterinarias.length, activas: veterinarias.filter(isActive).length },
      independientes: { total: independientes.length, activos: independientes.filter(isActive).length },
      veterinariosAsociados: vetsAsociados,
      pacientes: { total: patientsStore.length, activos: patientsStore.filter((p) => p.status === 'activo').length },
      solicitudes: {
        total: solicitudes.length,
        enCurso: solicitudes.filter((s) => !s.cancelada && s.paso < 3).length,
        finalizadas: solicitudes.filter((s) => !s.cancelada && s.paso >= 3).length,
        canceladas: solicitudes.filter((s) => s.cancelada).length,
        porEstado,
        error: solicitudesError,
      },
      topClinicas,
      recientes,
    };
  },

  /**
   * Resultados emitidos agrupados por muestra (un informe por muestra con sus agentes).
   * Filtros: search (muestra, solicitud, veterinaria, paciente, agente), resultado (positivo|negativo|pendiente), clinicId.
   */
  async getResultados({ search, resultado, clinicId, desde, hasta, estado, examen, veterinario, force } = {}) {
    let informes = await this.buildInformes(force === 'true' || force === true);

    if (clinicId && clinicId !== 'all') informes = informes.filter((i) => i.clinicId === clinicId);
    // Rango de fechas de la solicitud: YYYY-MM-DD, días completos e inclusivos (hora local)
    const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (isDay(desde) || isDay(hasta)) {
      const dayKey = (value) => {
        const d = value ? new Date(value) : null;
        if (!d || isNaN(d.getTime())) return null;
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      informes = informes.filter((i) => {
        const k = dayKey(i.fechaSolicitud);
        if (!k) return false;
        if (isDay(desde) && k < desde) return false;
        if (isDay(hasta) && k > hasta) return false;
        return true;
      });
    }
    if (estado === 'emitido') informes = informes.filter((i) => i.emitido);
    if (estado === 'proceso') informes = informes.filter((i) => !i.emitido);
    if (examen && examen !== 'all') informes = informes.filter((i) => i.examen === examen);
    if (veterinario && veterinario !== 'all') informes = informes.filter((i) => i.veterinario === veterinario);
    if (resultado && resultado !== 'all') informes = informes.filter((i) => i.conclusion === resultado);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      informes = informes.filter((i) =>
        [i.muestra, i.solicitud, i.clinicNombre, i.veterinariaNit, i.pacienteNombre, i.pacienteCodigo, i.examen, ...i.agentes.map((a) => a.agente)]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }

    // El resumen respeta los filtros aplicados
    const filteredRows = informes.flatMap((i) => i.agentes.map((a) => ({ ...a, muestra: i.muestra })));
    return { resumen: resultadosService.summarize(filteredRows), informes };
  },

  /**
   * Informes emitidos de una veterinaria, para el portal del médico veterinario.
   * Solo se incluyen los que el laboratorio ya emitió: nunca preliminares ni muestras retenidas.
   */
  async getResultadosVeterinaria({ nit, force } = {}) {
    const cleanNit = cleanNumber(nit);
    if (!cleanNit) {
      const err = new Error('Falta el NIT de la veterinaria para consultar sus resultados.');
      err.status = 400;
      throw err;
    }
    const informes = (await this.buildInformes(force === 'true' || force === true))
      .filter((i) => i.emitido && (i.veterinariaNit === cleanNit || i.solicitudNit === cleanNit))
      // Los correos solo los usa el servidor para los avisos; la zona (ciudad) solo la usa el panel de admin
      .map(({ clinicId, correoReporte, correoSede, correoClinica, veterinarioCorreo, zonaCiudad, zonaOrigen, ...rest }) => rest);
    const rows = informes.flatMap((i) => i.agentes.map((a) => ({ ...a, muestra: i.muestra })));
    return { resumen: resultadosService.summarize(rows), informes };
  },

  /**
   * Resultados de RESULTADO_AGENTE agrupados por muestra (un informe por muestra con sus agentes),
   * enlazados con la solicitud (estado, paciente, correo de reporte) y la veterinaria.
   */
  async buildInformes(force = false) {
    const rows = await resultadosService.fetchAll(force);
    const index = buildClinicIndex();
    const patientByCode = buildPatientIndex();

    let solicitudByCode = new Map();
    try {
      const { records } = await fetchSolicitudes(force);
      solicitudByCode = new Map(records.map((r) => [String(r.CODIGO || '').trim(), r]));
    } catch (_) { /* sin solicitudes: el informe se muestra sin paciente */ }

    const informesMap = new Map();
    for (const r of rows) {
      const key = r.muestra || `sin-muestra-${r.solicitud || r.id}`;
      let inf = informesMap.get(key);
      if (!inf) {
        inf = {
          muestra: r.muestra,
          solicitud: '',
          examen: '',
          versionInforme: '',
          veterinario: '',
          veterinariaNit: r.veterinariaNit,
          agentes: [],
        };
        informesMap.set(key, inf);
      }
      // Completar datos que vengan solo en algunas filas de la misma muestra
      inf.solicitud = inf.solicitud || r.solicitud;
      inf.examen = inf.examen || r.examen;
      inf.versionInforme = inf.versionInforme || r.versionInforme;
      inf.veterinario = inf.veterinario || r.veterinario;
      inf.veterinariaNit = inf.veterinariaNit || r.veterinariaNit;
      inf.agentes.push({
        id: r.id, agente: r.agente, resultado: r.resultado, valor: r.valor,
        ct: r.ct, copiasUl: r.copiasUl, observaciones: r.observaciones,
      });
    }

    const informes = [...informesMap.values()].map((inf) => {
      const sol = inf.solicitud ? solicitudByCode.get(String(inf.solicitud).trim()) : null;
      const solicitudNit = cleanNumber(sol?.VETERINARIA);
      const clinic = (inf.veterinariaNit && index.byNit.get(inf.veterinariaNit)) || (solicitudNit && index.byNit.get(solicitudNit)) || null;
      const patientCode = String(sol?.PACIENTE || '').trim();
      const patient = patientCode
        ? (patientByCode.get(patientCode) || patientByCode.get(patientCode.replace(/^PAC-/i, '')))
        : null;
      // En Kea VETERINARIO guarda la tarjeta profesional: se resuelve el nombre con el equipo de la clínica
      const vetCode = String(inf.veterinario || sol?.VETERINARIO || '').trim();
      const vet = vetCode && Array.isArray(clinic?.veterinariosAsociados)
        ? clinic.veterinariosAsociados.find((v) => String(v.tarjetaProfesional || '').trim().toLowerCase() === vetCode.toLowerCase())
        : null;

      const positivos = inf.agentes.filter((a) => a.resultado === 'positivo').length;
      const negativos = inf.agentes.filter((a) => a.resultado === 'negativo').length;
      const pendientes = inf.agentes.filter((a) => a.resultado === 'pendiente').length;
      const conclusion = positivos > 0 ? 'positivo' : pendientes > 0 ? 'pendiente' : 'negativo';
      const estadoSolicitud = String(sol?.ESTADO || '').trim();
      // Emitido: la solicitud está en "Resultado emitido". Sin solicitud enlazada, solo si no quedan
      // agentes pendientes y el informe no es preliminar.
      const emitido = sol
        ? isResultadoEmitido(estadoSolicitud)
        : pendientes === 0 && !/preliminar/i.test(inf.versionInforme || '');

      return {
        ...inf,
        veterinarioCodigo: vetCode,
        veterinario: vet?.nombre || vetCode,
        veterinarioCorreo: vet?.email || vet?.correo || '',
        solicitudNit,
        clinicId: clinic?.id || null,
        clinicNombre: clinic ? clinicDisplayName(clinic) : (inf.veterinariaNit ? `NIT ${inf.veterinariaNit}` : 'Sin veterinaria'),
        pacienteCodigo: patientCode,
        pacienteId: patient?.id || '',
        pacienteNombre: patient ? (patient.fullName || patient.name) : '',
        pacienteEspecie: patient?.species || '',
        ...zonaDelInforme(patient),
        fechaSolicitud: sol?.FECHA_CREACION || null,
        correoReporte: String(sol?.CORREO_REPORTE || '').trim(),
        correoSede: (() => {
          const sedeRef = normalizeText(sol?.SEDE);
          const sede = sedeRef && Array.isArray(clinic?.sedes)
            ? clinic.sedes.find((s) => normalizeText(s.id) === sedeRef || normalizeText(s.nombre) === sedeRef)
            : null;
          return String(sede?.correoResultadosSede || '').trim();
        })(),
        correoClinica: String(clinic?.correos?.resultados || '').trim(),
        estadoSolicitud,
        emitido,
        positivos,
        negativos,
        pendientes,
        conclusion,
      };
    });

    informes.sort((a, b) =>
      new Date(b.fechaSolicitud || 0) - new Date(a.fechaSolicitud || 0) || String(b.muestra).localeCompare(String(a.muestra))
    );
    return informes;
  },

  purgeOrphanClinics() {
    const hasPatients = (c) => {
      const nit = cleanNumber(c.nit || c.cedula);
      return patientsStore.some((p) => p.clinicId === c.id || (nit && cleanNumber(p.clinicNit || p.nit) === nit));
    };
    return clinicService.removeKeaOrphans({ hasPatients });
  },

  async getClinics({ search, type, status } = {}) {
    await patientService.syncPatientsWithKeaIfStale().catch(() => {});
    const clinics = clinicService.getAll({ search, type: type || 'all', status: status || 'all' });

    const patientCounts = new Map();
    for (const p of patientsStore) {
      const nit = cleanNumber(p.clinicNit || p.nit);
      if (nit) patientCounts.set(nit, (patientCounts.get(nit) || 0) + 1);
    }

    let solicitudCounts = new Map();
    try {
      const { records } = await fetchSolicitudes();
      for (const r of records) {
        const nit = cleanNumber(r.VETERINARIA);
        if (nit) solicitudCounts.set(nit, (solicitudCounts.get(nit) || 0) + 1);
      }
    } catch (_) {
      solicitudCounts = new Map();
    }

    return clinics.map((c) => {
      const nit = clinicNit(c);
      return {
        ...sanitizeClinic(c),
        nombre: clinicDisplayName(c),
        totalPacientes: patientCounts.get(nit) || 0,
        totalSolicitudes: solicitudCounts.get(nit) || 0,
        totalVeterinarios: c.veterinariosAsociados?.length || 0,
        accesoPortal: c.adminControl?.accesoPortal !== false,
      };
    });
  },

  async getClinicDetail(id) {
    const clinic = clinicService.getById(id);
    if (!clinic) return null;
    const nit = clinicNit(clinic);
    const index = buildClinicIndex();

    const pacientes = patientsStore
      .filter((p) => {
        const resolved = resolvePatientClinic(p, index);
        return resolved ? resolved.id === clinic.id : false;
      })
      .map((p) => ({
        id: p.id,
        nombre: p.fullName || p.name,
        especie: p.species,
        raza: p.breed,
        sexo: p.sex,
        edad: calculateAgeFromBirthDate(p.birthDate) || p.age,
        propietario: p.owner?.name || '',
        estado: p.status,
        estadoMuestra: p.sampleStatus || p.activeExamOrder?.keaVisibleStatus || '',
        veterinario: p.attendingVet || '',
      }));

    let solicitudes = [];
    try {
      const { catalog, records } = await fetchSolicitudes();
      const patientByCode = buildPatientIndex();
      solicitudes = records
        .filter((r) => cleanNumber(r.VETERINARIA) === nit)
        .map((r) => mapSolicitud(r, catalog, index, patientByCode))
        .sort((a, b) => new Date(b.fechaCreacion || 0) - new Date(a.fechaCreacion || 0));
    } catch (_) {}

    return {
      clinic: { ...sanitizeClinic(clinic), nombre: clinicDisplayName(clinic), accesoPortal: clinic.adminControl?.accesoPortal !== false },
      pacientes,
      solicitudes,
      veterinarios: (clinic.veterinariosAsociados || []).map(sanitizeVet),
    };
  },

  /**
   * Edita la información principal de una veterinaria / médico independiente y la sincroniza con Kea VETERINARIA
   */
  async updateClinic(id, updates = {}, adminEmail = '') {
    const current = clinicService.getById(id);
    if (!current) throw new Error(`Veterinaria con ID '${id}' no encontrada`);

    const isIndep = current.type === 'independiente';
    const nombre = updates.nombre !== undefined ? String(updates.nombre).trim() : clinicDisplayName(current);

    const fields = {
      nombreVeterinaria: isIndep ? current.nombreVeterinaria : nombre,
      nombreMedico: isIndep ? nombre : current.nombreMedico,
      directorMedico: {
        ...current.directorMedico,
        ...(updates.directorNombre !== undefined ? { nombre: String(updates.directorNombre).trim() } : {}),
        ...(updates.directorTelefono !== undefined ? { telefono: String(updates.directorTelefono).trim() } : {}),
      },
      administrativa: {
        ...current.administrativa,
        ...(updates.telefono !== undefined ? { telefonoPagos: String(updates.telefono).trim() } : {}),
        ...(updates.responsablePagos !== undefined ? { nombreResponsable: String(updates.responsablePagos).trim() } : {}),
      },
      recoleccion: {
        ...current.recoleccion,
        ...(updates.ciudad !== undefined ? { ciudad: String(updates.ciudad).trim() } : {}),
        ...(updates.direccion !== undefined ? { direccionFisica: String(updates.direccion).trim() } : {}),
      },
      correos: {
        facturacion: updates.correoFacturacion !== undefined ? String(updates.correoFacturacion).trim().toLowerCase() : (current.correos?.facturacion || ''),
        resultados: updates.correoResultados !== undefined ? String(updates.correoResultados).trim().toLowerCase() : (current.correos?.resultados || ''),
      },
      tipoPago: updates.tipoPago ?? current.tipoPago,
      estadoCartera: updates.estadoCartera ?? current.estadoCartera,
      observacionesAdmin: updates.observacionesAdmin ?? current.observacionesAdmin,
      ultimaEdicionAdmin: { por: adminEmail, fecha: new Date().toISOString() },
    };

    const updated = clinicService.applyAdminFields(id, fields);

    let keaSync = { ok: false, skipped: !current.keaRecordId };
    if (current.keaRecordId) {
      try {
        await keaService.updateVeterinariaInKea(current.keaRecordId, {
          NOMBRE: nombre || undefined,
          EMAIL: fields.correos.resultados || undefined,
          CORREO_FACTURACION: fields.correos.facturacion || undefined,
          TELEFONO: fields.administrativa.telefonoPagos || undefined,
          RESP_ADMIN_NOMBRE: updates.responsablePagos !== undefined ? fields.administrativa.nombreResponsable : undefined,
          CIUDAD: updates.ciudad !== undefined ? fields.recoleccion.ciudad : undefined,
          DIRECCION: fields.recoleccion.direccionFisica || undefined,
          NOMBRE_DIRECTOR: fields.directorMedico.nombre || undefined,
          TELEFONO_DIRECTOR: fields.directorMedico.telefono || undefined,
          TIPO_PAGO: fields.tipoPago || undefined,
          ESTADO_CARTERA: fields.estadoCartera || undefined,
        });
        keaSync = { ok: true };
      } catch (err) {
        keaSync = { ok: false, error: err.message };
      }
    }

    return { clinic: sanitizeClinic(updated), keaSync };
  },

  /**
   * Activa o inactiva una veterinaria. Una veterinaria inactiva pierde el acceso al portal,
   * al igual que todos sus veterinarios asociados.
   */
  async setClinicStatus(id, { estado, motivo } = {}, adminEmail = '') {
    const current = clinicService.getById(id);
    if (!current) throw new Error(`Veterinaria con ID '${id}' no encontrada`);
    const nuevoEstado = estado === 'inactivo' ? 'inactivo' : 'activo';

    const adminControl = {
      ...(current.adminControl || {}),
      estado: nuevoEstado,
      motivo: nuevoEstado === 'inactivo' ? (String(motivo || '').trim() || 'Inactivada por el administrador de la plataforma') : null,
      actualizadoPor: adminEmail,
      actualizadoEn: new Date().toISOString(),
    };

    const updated = clinicService.applyAdminFields(id, { estado: nuevoEstado, adminControl });

    let keaSync = { ok: false, skipped: !current.keaRecordId };
    if (current.keaRecordId) {
      try {
        await keaService.updateVeterinariaInKea(current.keaRecordId, { ESTADO: nuevoEstado });
        keaSync = { ok: true };
      } catch (err) {
        keaSync = { ok: false, error: err.message };
      }
    }
    return { clinic: sanitizeClinic(updated), keaSync };
  },

  /**
   * Configura los permisos de acceso de la veterinaria al portal:
   * - accesoPortal: permite o bloquea el inicio de sesión
   * - modulosHabilitados: módulos visibles en su portal
   * - nuevaContrasena: restablece la contraseña / PIN de ingreso
   */
  async setClinicAccess(id, { accesoPortal, modulosHabilitados, nuevaContrasena } = {}, adminEmail = '') {
    const current = clinicService.getById(id);
    if (!current) throw new Error(`Veterinaria con ID '${id}' no encontrada`);

    const validIds = new Set(PORTAL_MODULES.map((m) => m.id));
    const modulos = modulosHabilitados && typeof modulosHabilitados === 'object'
      ? Object.fromEntries(Object.entries(modulosHabilitados).filter(([k]) => validIds.has(k)).map(([k, v]) => [k, Boolean(v)]))
      : current.adminControl?.modulosHabilitados;

    const adminControl = {
      ...(current.adminControl || {}),
      accesoPortal: accesoPortal === undefined ? (current.adminControl?.accesoPortal !== false) : Boolean(accesoPortal),
      modulosHabilitados: modulos || null,
      actualizadoPor: adminEmail,
      actualizadoEn: new Date().toISOString(),
    };

    const fields = { adminControl };
    const pass = String(nuevaContrasena || '').trim();
    let keaSync = { ok: false, skipped: true };

    if (pass) {
      if (pass.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres.');
      fields.contrasena = pass;
      fields.password = pass;
      const rawObs = String(current.observaciones || '').trim();
      fields.observaciones = rawObs.includes('[PWD:')
        ? rawObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${pass}]`)
        : (rawObs ? `[PWD:${pass}] ${rawObs}` : `[PWD:${pass}]`);

      if (current.keaRecordId) {
        try {
          await keaService.updateVeterinariaInKea(current.keaRecordId, { OBSERVACIONES: fields.observaciones, contrasena: pass });
          keaSync = { ok: true };
        } catch (err) {
          keaSync = { ok: false, error: err.message };
        }
      }
    }

    const updated = clinicService.applyAdminFields(id, fields);
    return { clinic: sanitizeClinic(updated), keaSync };
  },

  /**
   * Lista unificada de médicos veterinarios: asociados a una veterinaria e independientes
   */
  async getVeterinarians({ search, tipo, estado, force } = {}) {
    const clinics = clinicService.getAll();
    const index = buildClinicIndex();
    const keaVets = await fetchAllKeaVets(force === 'true' || force === true);

    const result = [];
    const seenKeaIds = new Set();

    // 1. Registros de la tabla VETERINARIO de Kea (fuente principal)
    for (const kv of keaVets) {
      const nit = cleanNumber(kv.veterinariaNit);
      const clinic = nit ? index.byNit.get(nit) : null;
      // Datos locales del portal (rol, permisos, bloqueo) si existen
      let local = null;
      let localClinic = null;
      for (const c of clinics) {
        const found = (c.veterinariosAsociados || []).find((v) => v.keaId && String(v.keaId) === String(kv.keaId));
        if (found) { local = found; localClinic = c; break; }
      }
      const ownerClinic = clinic || null;
      seenKeaIds.add(String(kv.keaId));
      result.push({
        ...sanitizeVet({ ...kv, ...(local || {}), estado: local?.estado === 'bloqueado' ? 'bloqueado' : kv.estado }),
        uid: `kea-${kv.keaId}`,
        tipo: ownerClinic && ownerClinic.type !== 'independiente' ? 'asociado' : 'independiente',
        clinicId: ownerClinic?.id || (local ? localClinic?.id : null) || null,
        clinicNombre: ownerClinic ? clinicDisplayName(ownerClinic) : 'Sin veterinaria asociada',
        localVetId: local?.id || null,
        localClinicId: localClinic?.id || null,
        fuente: 'Kea VETERINARIO',
      });
    }

    // 2. Veterinarios asociados que solo existen en el portal (aún sin registro Kea)
    for (const c of clinics) {
      for (const v of c.veterinariosAsociados || []) {
        if (v.keaId && seenKeaIds.has(String(v.keaId))) continue;
        result.push({
          ...sanitizeVet(v),
          uid: `local-${c.id}-${v.id}`,
          tipo: c.type === 'independiente' ? 'independiente' : 'asociado',
          clinicId: c.id,
          clinicNombre: clinicDisplayName(c),
          localVetId: v.id,
          localClinicId: c.id,
          fuente: 'Portal',
        });
      }
    }

    // 3. Médicos independientes registrados como cliente (cuenta propia en VETERINARIA)
    for (const c of clinics.filter((cl) => cl.type === 'independiente')) {
      const ced = clinicNit(c);
      if (result.some((v) => cleanNumber(v.cedula) && cleanNumber(v.cedula) === ced)) continue;
      result.push({
        uid: `cliente-${c.id}`,
        id: c.id,
        nombre: clinicDisplayName(c),
        cedula: ced,
        tarjetaProfesional: c.tarjetaProfesional || '',
        email: c.correos?.resultados || c.correos?.facturacion || '',
        telefono: c.directorMedico?.telefono || c.administrativa?.telefonoPagos || '',
        ciudad: c.recoleccion?.ciudad || '',
        especialidad: c.especialidad || 'Medicina General',
        estado: c.estado || 'activo',
        rolNombre: 'Médico independiente (cuenta cliente)',
        tipo: 'independiente',
        clinicId: c.id,
        clinicNombre: 'Cuenta propia',
        esCuentaCliente: true,
        fuente: 'Kea VETERINARIA',
      });
    }

    let list = result;
    if (tipo && tipo !== 'all') list = list.filter((v) => v.tipo === tipo);
    if (estado && estado !== 'all') list = list.filter((v) => (v.estado || 'activo') === estado);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((v) =>
        [v.nombre, v.cedula, v.tarjetaProfesional, v.email, v.clinicNombre, v.ciudad, v.especialidad]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
  },

  /**
   * Actualiza un médico veterinario: estado (activo / inactivo / bloqueado), rol, permisos o contraseña.
   */
  async updateVeterinarian({ keaId, localClinicId, localVetId, estado, motivoBloqueo, rol, permisos, nuevaContrasena, datos } = {}, adminEmail = '') {
    const pass = String(nuevaContrasena || '').trim();
    if (pass && pass.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres.');

    let localVet = null;
    let clinic = null;
    if (localClinicId && localVetId) {
      clinic = clinicService.getById(localClinicId);
      localVet = (clinic?.veterinariosAsociados || []).find((v) => v.id === localVetId) || null;
    }

    if (!localVet && !keaId) throw new Error('Veterinario no encontrado.');

    // Cambios locales (rol, permisos, bloqueo)
    if (localVet) {
      if (rol && ROLE_PRESETS[rol]) {
        localVet.rol = rol;
        localVet.rolNombre = ROLE_PRESETS[rol].nombre;
        if (!permisos) localVet.permisos = { ...ROLE_PRESETS[rol].permisos };
      }
      if (permisos && typeof permisos === 'object') {
        localVet.permisos = normalizePermissions(permisos) || localVet.permisos;
      }
      if (estado === 'bloqueado') {
        localVet.estado = 'bloqueado';
        localVet.bloqueadoPorAdmin = true;
        localVet.motivoBloqueo = String(motivoBloqueo || '').trim() || 'Bloqueado por el administrador de la plataforma';
        localVet.bloqueadoPor = adminEmail;
        localVet.fechaBloqueo = new Date().toISOString();
      } else if (estado === 'activo' || estado === 'inactivo') {
        localVet.estado = estado;
        localVet.bloqueadoPorAdmin = false;
        localVet.motivoBloqueo = null;
      }
      if (datos && typeof datos === 'object') {
        for (const k of ['nombre', 'email', 'telefono', 'especialidad', 'tarjetaProfesional', 'ciudad']) {
          if (datos[k] !== undefined) localVet[k] = String(datos[k]).trim();
        }
      }
      if (pass) {
        localVet.password = pass;
        localVet.contrasena = pass;
      }
      clinic.updatedAt = new Date().toISOString();
      clinicService.persist();
    }

    // Cambios en Kea VETERINARIO (estado, datos, contraseña)
    const targetKeaId = keaId || localVet?.keaId;
    let keaSync = { ok: false, skipped: !targetKeaId };
    if (targetKeaId) {
      const keaEstado = estado === 'bloqueado' ? 'inactivo' : estado;
      const cachedVet = (keaVetsCache.data || []).find((v) => String(v.keaId) === String(targetKeaId));
      try {
        await keaService.updateVeterinarioInKea(targetKeaId, {
          ...(datos || {}),
          estado: keaEstado || undefined,
          password: pass || undefined,
          observaciones: pass ? (cachedVet?.observaciones ?? localVet?.observaciones ?? '') : undefined,
        });
        keaSync = { ok: true };
        keaVetsCache.ts = 0; // invalidar caché
      } catch (err) {
        keaSync = { ok: false, error: err.message };
      }
    }

    return { vet: localVet ? sanitizeVet(localVet) : null, keaSync };
  },

  async getPatients({ search, clinicId, species, status } = {}) {
    await patientService.syncPatientsWithKeaIfStale().catch(() => {});
    const index = buildClinicIndex();

    let list = patientsStore.map((p) => {
      const clinic = resolvePatientClinic(p, index);
      return {
        id: p.id,
        keaRecordId: p.keaRecordId || null,
        nombre: p.fullName || p.name,
        avatar: p.avatar,
        especie: p.species,
        raza: p.breed,
        sexo: p.sex,
        edad: calculateAgeFromBirthDate(p.birthDate) || p.age,
        peso: p.weight,
        microchip: p.microchip,
        estado: p.status,
        estadoMuestra: p.sampleStatus || p.activeExamOrder?.keaVisibleStatus || '',
        ordenActiva: p.activeExamOrder ? {
          codigo: p.activeExamOrder.solicitudCodigo || p.activeExamOrder.id,
          prueba: p.activeExamOrder.testName,
          estado: p.activeExamOrder.keaVisibleStatus || p.activeExamOrder.steps?.[p.activeExamOrder.currentStep]?.label,
        } : null,
        totalExamenes: (p.qpcrExams?.length || 0) + (p.clinicalExams?.length || 0),
        propietario: p.owner ? { nombre: p.owner.name, telefono: p.owner.phone, email: p.owner.email, ciudad: p.owner.city } : null,
        veterinario: p.attendingVet || '',
        clinicId: clinic?.id || null,
        clinicNombre: clinic ? clinicDisplayName(clinic) : (cleanNumber(p.clinicNit) ? `NIT ${cleanNumber(p.clinicNit)}` : 'Sin veterinaria'),
        clinicNit: cleanNumber(p.clinicNit || p.nit),
      };
    });

    if (clinicId && clinicId !== 'all') list = list.filter((p) => p.clinicId === clinicId);
    if (species && species !== 'all') list = list.filter((p) => String(p.especie || '').toLowerCase() === species.toLowerCase());
    if (status && status !== 'all') list = list.filter((p) => p.estado === status);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) =>
        [p.nombre, p.id, p.raza, p.propietario?.nombre, p.clinicNombre, p.veterinario, p.microchip]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  },

  async getSolicitudes({ search, clinicId, estado, force } = {}) {
    const { catalog, records } = await fetchSolicitudes(force === 'true' || force === true);
    const index = buildClinicIndex();
    const patientByCode = buildPatientIndex();

    let list = records.map((r) => mapSolicitud(r, catalog, index, patientByCode));
    if (clinicId && clinicId !== 'all') list = list.filter((s) => s.clinicId === clinicId);
    if (estado && estado !== 'all') list = list.filter((s) => s.estadoKea === estado);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((s) =>
        [s.codigo, s.codigoMuestra, s.clinicNombre, s.pacienteCodigo, s.pacienteNombre, s.perfil, s.ciudad, s.veterinario]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    list.sort((a, b) => new Date(b.fechaCreacion || 0) - new Date(a.fechaCreacion || 0));

    const estados = (Array.isArray(catalog) ? catalog : [])
      .map((c) => ({ nombre: c.NOMBRE, visible: c.NOMBRE_VISIBLE || '', orden: Number(c.ORDEN) || 0, visibleMv: c.VISIBLE_MV !== false }))
      .sort((a, b) => a.orden - b.orden);

    return { solicitudes: list, estados };
  },

  async updateSolicitudEstado(keaRecordId, estado) {
    const { catalog } = await fetchSolicitudes();
    const valid = (catalog || []).some((c) => c.NOMBRE === estado);
    if (!valid) throw new Error(`Estado '${estado}' no existe en el catálogo ESTADO_MUESTRA.`);
    await keaService.updateSolicitudMuestraInKea(keaRecordId, { ESTADO: estado });
    solicitudesCache.ts = 0;
    // Refrescar el estado de las órdenes en las fichas de pacientes
    patientService.syncSampleStatusesWithKea(true).catch(() => {});
    return { keaRecordId, estado };
  },

  async getQpcrProfiles({ search, force } = {}) {
    const profiles = await qpcrService.getAllProfiles({ search, forceRefresh: force === 'true' || force === true });
    return profiles.map((p) => ({
      id: p.id,
      code: p.code,
      idPerfil: p.idPerfil || p.code,
      keaRecordId: p.keaRecordId || null,
      title: p.title || p.name,
      nombreCesar: p.nombreCesar || '',
      species: p.species,
      linea: p.linea || p.type || 'qPCR',
      ubicacion: p.ubicacion || '',
      price: p.price ?? p.basePrice ?? 0,
      priceFormatted: p.priceFormatted || '',
      precioFuente: p.precioFuente || '',
      segmentoCliente: p.segmentoCliente || '',
      vigenteDesde: p.vigenteDesde || '',
      vigenteHasta: p.vigenteHasta || '',
      matrix: p.matrix || p.sampleSummary || '',
      nAgentes: p.nAgentes || (Array.isArray(p.agents) ? p.agents.length : 0),
      agents: (p.agents || []).map((a) => (typeof a === 'string' ? a : a?.name || a?.nombre || '')).filter(Boolean),
      syndromes: p.syndromes || [],
      cultivoAsociado: p.cultivoAsociado || '',
      estado: p.estado || 'activo',
      estadoRevision: p.estadoRevision || '',
      origen: p.origen || '',
      ecoEpidemiology: p.ecoEpidemiology || '',
      labFindings: p.labFindings || '',
    }));
  },
};

export default adminService;
