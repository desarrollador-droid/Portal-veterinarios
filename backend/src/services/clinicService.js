import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { INITIAL_CLINICS, ROLE_PRESETS } from '../models/clinicModel.js';
import { normalizePermissions, rolePermissions } from '../utils/permissions.js';
import { keaService, clinicToKeaVeterinariaFields, mergeKeaClinicIntoLocal } from './keaService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const CLINICS_CACHE_FILE = path.join(DATA_DIR, 'clinics_cache.json');

const saveClinicsToDisk = () => {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CLINICS_CACHE_FILE, JSON.stringify(clinics, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Storage] Error al guardar clínicas en disco:', err.message);
  }
};

const loadClinicsFromDisk = () => {
  try {
    if (fs.existsSync(CLINICS_CACHE_FILE)) {
      const data = fs.readFileSync(CLINICS_CACHE_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[Storage] Error al leer clínicas desde disco:', err.message);
  }
  return [...INITIAL_CLINICS];
};

function cleanNumber(val) {
  if (!val) return '';
  return String(val).replace(/[^0-9]/g, '').trim();
}

/**
 * Pone o quita la etiqueta [PENDIENTE] de OBSERVACIONES. Se guarda en Kea (como [PWD:]) para que
 * la marca de "asociado sin permisos" sobreviva a la sincronización con Kea.
 */
function withPendingTag(observaciones, pending) {
  const clean = String(observaciones || '').replace(/\s*\[PENDIENTE\]\s*/gi, ' ').trim();
  return pending ? (clean ? `${clean} [PENDIENTE]` : '[PENDIENTE]') : clean;
}

/**
 * Compara dos NIT ignorando puntos, guiones y el dígito de verificación opcional
 * (900845129 y 900.845.129-1 se consideran el mismo NIT).
 */
function nitMatches(a, b) {
  const x = cleanNumber(a);
  const y = cleanNumber(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length === y.length + 1 && x.startsWith(y)) return true;
  if (y.length === x.length + 1 && y.startsWith(x)) return true;
  return false;
}

/**
 * Un médico pertenece a una veterinaria solo si su NIT de veterinaria coincide con el de la clínica.
 * Los médicos traídos de Kea sin NIT no se asocian a ninguna clínica; los registros locales sin NIT
 * (creados en la propia clínica o de demostración) se conservan.
 */
function vetBelongsToClinic(vet, clinic) {
  const vetNit = cleanNumber(vet?.veterinariaNit || vet?.clinicNit);
  if (vetNit) return nitMatches(vetNit, clinic?.nit || clinic?.cedula);
  return !vet?.keaId;
}

function purgeForeignVets(clinic) {
  if (!clinic || !Array.isArray(clinic.veterinariosAsociados)) return 0;
  const before = clinic.veterinariosAsociados.length;
  clinic.veterinariosAsociados = clinic.veterinariosAsociados.filter((v) => vetBelongsToClinic(v, clinic));
  return before - clinic.veterinariosAsociados.length;
}

let clinics = loadClinicsFromDisk();

// Estado de la sincronización completa con Kea (para el panel de administración)
let fullSyncPromise = null;
let fullSyncState = { running: false, ok: null, finishedAt: null, error: '' };

/** Índice NIT/cédula y id de Kea → clínica local, para fusionar miles de registros sin recorrer la lista cada vez. */
function buildLocalIndex() {
  const byNit = new Map();
  const byKeaId = new Map();
  for (const c of clinics) {
    for (const n of [cleanNumber(c.nit), cleanNumber(c.cedula)]) {
      if (n && !byNit.has(n)) byNit.set(n, c);
    }
    if (c.keaRecordId != null && !byKeaId.has(String(c.keaRecordId))) byKeaId.set(String(c.keaRecordId), c);
  }
  // Un NIT con o sin dígito de verificación es el mismo NIT (ver nitMatches)
  const findByNit = (raw) => {
    const n = cleanNumber(raw);
    if (!n) return null;
    return byNit.get(n) || byNit.get(n.slice(0, -1)) || null;
  };
  const findByNitWithDv = (raw) => {
    const n = cleanNumber(raw);
    if (!n) return null;
    for (let d = 0; d <= 9; d += 1) {
      const hit = byNit.get(`${n}${d}`);
      if (hit) return hit;
    }
    return null;
  };
  const register = (c) => {
    for (const n of [cleanNumber(c.nit), cleanNumber(c.cedula)]) if (n && !byNit.has(n)) byNit.set(n, c);
  };
  return {
    /**
     * El NIT es la llave: el id de fila de Kea puede cambiar (filas editadas o reimportadas), así que
     * solo se usa para una clínica local que no tiene NIT ni cédula.
     */
    find(kc) {
      const n = cleanNumber(kc.nit);
      const byN = n ? byNit.get(n) : null;
      if (byN) return byN;
      const byId = kc.keaRecordId != null ? byKeaId.get(String(kc.keaRecordId)) : null;
      return byId && !cleanNumber(byId.nit) && !cleanNumber(byId.cedula) ? byId : null;
    },
    findByNit: (raw) => findByNit(raw) || findByNitWithDv(raw),
    register,
  };
}

// Campos que vienen de la fila de Kea (ver mapKeaRecordToClinic)
const KEA_SOURCED_FIELDS = [
  'directorMedico', 'administrativa', 'correos', 'contrasena', 'password', 'estado', 'estadoCartera',
  'tipoPago', 'observaciones', 'capacitacionOSD', 'capacitacionQpcr', 'cantidadVeterinarios',
  'cuentaConEspecialistas', 'especialidad', 'especialistas', 'frecuenciaPcrMensual', 'medioConocisteOSD',
];

/**
 * La clínica local estaba ligada a otra fila de Kea: todo lo que viene de Kea se toma de la fila actual
 * (aunque venga vacío), para no arrastrar datos de la fila anterior. Lo propio del portal se conserva.
 */
function rebaseOnKeaRecord(local, kc) {
  const base = { ...local };
  for (const k of KEA_SOURCED_FIELDS) {
    if (kc[k] !== undefined) base[k] = Array.isArray(kc[k]) ? [...kc[k]] : (kc[k] && typeof kc[k] === 'object' ? { ...kc[k] } : kc[k]);
  }
  const keaName = kc.nombreVeterinaria || kc.nombreMedico || '';
  if ((local.type || kc.type) === 'independiente') base.nombreMedico = keaName; else base.nombreVeterinaria = keaName;
  base.recoleccion = {
    ...(local.recoleccion || {}),
    ciudad: kc.recoleccion?.ciudad || '',
    direccionFisica: kc.recoleccion?.direccionFisica || '',
  };
  base.keaRecordId = kc.keaRecordId;
  return base;
}

/** Id libre para una clínica nueva cuyo id de Kea ya usa otra clínica local. */
function uniqueClinicId(baseId, nit, usedIds) {
  if (!usedIds.has(baseId)) return baseId;
  let candidate = `${baseId}-${cleanNumber(nit) || 'n'}`;
  for (let k = 2; usedIds.has(candidate); k += 1) candidate = `${baseId}-${cleanNumber(nit) || 'n'}-${k}`;
  return candidate;
}

/**
 * Fusiona en el caché local las veterinarias (y, si llegan, los médicos) leídos de Kea y guarda en disco.
 * Solo los datos que Kea sí tiene reemplazan los locales; sedes, médicos, permisos y controles del admin se conservan.
 * Con `complete` (se leyó toda la tabla) además se desvinculan las clínicas locales cuyo NIT ya no está en Kea
 * y que seguían apuntando a una fila que ahora es de otro NIT.
 */
function applyKeaSync(keaClinics = [], keaVets = null, { complete = false } = {}) {
  // Ids duplicados (de sincronizaciones anteriores): la primera clínica conserva el suyo
  const usedIds = new Set();
  let reIds = 0;
  for (const c of clinics) {
    if (usedIds.has(c.id)) {
      c.id = uniqueClinicId(c.id, c.nit || c.cedula, usedIds);
      reIds += 1;
    }
    usedIds.add(c.id);
  }

  const index = buildLocalIndex();
  let added = 0;
  let updated = 0;
  let rebased = 0;

  for (const kc of keaClinics) {
    const existing = index.find(kc);
    if (existing) {
      const otherRow = existing.keaRecordId != null && kc.keaRecordId != null
        && String(existing.keaRecordId) !== String(kc.keaRecordId);
      const merged = mergeKeaClinicIntoLocal(otherRow ? rebaseOnKeaRecord(existing, kc) : existing, kc);
      if (otherRow) rebased += 1;
      const idx = clinics.indexOf(existing);
      if (idx !== -1) clinics[idx] = merged;
      index.register(merged);
      updated += 1;
    } else {
      const fresh = { ...kc, id: uniqueClinicId(kc.id, kc.nit, usedIds) };
      usedIds.add(fresh.id);
      clinics.push(fresh);
      index.register(fresh);
      added += 1;
    }
  }

  let orphaned = 0;
  if (complete) {
    const keaNits = new Set(keaClinics.map((kc) => cleanNumber(kc.nit)).filter(Boolean));
    const keaNitById = new Map(keaClinics.map((kc) => [String(kc.keaRecordId), cleanNumber(kc.nit)]));
    for (const c of clinics) {
      if (c.keaRecordId == null) continue;
      const own = cleanNumber(c.nit || c.cedula);
      const rowNit = keaNitById.get(String(c.keaRecordId));
      if (own && rowNit && rowNit !== own && !keaNits.has(own)) {
        // Su fila de Kea ahora es de otra veterinaria: se desvincula y no conserva una contraseña ajena
        c.keaRecordId = null;
        c.keaHuerfana = true;
        c.contrasena = '';
        c.password = '';
        orphaned += 1;
      }
    }
    if (orphaned) console.warn(`[Kea DB] ${orphaned} veterinaria(s) del portal ya no tienen su NIT en Kea: se desvincularon (sin borrar).`);
  }
  if (reIds) console.warn(`[Kea DB] Se corrigieron ${reIds} id(s) de veterinaria repetidos.`);
  if (rebased) console.log(`[Kea DB] ${rebased} veterinaria(s) estaban ligadas a otra fila de Kea: se tomaron los datos de la fila correcta.`);

  if (Array.isArray(keaVets)) {
    const vetIndex = buildLocalIndex();
    for (const kv of keaVets) {
      // Solo se asocia a la veterinaria cuyo NIT coincide; sin NIT o sin coincidencia no se asigna a ninguna
      const targetClinic = vetIndex.findByNit(kv.veterinariaNit);
      if (!targetClinic) continue;
      if (!Array.isArray(targetClinic.veterinariosAsociados)) targetClinic.veterinariosAsociados = [];
      const list = targetClinic.veterinariosAsociados;
      const existingVetIdx = list.findIndex(
        (v) => (v.keaId && v.keaId === kv.keaId) ||
               (v.tarjetaProfesional && v.tarjetaProfesional === kv.tarjetaProfesional) ||
               (cleanNumber(v.cedula) && cleanNumber(v.cedula) === cleanNumber(kv.cedula))
      );
      if (existingVetIdx !== -1) {
        const prev = list[existingVetIdx];
        list[existingVetIdx] = {
          ...prev,
          ...kv,
          password: kv.password || prev.password,
          contrasena: kv.contrasena || prev.contrasena,
          permisos: prev.permisos || kv.permisos,
        };
      } else {
        list.push(kv);
      }
    }
  }

  // Los controles definidos por el administrador de plataforma prevalecen sobre la sincronización
  clinics.forEach((c) => {
    if (c.adminControl?.estado) c.estado = c.adminControl.estado;
    purgeForeignVets(c);
  });

  saveClinicsToDisk();
  return { added, updated, rebased, orphaned, reIds };
}

{
  const removed = clinics.reduce((sum, c) => sum + purgeForeignVets(c), 0);
  if (removed > 0) {
    console.log(`[Storage] Se desvincularon ${removed} médico(s) asociados a una veterinaria con NIT distinto.`);
    saveClinicsToDisk();
  }
}

export const clinicService = {
  /**
   * Obtiene la lista completa de veterinarias y médicos independientes registrados
   */
  getAll({ search = '', type = 'all', status = 'all' } = {}) {
    let result = [...clinics];

    if (type === 'laboratorio_aliado') {
      result = result.filter((c) => c.tipoCliente === 'laboratorio_aliado');
    } else if (type === 'veterinaria') {
      // Las veterinarias sin los laboratorios aliados (que comparten type 'veterinaria')
      result = result.filter((c) => c.type === 'veterinaria' && c.tipoCliente !== 'laboratorio_aliado');
    } else if (type !== 'all') {
      result = result.filter((c) => c.type === type);
    }

    if (status !== 'all') {
      result = result.filter((c) => c.estado === status);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((c) => {
        return (
          (c.nombreVeterinaria && c.nombreVeterinaria.toLowerCase().includes(q)) ||
          (c.nombreMedico && c.nombreMedico.toLowerCase().includes(q)) ||
          (c.nit && c.nit.includes(q)) ||
          (c.cedula && c.cedula.includes(q)) ||
          (c.tarjetaProfesional && c.tarjetaProfesional.toLowerCase().includes(q)) ||
          (c.recoleccion?.ciudad && c.recoleccion.ciudad.toLowerCase().includes(q)) ||
          (c.recoleccion?.direccionFisica && c.recoleccion.direccionFisica.toLowerCase().includes(q)) ||
          (c.directorMedico?.nombre && c.directorMedico.nombre.toLowerCase().includes(q)) ||
          (c.correos?.facturacion && c.correos.facturacion.toLowerCase().includes(q)) ||
          (c.correos?.resultados && c.correos.resultados.toLowerCase().includes(q)) ||
          (c.sedes && c.sedes.some((s) => s.nombreSede.toLowerCase().includes(q) || s.direccionFisica.toLowerCase().includes(q))) ||
          (c.veterinariosAsociados && c.veterinariosAsociados.some((v) => v.nombre.toLowerCase().includes(q) || v.tarjetaProfesional.toLowerCase().includes(q)))
        );
      });
    }

    return result;
  },

  /**
   * Obtiene una clínica o médico por ID
   */
  getById(id) {
    return clinics.find((c) => c.id === id) || null;
  },

  /**
   * Código aleatorio del QR de pre-registro de tutores de una veterinaria.
   * Se crea la primera vez; con regenerate el anterior deja de funcionar.
   */
  getIntakeCode(clinicId, { regenerate = false } = {}) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');
    if (!clinic.intakeCode || regenerate) {
      let code;
      do {
        code = crypto.randomBytes(9).toString('base64url');
      } while (clinics.some((c) => c.intakeCode === code));
      clinic.intakeCode = code;
      clinic.intakeCodeUpdatedAt = new Date().toISOString();
      saveClinicsToDisk();
    }
    return { code: clinic.intakeCode, updatedAt: clinic.intakeCodeUpdatedAt || null };
  },

  /** Veterinaria cuyo NIT o cédula coincide (ignorando puntos, guiones y dígito de verificación) */
  findByNit(nit) {
    const clean = cleanNumber(nit);
    if (!clean) return null;
    return clinics.find((c) => cleanNumber(c.nit) === clean || cleanNumber(c.cedula) === clean)
      || clinics.find((c) => nitMatches(c.nit, clean) || nitMatches(c.cedula, clean))
      || null;
  },

  /** Veterinaria dueña de un código de pre-registro (o null si no existe o fue regenerado) */
  findByIntakeCode(code) {
    const clean = String(code || '').trim();
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(clean)) return null;
    return clinics.find((c) => c.intakeCode === clean) || null;
  },

  /**
   * Persiste en disco el estado actual de las clínicas (tras mutaciones directas)
   */
  persist() {
    saveClinicsToDisk();
  },

  /**
   * Aplica campos administrativos (estado, acceso, módulos, cartera, contraseña) sin pasar
   * por la normalización de `update`, que reescribe campos según el tipo de cliente.
   */
  applyAdminFields(id, fields = {}) {
    const idx = clinics.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error(`Veterinaria con ID '${id}' no encontrada`);
    clinics[idx] = { ...clinics[idx], ...fields, updatedAt: new Date().toISOString() };
    saveClinicsToDisk();
    return clinics[idx];
  },

  /**
   * Obtiene la clínica o médico marcado como actualmente activo en la sesión
   */
  getActiveClinic({ clinicId, nit } = {}) {
    const cleanNit = nit ? cleanNumber(nit) : '';
    if (clinicId) {
      const found = clinics.find((c) => c.id === clinicId);
      if (found) return found;
    }
    if (cleanNit) {
      const found = clinics.find((c) => {
        const cNit = cleanNumber(c.nit);
        const cCed = cleanNumber(c.cedula);
        return (cNit && cNit === cleanNit) || (cCed && cCed === cleanNit);
      });
      if (found) return found;
    }
    const active = clinics.find((c) => c.esClinicaActiva);
    return active || clinics[0] || null;
  },

  /**
   * Establece una clínica como activa para la sesión de trabajo actual
   */
  setActiveClinic(id) {
    const target = clinics.find((c) => c.id === id);
    if (!target) {
      throw new Error(`Veterinaria con ID '${id}' no encontrada`);
    }

    clinics = clinics.map((c) => ({
      ...c,
      esClinicaActiva: c.id === id,
    }));
    saveClinicsToDisk();

    return clinics.find((c) => c.id === id);
  },

  /**
   * Registra una nueva veterinaria o médico independiente (en Kea Tools DB y local)
   */
  async create(data) {
    const type = data.type === 'independiente' ? 'independiente' : 'veterinaria';
    const nombreEntidad = (data.nombreVeterinaria || data.nombreEmpresa || data.nombreMedico || '').trim();
    const nitOrCedula = (data.nit || data.cedula || '').trim();

    const directorNombre = (data.directorMedico?.nombre || data.nombreDirectorMedico || '').trim();
    const directorTelefono = (data.directorMedico?.telefono || data.telefonoDirectorMedico || '').trim();
    const adminNombre = (data.administrativa?.nombreResponsable || data.nombreResponsablePagos || '').trim();
    const adminTelefono = (data.administrativa?.telefonoPagos || data.telefonoPagos || '').trim();
    const ciudad = (data.recoleccion?.ciudad || data.ciudad || '').trim();
    const direccion = (data.recoleccion?.direccionFisica || data.direccionFisica || '').trim();
    const correoFact = (data.correos?.facturacion || data.correoFacturacion || '').trim().toLowerCase();
    const correoRes = (data.correos?.resultados || correoFact).trim().toLowerCase();
    const rutNum = (data.documentos?.rutNumero || data.rutNumero || nitOrCedula).trim();

    // Validaciones según modalidad
    if (type === 'veterinaria') {
      if (!nombreEntidad) {
        throw new Error('El nombre de la empresa o clínica veterinaria es obligatorio');
      }
      if (!nitOrCedula) {
        throw new Error('El NIT o Cédula de la empresa solicitante es obligatorio');
      }
      if (!directorNombre) {
        throw new Error('El nombre del director médico / responsable del área médica es obligatorio');
      }
      if (!directorTelefono) {
        throw new Error('El teléfono del director médico es obligatorio');
      }
    } else {
      if (!nombreEntidad) {
        throw new Error('El nombre completo del médico veterinario es obligatorio');
      }
      if (!nitOrCedula) {
        throw new Error('La cédula del médico veterinario es obligatoria (sin puntos ni guiones)');
      }
    }

    // Validaciones comunes obligatorias
    if (!adminNombre) {
      throw new Error('El nombre del responsable del área administrativa o de facturación es obligatorio');
    }
    if (!adminTelefono) {
      throw new Error('El teléfono del responsable de pagos es obligatorio');
    }
    if (!ciudad) {
      throw new Error('La ciudad de recolección es obligatoria');
    }
    if (!direccion) {
      throw new Error('La dirección física de recolección es obligatoria');
    }
    if (!correoFact) {
      throw new Error('El correo electrónico para facturación es obligatorio');
    }
    if (!rutNum) {
      throw new Error('El número de RUT o Cédula es obligatorio');
    }

    const id = `${type}-${Date.now().toString().slice(-6)}`;
    const now = new Date().toISOString();

    // Sede principal inicial derivada de la dirección principal
    const initialSedes = Array.isArray(data.sedes) && data.sedes.length > 0 ? data.sedes : [
      {
        id: `sede-${Date.now().toString().slice(-4)}`,
        nombreSede: type === 'veterinaria'
          ? (nombreEntidad ? `${nombreEntidad} - Sede Principal` : 'Sede Principal')
          : 'Consultorio Particular',
        esPrincipal: true,
        consecutivoNit: type === 'veterinaria' ? 1 : null,
        codigoSedeNit: type === 'veterinaria' ? '#nit-1' : '',
        tipoPunto: type === 'veterinaria' ? 'sede_principal' : 'consultorio_independiente',
        departamento: data.recoleccion?.departamento?.trim() || 'Colombia',
        ciudad: ciudad,
        direccionFisica: direccion,
        detallesAdicionales: data.recoleccion?.detallesAdicionales?.trim() || '',
        telefonoContacto: type === 'veterinaria' ? directorTelefono : adminTelefono,
        responsableSede: type === 'veterinaria' ? directorNombre : nombreEntidad,
        indicacionesRuta: data.recoleccion?.indicacionesRuta?.trim() || 'Donde el repartidor recogerá las muestras',
        correoResultadosSede: correoRes,
      },
    ];

    // Veterinarios asociados iniciales:
    // Una clínica nueva inicia con lista limpia [] de veterinarios hasta que vincule su propio equipo
    const initialVets = Array.isArray(data.veterinariosAsociados) && data.veterinariosAsociados.length > 0
      ? data.veterinariosAsociados
      : [];

    const contrasena = (data.contrasena || data.password || data.pin || '').trim();

    const newClinic = {
      id,
      type,
      esIndependiente: type === 'independiente',
      asociadoVeterinaria: null, // Profesional independiente: no se encuentra asociado a ninguna veterinaria
      asociacionClinica: type === 'independiente' ? 'Sin asociación a clínica (Profesional Autónomo)' : null,
      especialidad: type === 'independiente' ? (data.especialidad || 'Medicina General') : '',
      nit: cleanNumber(nitOrCedula),
      contrasena: contrasena,
      password: contrasena,
      nombreVeterinaria: type === 'veterinaria' ? nombreEntidad : '',
      tieneMultiplesSedes: Boolean(data.tieneMultiplesSedes ?? (initialSedes.length > 1)),
      directorMedico: {
        nombre: directorNombre,
        telefono: directorTelefono,
      },
      cedula: type === 'independiente' ? cleanNumber(nitOrCedula) : '',
      nombreMedico: type === 'independiente' ? nombreEntidad : '',
      tarjetaProfesional: type === 'independiente' ? (data.tarjetaProfesional || '').trim() : '',
      administrativa: {
        nombreResponsable: adminNombre,
        telefonoPagos: adminTelefono,
      },
      recoleccion: {
        departamento: data.recoleccion?.departamento?.trim() || 'Colombia',
        ciudad: ciudad,
        direccionFisica: direccion,
        detallesAdicionales: data.recoleccion?.detallesAdicionales?.trim() || '',
        indicacionesRuta: data.recoleccion?.indicacionesRuta?.trim() || 'Donde el repartidor recogerá las muestras',
      },
      sedes: initialSedes,
      veterinariosAsociados: initialVets,
      correos: {
        facturacion: correoFact,
        resultados: correoRes,
      },
      documentos: {
        rutNumero: cleanNumber(rutNum),
        rutArchivo: data.documentos?.rutArchivo || data.rutFileName || 'RUT_Cargado.pdf',
        tarjetaProfesionalArchivo: type === 'independiente' ? data.documentos?.tarjetaProfesionalArchivo || null : null,
      },
      // Campos de caracterización y bienvenida OSD
      capacitacionOSD: data.capacitacionOSD || '',
      capacitacionQpcr: data.capacitacionQpcr || '',
      capacitacionQpcrOtro: data.capacitacionQpcrOtro || '',
      cantidadVeterinarios: data.cantidadVeterinarios || '',
      cuentaConEspecialistas: data.cuentaConEspecialistas || '',
      especialistas: Array.isArray(data.especialistas) ? data.especialistas : [],
      frecuenciaPcrMensual: data.frecuenciaPcrMensual || '',
      medioConocisteOSD: data.medioConocisteOSD || '',
      observaciones: data.observaciones || '',
      terminosAceptados: data.terminosAceptados ?? true,
      fechaAceptacionTerminos: now,
      estado: data.estado || 'activo',
      esClinicaActiva: Boolean(data.esClinicaActiva),
      totalMuestrasHistoricas: 0,
      createdAt: now,
      updatedAt: now,
    };

    // Persistir directamente en la tabla VETERINARIA de Kea Tools DB
    try {
      const keaCreated = await keaService.createVeterinariaInKea({
        ...data,
        type,
        nit: nitOrCedula,
        nombreEmpresa: nombreEntidad,
        contrasena: contrasena,
        correoFacturacion: correoFact,
        ciudad: ciudad,
        direccionFisica: direccion,
        nombreDirectorMedico: directorNombre,
        telefonoDirectorMedico: directorTelefono,
        telefonoPagos: adminTelefono,
      });
      if (keaCreated) {
        newClinic.keaRecordId = keaCreated.keaRecordId || keaCreated.id;
        newClinic.id = `kea-vet-${keaCreated.keaRecordId || keaCreated.id}`;
        console.log(`[Kea DB] Cliente/Veterinaria guardado con éxito en Kea Tools DB con ID: ${newClinic.id}`);
      }
    } catch (keaErr) {
      console.warn(`[Kea DB] No se pudo guardar en Kea Tools DB (${keaErr.message}). Continuando con guardado local.`);
    }

    if (newClinic.esClinicaActiva) {
      clinics = clinics.map((c) => ({ ...c, esClinicaActiva: false }));
    }

    clinics.unshift(newClinic);
    saveClinicsToDisk();
    return newClinic;
  },

  /**
   * Sincroniza la lista de veterinarias y clientes desde la tabla VETERINARIA de Kea Tools DB
   * Trae los registros más recientes del final de la tabla y los iniciales
   */
  async syncFromKea() {
    try {
      const res = await keaService.fetchVeterinariasFromKea({ limit: 100, latestFirst: true });
      if (res && Array.isArray(res.clinics)) {
        let vets = null;
        try {
          const vetsRes = await keaService.fetchAllVeterinariosFromKea();
          vets = Array.isArray(vetsRes?.veterinarians) ? vetsRes.veterinarians : null;
        } catch (vetErr) {
          console.warn('[Kea DB] No se pudieron sincronizar médicos veterinarios desde Kea:', vetErr.message);
        }
        const { added } = applyKeaSync(res.clinics, vets);
        return {
          success: true,
          syncedCount: res.clinics.length,
          added,
          total: res.total,
          clinics,
        };
      }
    } catch (err) {
      console.warn('[Kea DB] Error al sincronizar veterinarias desde Kea:', err.message);
      return { success: false, message: err.message, clinics };
    }
    return { success: true, syncedCount: 0, clinics };
  },

  /**
   * Sincronización COMPLETA: recorre toda la tabla VETERINARIA y toda la tabla VETERINARIO de Kea.
   * Si ya hay una en curso, devuelve esa misma (no se lanzan dos a la vez).
   */
  syncAllFromKea({ reason = 'manual' } = {}) {
    if (fullSyncPromise) return fullSyncPromise;
    const startedAt = new Date();
    fullSyncState = { ...fullSyncState, running: true, startedAt: startedAt.toISOString(), reason };
    fullSyncPromise = (async () => {
      try {
        const res = await keaService.fetchAllVeterinariasFromKea();
        let vets = null;
        let vetsError = '';
        try {
          vets = (await keaService.fetchAllVeterinariosFromKea()).veterinarians;
        } catch (vetErr) {
          vetsError = vetErr.message;
          console.warn('[Kea DB] Sincronización completa: no se pudieron leer los médicos:', vetErr.message);
        }
        const { added, updated, rebased, orphaned, reIds } = applyKeaSync(res.clinics, vets, { complete: true });
        fullSyncState = {
          running: false,
          ok: true,
          reason,
          startedAt: startedAt.toISOString(),
          finishedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAt.getTime(),
          keaTotal: res.total,
          read: res.clinics.length,
          added,
          updated,
          rebased,
          orphaned,
          reIds,
          vets: vets ? vets.length : null,
          localTotal: clinics.length,
          error: vetsError ? `Médicos: ${vetsError}` : '',
        };
        console.log(`[Kea DB] Sincronización completa (${reason}): ${res.clinics.length} veterinarias leídas, ${added} nuevas, ${clinics.length} en el portal (${Math.round(fullSyncState.durationMs / 1000)} s).`);
        return { success: true, ...fullSyncState };
      } catch (err) {
        fullSyncState = {
          ...fullSyncState,
          running: false,
          ok: false,
          reason,
          finishedAt: new Date().toISOString(),
          error: err.message,
        };
        console.warn(`[Kea DB] Error en la sincronización completa (${reason}):`, err.message);
        return { success: false, message: err.message, ...fullSyncState };
      } finally {
        fullSyncPromise = null;
      }
    })();
    return fullSyncPromise;
  },

  /**
   * Borra del portal las veterinarias huérfanas (su NIT ya no existe en Kea) que no tienen médicos
   * asociados ni pacientes. `hasPatients(clinic)` lo decide quien llama (evita depender de pacientes aquí).
   */
  removeKeaOrphans({ hasPatients = () => false } = {}) {
    const removed = [];
    const kept = [];
    clinics = clinics.filter((c) => {
      if (!c.keaHuerfana) return true;
      const blocked = (c.veterinariosAsociados || []).length > 0 || hasPatients(c);
      if (blocked) { kept.push({ id: c.id, nit: c.nit || c.cedula }); return true; }
      removed.push({ id: c.id, nit: c.nit || c.cedula, nombre: c.nombreVeterinaria || c.nombreMedico || '' });
      return false;
    });
    if (removed.length) {
      saveClinicsToDisk();
      console.log(`[Kea DB] Se borraron ${removed.length} veterinaria(s) huérfana(s) del portal.`);
    }
    return { removed, kept, localTotal: clinics.length };
  },

  getSyncStatus() {
    return { ...fullSyncState, localTotal: clinics.length };
  },

  /**
   * Repite la sincronización completa cada `minutes` minutos (la primera, a los pocos segundos del arranque).
   */
  startFullSyncSchedule(minutes = 30, { initialDelayMs = 20000 } = {}) {
    const ms = Math.max(5, Number(minutes) || 30) * 60 * 1000;
    // La primera espera unos segundos para no coincidir con la sincronización de pacientes del arranque
    // (Kea limita las peticiones por minuto)
    const first = setTimeout(() => this.syncAllFromKea({ reason: 'arranque' }), initialDelayMs);
    first.unref?.();
    const timer = setInterval(() => this.syncAllFromKea({ reason: 'programada' }), ms);
    timer.unref?.();
    return timer;
  },

  /**
   * Actualiza el perfil de una veterinaria o médico independiente existente
   */
  async update(id, updates) {
    const idx = clinics.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error(`Veterinaria con ID '${id}' no encontrada`);
    }

    const current = clinics[idx];
    const type = current.type || updates.type;
    const now = new Date().toISOString();

    // El NIT / cédula es la llave que relaciona la cuenta con médicos, pacientes y solicitudes en Kea
    const currentId = cleanNumber(current.nit || current.cedula);
    const requestedId = cleanNumber(type === 'veterinaria' ? updates.nit : updates.cedula);
    if (current.keaRecordId && requestedId && currentId && !nitMatches(requestedId, currentId)) {
      const err = new Error('El NIT o cédula no se puede cambiar desde el portal. Comunícate con On Site Diagnostic si necesitas corregirlo.');
      err.status = 400;
      throw err;
    }

    const updated = {
      ...current,
      type,
      nit: type === 'veterinaria' ? cleanNumber(updates.nit ?? current.nit) : '',
      nombreVeterinaria: type === 'veterinaria' ? (updates.nombreVeterinaria ?? current.nombreVeterinaria) : '',
      tieneMultiplesSedes: updates.tieneMultiplesSedes !== undefined ? updates.tieneMultiplesSedes : current.tieneMultiplesSedes,
      directorMedico: {
        nombre: type === 'veterinaria' ? (updates.directorMedico?.nombre ?? current.directorMedico?.nombre ?? '') : '',
        telefono: type === 'veterinaria' ? (updates.directorMedico?.telefono ?? current.directorMedico?.telefono ?? '') : '',
      },
      cedula: type === 'independiente' ? cleanNumber(updates.cedula ?? current.cedula) : (current.cedula || ''),
      nombreMedico: type === 'independiente' ? (updates.nombreMedico ?? current.nombreMedico) : '',
      tarjetaProfesional: type === 'independiente' ? (updates.tarjetaProfesional ?? current.tarjetaProfesional) : '',
      administrativa: {
        nombreResponsable: updates.administrativa?.nombreResponsable ?? current.administrativa?.nombreResponsable ?? '',
        telefonoPagos: updates.administrativa?.telefonoPagos ?? current.administrativa?.telefonoPagos ?? '',
      },
      recoleccion: {
        departamento: updates.recoleccion?.departamento ?? current.recoleccion?.departamento ?? '',
        ciudad: updates.recoleccion?.ciudad ?? current.recoleccion?.ciudad ?? '',
        direccionFisica: updates.recoleccion?.direccionFisica ?? current.recoleccion?.direccionFisica ?? '',
        detallesAdicionales: updates.recoleccion?.detallesAdicionales ?? current.recoleccion?.detallesAdicionales ?? '',
        indicacionesRuta: updates.recoleccion?.indicacionesRuta ?? current.recoleccion?.indicacionesRuta ?? 'Donde el repartidor recogerá las muestras',
      },
      sedes: updates.sedes || current.sedes || [],
      veterinariosAsociados: updates.veterinariosAsociados || current.veterinariosAsociados || [],
      correos: {
        facturacion: (updates.correos?.facturacion ?? current.correos?.facturacion ?? '').toLowerCase(),
        resultados: (updates.correos?.resultados ?? current.correos?.resultados ?? '').toLowerCase(),
      },
      documentos: {
        rutNumero: cleanNumber(updates.documentos?.rutNumero ?? current.documentos?.rutNumero),
        rutArchivo: updates.documentos?.rutArchivo ?? current.documentos?.rutArchivo,
        tarjetaProfesionalArchivo: updates.documentos?.tarjetaProfesionalArchivo ?? current.documentos?.tarjetaProfesionalArchivo,
      },
      estado: updates.estado ?? current.estado,
      updatedAt: now,
    };

    // Guardar primero en Kea Tools (VETERINARIA): si falla, no se reporta como guardado
    if (current.keaRecordId) {
      try {
        await keaService.updateVeterinariaInKea(current.keaRecordId, clinicToKeaVeterinariaFields(updated));
      } catch (err) {
        console.warn('[Kea DB] No se pudo actualizar la veterinaria en Kea:', err.message);
        const e = new Error(`No se pudieron guardar los cambios en la base de datos (${err.message}). Intenta de nuevo.`);
        e.status = 502;
        throw e;
      }
    }

    if (updates.esClinicaActiva) {
      clinics = clinics.map((c) => ({ ...c, esClinicaActiva: c.id === id }));
      updated.esClinicaActiva = true;
    }

    clinics[idx] = updated;
    saveClinicsToDisk();
    return updated;
  },

  /**
   * Agrega una nueva sede a la clínica
   */
  addSede(clinicId, sedeData) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    if (!sedeData.nombreSede?.trim()) throw new Error('El nombre de la sede es obligatorio');
    if (!sedeData.direccionFisica?.trim()) throw new Error('La dirección física de la sede es obligatoria');
    if (!sedeData.ciudad?.trim()) throw new Error('La ciudad de la sede es obligatoria');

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

    const newSede = {
      id: `sede-${Date.now().toString().slice(-6)}`,
      nombreSede: sedeData.nombreSede.trim(),
      esPrincipal: Boolean(sedeData.esPrincipal),
      consecutivoNit: consecutivo,
      codigoSedeNit: codigoSedeNit,
      tipoPunto: clinic.type === 'independiente' ? 'consultorio_independiente' : 'sede_sucursal',
      departamento: sedeData.departamento?.trim() || clinic.recoleccion?.departamento || 'Bogotá',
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

    return clinic;
  },

  /**
   * Actualiza una sede existente
   */
  updateSede(clinicId, sedeId, sedeData) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const idx = (clinic.sedes || []).findIndex((s) => s.id === sedeId);
    if (idx === -1) throw new Error('Sede no encontrada');

    const prevSede = clinic.sedes[idx];
    let consecutivo = prevSede.consecutivoNit;
    let codigoSedeNit = prevSede.codigoSedeNit;

    if (clinic.type === 'veterinaria') {
      if (sedeData.consecutivoNit !== undefined && sedeData.consecutivoNit !== null && sedeData.consecutivoNit !== '') {
        consecutivo = Number(sedeData.consecutivoNit);
        codigoSedeNit = `#nit-${consecutivo}`;
      } else if (!consecutivo) {
        consecutivo = idx + 1;
        codigoSedeNit = `#nit-${consecutivo}`;
      }
    }

    const updatedSede = {
      ...prevSede,
      ...sedeData,
      departamento: sedeData.departamento !== undefined ? sedeData.departamento.trim() : (prevSede.departamento || clinic.recoleccion?.departamento || 'Bogotá'),
      consecutivoNit: consecutivo,
      codigoSedeNit: codigoSedeNit,
    };

    if (updatedSede.esPrincipal) {
      clinic.sedes.forEach((s) => (s.esPrincipal = false));
      clinic.recoleccion.departamento = updatedSede.departamento;
      clinic.recoleccion.ciudad = updatedSede.ciudad;
      clinic.recoleccion.direccionFisica = updatedSede.direccionFisica;
    }

    clinic.sedes[idx] = updatedSede;
    clinic.updatedAt = new Date().toISOString();
    return clinic;
  },

  /**
   * Elimina una sede
   */
  deleteSede(clinicId, sedeId) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    clinic.sedes = (clinic.sedes || []).filter((s) => s.id !== sedeId);
    if (clinic.sedes.length > 0 && !clinic.sedes.some((s) => s.esPrincipal)) {
      clinic.sedes[0].esPrincipal = true;
    }
    clinic.tieneMultiplesSedes = clinic.sedes.length > 1;
    clinic.updatedAt = new Date().toISOString();
    return clinic;
  },

  /**
   * Sincroniza médicos veterinarios asociados específicamente a una clínica desde Kea Tools DB
   */
  async syncVeterinariansForClinic(clinicId) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const clinicNit = cleanNumber(clinic.nit || clinic.cedula);
    if (!clinicNit) return { success: true, veterinarians: clinic.veterinariosAsociados || [], clinic };

    try {
      const res = { veterinarians: await keaService.fetchVeterinariosByClinicNit(clinicNit) };
      if (res?.veterinarians) {
        if (!Array.isArray(clinic.veterinariosAsociados)) {
          clinic.veterinariosAsociados = [];
        }
        res.veterinarians.forEach((kv) => {
          const existingIdx = clinic.veterinariosAsociados.findIndex(
            (v) => (v.keaId && v.keaId === kv.keaId) || (v.tarjetaProfesional && v.tarjetaProfesional === kv.tarjetaProfesional)
          );
          if (existingIdx !== -1) {
            clinic.veterinariosAsociados[existingIdx] = {
              ...clinic.veterinariosAsociados[existingIdx],
              ...kv,
              password: kv.password || clinic.veterinariosAsociados[existingIdx].password,
              contrasena: kv.contrasena || clinic.veterinariosAsociados[existingIdx].contrasena,
              permisos: clinic.veterinariosAsociados[existingIdx].permisos || kv.permisos,
            };
          } else {
            clinic.veterinariosAsociados.push(kv);
          }
        });
      }
    } catch (err) {
      console.warn('[Kea DB] Error al sincronizar veterinarios de la clínica:', err.message);
    }
    purgeForeignVets(clinic);
    saveClinicsToDisk();

    return {
      success: true,
      veterinarians: clinic.veterinariosAsociados,
      clinic,
    };
  },

  /**
   * Añade un nuevo veterinario asociado y lo persiste en la BD Kea Tools asociándolo al NIT de la clínica
   */
  async addVeterinarian(clinicId, vetData) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    if (!vetData.nombre?.trim()) throw new Error('El nombre completo del veterinario es obligatorio');
    if (!vetData.tarjetaProfesional?.trim()) throw new Error('El número de tarjeta profesional es obligatorio');

    const contrasena = String(vetData.password || vetData.contrasena || vetData.pin || '').trim();
    // Autorregistro como asociado: entra sin permisos hasta que la veterinaria se los asigne
    const accesoPendiente = Boolean(vetData.accesoPendiente);
    const initialObs = withPendingTag(String(vetData.observaciones || '').trim(), accesoPendiente);
    const obsWithPwd = contrasena
      ? (initialObs.includes('[PWD:') ? initialObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${contrasena}]`) : (initialObs ? `[PWD:${contrasena}] ${initialObs}` : `[PWD:${contrasena}]`))
      : initialObs;

    const newVet = {
      id: `vet-${Date.now().toString().slice(-6)}`,
      nombre: vetData.nombre.trim(),
      especialidad: vetData.especialidad?.trim() || 'Medicina General',
      tarjetaProfesional: vetData.tarjetaProfesional.trim(),
      cedula: (vetData.cedula || '').trim(),
      email: (vetData.email || '').trim(),
      telefono: (vetData.telefono || '').trim(),
      contrasena: contrasena,
      password: contrasena,
      observaciones: obsWithPwd,
      rol: vetData.rol || 'veterinario_planta',
      rolNombre: ROLE_PRESETS[vetData.rol]?.nombre || 'Veterinario de Planta',
      permisos: accesoPendiente ? {} : (normalizePermissions(vetData.permisos) || rolePermissions(vetData.rol)),
      accesoPendiente,
      fechaSolicitud: accesoPendiente ? (vetData.fechaSolicitud || new Date().toISOString()) : undefined,
      tipoAsignacion: vetData.tipoAsignacion || 'fija',
      sedesRotativas: vetData.sedesRotativas || [],
      diasRotacion: vetData.diasRotacion || '',
      ciudad: (vetData.ciudad || clinic.recoleccion?.ciudad || 'Medellín').trim(),
      sedeId: vetData.sedeId || (clinic.sedes?.[0]?.id || ''),
      sedeNombre: vetData.sedeNombre || (clinic.sedes?.[0]?.nombreSede || 'Sede Principal'),
      estado: vetData.estado || 'activo', // 'activo' | 'inactivo' | 'bloqueado'
      bloqueadoPorAdmin: vetData.estado === 'bloqueado',
      motivoBloqueo: vetData.estado === 'bloqueado' ? (vetData.motivoBloqueo || 'Bloqueado por el Administrador') : '',
      esDirector: Boolean(vetData.esDirector || vetData.rol === 'director_medico'),
      fechaVinculacion: new Date().toISOString().slice(0, 10),
      veterinariaNit: clinic.nit || clinic.cedula || '',
    };

    // Guardar directamente en la tabla VETERINARIO de Kea Tools DB
    try {
      const keaCreated = await keaService.createVeterinarioInKea(newVet, clinic.nit || clinic.cedula);
      if (keaCreated) {
        newVet.keaId = keaCreated.keaId;
        newVet.id = keaCreated.id;
        console.log(`[Kea DB] Médico veterinario asociado creado con éxito en Kea Tools DB: ${newVet.id} para clínica NIT ${clinic.nit}`);
      }
    } catch (keaErr) {
      console.warn(`[Kea DB] No se pudo guardar veterinario en Kea Tools DB (${keaErr.message}). Continuando con guardado local.`);
    }

    if (!clinic.veterinariosAsociados) clinic.veterinariosAsociados = [];
    clinic.veterinariosAsociados.push(newVet);
    clinic.updatedAt = new Date().toISOString();
    saveClinicsToDisk();

    return clinic;
  },

  /**
   * Actualiza datos de un veterinario asociado
   */
  async updateVeterinarian(clinicId, vetId, updates) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const idx = (clinic.veterinariosAsociados || []).findIndex((v) => v.id === vetId);
    if (idx === -1) throw new Error('Veterinario asociado no encontrado');

    const prevVet = clinic.veterinariosAsociados[idx];
    const newPassword = String(updates.password || updates.contrasena || updates.newPassword || '').trim();
    const updatedVet = {
      ...prevVet,
      ...updates,
    };
    if (updates.rol !== undefined) {
      if (!ROLE_PRESETS[updates.rol]) throw new Error('Rol no válido');
      updatedVet.rolNombre = ROLE_PRESETS[updates.rol].nombre;
      updatedVet.esDirector = updates.rol === 'director_medico';
    }
    if (updates.permisos !== undefined) {
      updatedVet.permisos = normalizePermissions(updates.permisos) || prevVet.permisos;
    }

    if (newPassword) {
      updatedVet.password = newPassword;
      updatedVet.contrasena = newPassword;
      const rawObs = String(updatedVet.observaciones || prevVet.observaciones || '').trim();
      if (rawObs.includes('[PWD:')) {
        updatedVet.observaciones = rawObs.replace(/\[PWD:[^\]]+\]/i, `[PWD:${newPassword}]`);
      } else {
        updatedVet.observaciones = rawObs ? `[PWD:${newPassword}] ${rawObs}` : `[PWD:${newPassword}]`;
      }
    }

    let targetKeaId = prevVet.keaId;
    if (!targetKeaId) {
      try {
        const vetsRes = await keaService.fetchAllVeterinariosFromKea();
        const list = vetsRes.veterinarians || [];
        const clean = (s) => String(s || '').replace(/[^0-9A-Za-z]/g, '').toLowerCase();
        const found = list.find((v) => {
          if (clean(v.tarjetaProfesional) && clean(v.tarjetaProfesional) === clean(prevVet.tarjetaProfesional)) return true;
          if (clean(v.cedula) && clean(v.cedula) === clean(prevVet.cedula)) return true;
          if (v.email && v.email.toLowerCase() === (prevVet.email || '').toLowerCase()) return true;
          return false;
        });
        if (found) targetKeaId = found.keaId;
      } catch (_) {}
    }

    if (targetKeaId) {
      try {
        await keaService.updateVeterinarioInKea(targetKeaId, {
          ...updates,
          password: newPassword || prevVet.password,
          contrasena: newPassword || prevVet.contrasena,
          observaciones: updatedVet.observaciones,
        });
        updatedVet.keaId = targetKeaId;
        console.log(`[Kea DB] Veterinario ${targetKeaId} actualizado con éxito en Kea Tools DB.`);
      } catch (keaErr) {
        console.warn(`[Kea DB] No se pudo actualizar veterinario en Kea (${keaErr.message}).`);
      }
    } else {
      try {
        const createdKea = await keaService.createVeterinarioInKea({
          ...updatedVet,
          password: newPassword || prevVet.password,
          contrasena: newPassword || prevVet.contrasena,
        }, clinic.nit || clinic.cedula);
        if (createdKea && createdKea.keaId) {
          updatedVet.keaId = createdKea.keaId;
          console.log(`[Kea DB] Veterinario creado en Kea Tools DB con ID ${createdKea.keaId}.`);
        }
      } catch (keaErr) {
        console.warn(`[Kea DB] No se pudo crear veterinario en Kea (${keaErr.message}).`);
      }
    }

    clinic.veterinariosAsociados[idx] = updatedVet;
    clinic.updatedAt = new Date().toISOString();
    saveClinicsToDisk();
    return clinic;
  },

  /**
   * Activa o desactiva el usuario de un veterinario asociado
   */
  toggleVeterinarianStatus(clinicId, vetId) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    vet.estado = vet.estado === 'activo' ? 'inactivo' : 'activo';
    clinic.updatedAt = new Date().toISOString();
    return { clinic, vet };
  },

  /**
   * Bloquea el acceso a un veterinario específico por parte del Admin Principal
   */
  blockVeterinarian(clinicId, vetId, { motivoBloqueo, bloqueadoPor } = {}) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    if (vet.esDirector) {
      throw new Error('No es posible bloquear al Director Médico / Administrador Principal');
    }

    vet.estado = 'bloqueado';
    vet.bloqueadoPorAdmin = true;
    vet.motivoBloqueo = motivoBloqueo?.trim() || 'Acceso suspendido temporalmente por el Administrador Principal de la Clínica';
    vet.fechaBloqueo = new Date().toISOString();
    vet.bloqueadoPor = bloqueadoPor?.trim() || 'Administrador de la clínica';
    vet.permisosPrevios = { ...(vet.permisos || {}) };
    vet.permisos = Object.keys(vet.permisos || {}).reduce((acc, k) => ({ ...acc, [k]: false }), {});

    clinic.updatedAt = new Date().toISOString();
    return { clinic, vet };
  },

  /**
   * Desbloquea y restablece el acceso a un veterinario
   */
  unblockVeterinarian(clinicId, vetId) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    vet.estado = 'activo';
    vet.bloqueadoPorAdmin = false;
    vet.motivoBloqueo = null;
    vet.fechaBloqueo = null;
    vet.bloqueadoPor = null;
    vet.permisos = normalizePermissions(vet.permisosPrevios) || rolePermissions(vet.rol);

    clinic.updatedAt = new Date().toISOString();
    return { clinic, vet };
  },

  /**
   * Actualiza la matriz granular de permisos y el rol de un veterinario
   */
  async updateVeterinarianPermissions(clinicId, vetId, { permisos, rol, aprobar } = {}) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    if (rol) {
      if (!ROLE_PRESETS[rol]) throw new Error('Rol no válido');
      const roleChanged = vet.rol !== rol;
      vet.rol = rol;
      vet.rolNombre = ROLE_PRESETS[rol].nombre;
      vet.esDirector = rol === 'director_medico';
      // Cambiar de rol sin enviar permisos aplica los permisos del nuevo rol
      if (roleChanged && !permisos) vet.permisos = rolePermissions(rol);
    }

    if (permisos && typeof permisos === 'object') {
      // Se guarda la matriz completa con los nombres actuales (los antiguos se descartan)
      const normalized = normalizePermissions(permisos);
      if (normalized) vet.permisos = normalized;
    }

    // Al asignar permisos a un asociado pendiente se le da acceso al portal
    let keaSync = null;
    const wasPending = vet.accesoPendiente === true;
    // Asignarle cualquier permiso a un asociado pendiente equivale a darle acceso,
    // venga o no la señal explícita "aprobar" (p. ej. si se editaron desde otra vista)
    const grantsSomething = Object.values(vet.permisos || {}).some(Boolean);
    if (wasPending && (aprobar || grantsSomething)) {
      vet.accesoPendiente = false;
      vet.estado = 'activo';
      vet.fechaAprobacion = new Date().toISOString();
      vet.observaciones = withPendingTag(vet.observaciones, false);
      if (vet.keaId) {
        try {
          await keaService.updateVeterinarioInKea(vet.keaId, {
            estado: 'activo',
            observaciones: vet.observaciones,
            password: vet.password,
            contrasena: vet.contrasena,
          });
          keaSync = { ok: true };
        } catch (err) {
          // Si Kea conserva la etiqueta, la próxima sincronización lo volvería a dejar pendiente
          console.warn(`[Kea DB] No se pudo quitar la marca de pendiente del veterinario ${vet.keaId}:`, err.message);
          keaSync = { ok: false, error: err.message };
        }
      }
    }

    clinic.updatedAt = new Date().toISOString();
    saveClinicsToDisk();
    return { clinic, vet, keaSync };
  },

  /**
   * Asigna sedes (fija, rotativa o todas las sedes) a un veterinario
   */
  assignVeterinarianSedes(clinicId, vetId, { tipoAsignacion, sedeId, sedeNombre, sedesRotativas, sedesRotativasNombres, diasRotacion } = {}) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    const vet = (clinic.veterinariosAsociados || []).find((v) => v.id === vetId);
    if (!vet) throw new Error('Veterinario asociado no encontrado');

    if (tipoAsignacion) vet.tipoAsignacion = tipoAsignacion;
    if (sedeId) vet.sedeId = sedeId;
    if (sedeNombre) vet.sedeNombre = sedeNombre;
    if (Array.isArray(sedesRotativas)) vet.sedesRotativas = sedesRotativas;
    if (Array.isArray(sedesRotativasNombres)) vet.sedesRotativasNombres = sedesRotativasNombres;
    if (diasRotacion !== undefined) vet.diasRotacion = diasRotacion;

    // Si la asignación es 'todas_las_sedes', habilitamos el permiso de multi-sede
    if (tipoAsignacion === 'todas_las_sedes') {
      if (!vet.permisos) vet.permisos = {};
      vet.permisos.accesoTodasLasSedes = true;
    }

    clinic.updatedAt = new Date().toISOString();
    return { clinic, vet };
  },

  /**
   * Persiste las clínicas y refleja el estado (activo / inactivo / bloqueado) de un veterinario
   * en la tabla VETERINARIO de Kea. Un fallo en Kea no revierte el cambio local.
   */
  async syncVeterinarianEstadoToKea(vet, estado) {
    saveClinicsToDisk();
    const idMatch = String(vet?.id || '').match(/^kea-mv-(\d+)$/);
    const keaId = vet?.keaId || (idMatch ? Number(idMatch[1]) : null);
    if (!keaId || !estado) return;
    try {
      await keaService.updateVeterinarioInKea(keaId, { estado });
    } catch (keaErr) {
      console.warn(`[Kea DB] No se pudo actualizar el estado del veterinario ${keaId} en Kea (${keaErr.message}).`);
    }
  },

  /**
   * Elimina un veterinario asociado
   */
  deleteVeterinarian(clinicId, vetId) {
    const clinic = this.getById(clinicId);
    if (!clinic) throw new Error('Veterinaria no encontrada');

    clinic.veterinariosAsociados = (clinic.veterinariosAsociados || []).filter((v) => v.id !== vetId);
    clinic.updatedAt = new Date().toISOString();
    return clinic;
  },

  /**
   * Elimina un registro de veterinaria
   */
  delete(id) {
    const idx = clinics.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error(`Veterinaria con ID '${id}' no encontrada`);
    }
    const wasActive = clinics[idx].esClinicaActiva;
    clinics.splice(idx, 1);

    if (wasActive && clinics.length > 0) {
      clinics[0].esClinicaActiva = true;
    }
    return true;
  },
};
