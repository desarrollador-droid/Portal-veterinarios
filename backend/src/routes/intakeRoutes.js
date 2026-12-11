// Pre-registro público de tutores (QR de cada veterinaria). No requiere sesión:
// el código aleatorio del QR identifica a la veterinaria y nunca se expone su NIT.
import { Router } from 'express';
import { clinicService } from '../services/clinicService.js';
import { patientService } from '../services/patientService.js';

const router = Router();

// ---------------------------------------------------------------------------
// Límite de solicitudes por IP (en memoria; suficiente para una sola instancia)
// ---------------------------------------------------------------------------
const buckets = new Map();
function rateLimit({ key, max, windowMs }) {
  return (req, res, next) => {
    const id = `${key}:${req.ip}`;
    const now = Date.now();
    const entry = buckets.get(id);
    if (!entry || now - entry.start > windowMs) {
      buckets.set(id, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      const wait = Math.ceil((entry.start + windowMs - now) / 60000);
      return res.status(429).json({
        success: false,
        message: `Se enviaron demasiados registros desde esta conexión. Intenta de nuevo en ${wait} minuto${wait === 1 ? '' : 's'}.`,
      });
    }
    return next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of buckets) if (now - entry.start > 60 * 60 * 1000) buckets.delete(id);
}, 10 * 60 * 1000).unref();

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------
const DOC_TYPES = ['C.C.', 'C.E.', 'Pasaporte', 'NIT', 'T.I.', 'P.P.T.'];
const SPECIES = ['Canino', 'Felino', 'Otro'];
const SEXES = ['Hembra', 'Macho'];

const text = (v, max) => String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

function validateIntake(body) {
  const errors = {};
  const d = {
    ownerFirstName: text(body.ownerFirstName, 60),
    ownerLastName: text(body.ownerLastName, 60),
    ownerDocumentType: text(body.ownerDocumentType, 12),
    ownerDocumentNumber: text(body.ownerDocumentNumber, 20).replace(/[^0-9A-Za-z]/g, ''),
    ownerPhone: text(body.ownerPhone, 20).replace(/\D/g, ''),
    ownerEmail: text(body.ownerEmail, 120).toLowerCase(),
    ownerDepartment: text(body.ownerDepartment, 60),
    ownerCity: text(body.ownerCity, 60),
    ownerAddress: text(body.ownerAddress, 150),
    name: text(body.name, 40),
    species: text(body.species, 12),
    otherSpecies: text(body.otherSpecies, 40),
    breed: text(body.breed, 60),
    sex: text(body.sex, 10),
    birthDate: text(body.birthDate, 10),
    weight: text(body.weight, 8).replace(',', '.'),
    isSterilized: typeof body.isSterilized === 'boolean' ? body.isSterilized : null,
    hasAllergies: body.hasAllergies === true,
    allergies: text(body.allergies, 200),
  };

  if (d.ownerFirstName.length < 2) errors.ownerFirstName = 'Escribe tus nombres.';
  if (d.ownerLastName.length < 2) errors.ownerLastName = 'Escribe tus apellidos.';
  if (!DOC_TYPES.includes(d.ownerDocumentType)) errors.ownerDocumentType = 'Selecciona el tipo de documento.';
  if (d.ownerDocumentType === 'C.C.') {
    if (!/^\d{10}$/.test(d.ownerDocumentNumber)) errors.ownerDocumentNumber = 'La cédula debe tener 10 números.';
  } else if (d.ownerDocumentNumber.length < 4) {
    errors.ownerDocumentNumber = 'Escribe tu número de documento.';
  }
  if (!/^\d{10}$/.test(d.ownerPhone)) errors.ownerPhone = 'El celular debe tener 10 números.';
  if (d.ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.ownerEmail)) errors.ownerEmail = 'El correo no es válido.';
  if (!d.ownerDepartment) errors.ownerDepartment = 'Selecciona el departamento.';
  if (!d.ownerCity) errors.ownerCity = 'Selecciona la ciudad o municipio.';

  if (d.name.length < 1) errors.name = 'Escribe el nombre de tu mascota.';
  if (!SPECIES.includes(d.species)) errors.species = 'Selecciona la especie.';
  if (d.species === 'Otro' && d.otherSpecies.length < 2) errors.otherSpecies = '¿Qué especie es?';
  if (!SEXES.includes(d.sex)) errors.sex = 'Selecciona el sexo.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.birthDate) || Number.isNaN(Date.parse(d.birthDate))) {
    errors.birthDate = 'Indica la fecha de nacimiento (aproximada si no la sabes).';
  } else if (new Date(d.birthDate) > new Date()) {
    errors.birthDate = 'La fecha de nacimiento no puede ser futura.';
  }
  if (d.weight && !(Number(d.weight) > 0 && Number(d.weight) < 200)) errors.weight = 'Escribe el peso en kilos.';
  if (d.hasAllergies && d.allergies.length < 2) errors.allergies = '¿A qué es alérgica tu mascota?';
  if (body.consent !== true) errors.consent = 'Debes autorizar el tratamiento de datos para continuar.';

  if (!d.breed) d.breed = 'Criollo / Mestizo';
  if (d.weight) d.weight = `${Number(d.weight)} kg`;
  if (!d.hasAllergies) d.allergies = '';
  return { data: d, errors };
}

const publicClinicInfo = (clinic) => ({
  nombre: clinic.type === 'independiente'
    ? (clinic.nombreMedico || 'Médico veterinario')
    : (clinic.nombreVeterinaria || clinic.nombreMedico || 'Veterinaria'),
  ciudad: clinic.recoleccion?.ciudad || '',
  tipo: clinic.type || 'veterinaria',
});

const clinicAcceptsIntake = (clinic) =>
  clinic &&
  (clinic.adminControl?.estado || clinic.estado) !== 'inactivo' &&
  clinic.adminControl?.accesoPortal !== false;

// ---------------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------------

// Datos públicos mínimos para mostrar en el formulario (nombre y ciudad de la veterinaria)
router.get('/:code', rateLimit({ key: 'intake-get', max: 60, windowMs: 60 * 1000 }), (req, res) => {
  const clinic = clinicService.findByIntakeCode(req.params.code);
  if (!clinicAcceptsIntake(clinic)) {
    return res.status(404).json({ success: false, message: 'Este código de registro no es válido o ya no está activo. Pide a tu veterinaria un código actualizado.' });
  }
  res.json({ success: true, data: publicClinicInfo(clinic) });
});

// Envío del pre-registro
router.post('/:code', rateLimit({ key: 'intake-post', max: 8, windowMs: 15 * 60 * 1000 }), async (req, res) => {
  const clinic = clinicService.findByIntakeCode(req.params.code);
  if (!clinicAcceptsIntake(clinic)) {
    return res.status(404).json({ success: false, message: 'Este código de registro no es válido o ya no está activo. Pide a tu veterinaria un código actualizado.' });
  }

  const body = req.body || {};
  // Campo trampa: los humanos no lo ven; los bots suelen llenarlo
  if (body.website) {
    return res.json({ success: true, data: { veterinaria: publicClinicInfo(clinic).nombre } });
  }

  const { data, errors } = validateIntake(body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ success: false, message: 'Revisa los campos marcados.', errors });
  }

  try {
    const { duplicate } = await patientService.createFromIntake(clinic, {
      ...data,
      consentAt: new Date().toISOString(),
    });
    // No se devuelve ningún dato del paciente ni de la veterinaria más allá del nombre
    res.status(duplicate ? 200 : 201).json({
      success: true,
      data: { veterinaria: publicClinicInfo(clinic).nombre, duplicate },
    });
  } catch (err) {
    console.warn('[Pre-registro] No se pudo registrar el paciente:', err.message);
    res.status(500).json({ success: false, message: 'No pudimos guardar el registro en este momento. Intenta de nuevo en unos minutos.' });
  }
});

export default router;
