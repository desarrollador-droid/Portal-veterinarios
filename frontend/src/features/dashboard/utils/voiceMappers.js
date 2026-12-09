/**
 * Traduce la respuesta estructurada del asistente de voz (tutor, paciente, anamnesis,
 * examen, diagnostico) a cambios concretos sobre los campos de cada formulario del portal.
 *
 * Cada cambio: { field, label, section, value, display }
 *  - field: nombre del campo en el formData del formulario
 *  - value: valor a asignar (ya normalizado al formato del formulario)
 *  - display: texto para mostrar al veterinario en la revisión
 */

const norm = (s) => String(s ?? '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .trim();

const hasText = (v) => typeof v === 'string' && v.trim() !== '';

/** Extrae el primer número de un texto ("30 kilos" -> "30", "38,5 °C" -> "38.5") */
const firstNumber = (v, allowDecimal = true) => {
  if (!hasText(v)) return '';
  const m = String(v).replace(',', '.').match(allowDecimal ? /\d+(\.\d+)?/ : /\d+/);
  return m ? m[0] : '';
};

const normalizeSpecies = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('canin') || n.includes('perr')) return 'Canino';
  if (n.includes('felin') || n.includes('gat')) return 'Felino';
  return 'Otro';
};

const normalizeSex = (v) => {
  const n = norm(v);
  if (n.startsWith('hembr') || n.startsWith('f')) return 'Hembra';
  if (n.startsWith('mach') || n.startsWith('m')) return 'Macho';
  return '';
};

const normalizeDocType = (v) => {
  const n = norm(v).replace(/[^a-z]/g, '');
  if (!n) return '';
  if (n === 'cc' || n.includes('ciudadania')) return 'C.C.';
  if (n === 'ce' || n.includes('extranjeria')) return 'C.E.';
  if (n.includes('pasaporte')) return 'Pasaporte';
  if (n === 'nit') return 'NIT';
  if (n === 'ti' || n.includes('tarjetadeidentidad')) return 'T.I.';
  return '';
};

const normalizeGeneralCondition = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('critic')) return 'Crítico';
  if (n.includes('reservad')) return 'Reservado';
  if (n.includes('decaid') || n.includes('leve')) return 'Leve / Decaído';
  if (n.includes('estable') || n.includes('bueno') || n.includes('alerta')) return 'Estable';
  return '';
};

const normalizeClinicalStatus = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('critic')) return 'Crítico';
  if (n.includes('malo') || n.includes('deterior')) return 'Malo';
  if (n.includes('regular') || n.includes('leve') || n.includes('decaid')) return 'Regular';
  if (n.includes('estable') || n.includes('compensad')) return 'Estable';
  if (n.includes('bueno') || n.includes('alerta')) return 'Bueno';
  return '';
};

const joinParts = (parts) => parts.filter(hasText).map((p) => p.trim()).join('. ');

const splitName = (nombre, apellidos) => {
  if (hasText(apellidos)) return { first: (nombre || '').trim(), last: apellidos.trim() };
  const parts = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: parts[0] || '', last: '' };
  if (parts.length === 2) return { first: parts[0], last: parts[1] };
  return { first: parts.slice(0, parts.length - 2).join(' '), last: parts.slice(-2).join(' ') };
};

const push = (list, section, field, label, value, display) => {
  if (value === '' || value === null || value === undefined) return;
  list.push({ section, field, label, value, display: display ?? String(value) });
};

/**
 * Formulario "Registrar Paciente" (tutor + información básica de la mascota)
 */
export function mapVoiceToRegistroPaciente(data) {
  const changes = [];
  if (!data) return changes;
  const { tutor = {}, paciente = {}, anamnesis = {}, examen = {} } = data;

  const { first, last } = splitName(tutor.nombre, tutor.apellidos);
  push(changes, 'Tutor', 'ownerFirstName', 'Nombres del tutor', first);
  push(changes, 'Tutor', 'ownerLastName', 'Apellidos del tutor', last);
  push(changes, 'Tutor', 'ownerDocumentType', 'Tipo de documento', normalizeDocType(tutor.tipo_documento));
  push(changes, 'Tutor', 'ownerDocumentNumber', 'Número de documento', String(tutor.documento || '').replace(/[^0-9A-Za-z]/g, ''));
  push(changes, 'Tutor', 'ownerPhone', 'Teléfono', String(tutor.telefono || '').replace(/[^0-9+]/g, ''));
  push(changes, 'Tutor', 'ownerEmail', 'Correo', hasText(tutor.correo) ? tutor.correo.trim().toLowerCase().replace(/\s+/g, '') : '');
  push(changes, 'Tutor', 'ownerAddress', 'Dirección', hasText(tutor.direccion) ? tutor.direccion.trim() : '');

  push(changes, 'Paciente', 'name', 'Nombre del paciente', hasText(paciente.nombre) ? paciente.nombre.trim() : '');
  const species = normalizeSpecies(paciente.especie);
  push(changes, 'Paciente', 'species', 'Especie', species);
  if (species === 'Otro' && hasText(paciente.especie)) {
    push(changes, 'Paciente', 'otherSpecies', 'Otra especie', paciente.especie.trim());
  }
  push(changes, 'Paciente', 'breed', 'Raza', hasText(paciente.raza) ? paciente.raza.trim() : '');
  push(changes, 'Paciente', 'sex', 'Sexo', normalizeSex(paciente.sexo));
  push(changes, 'Paciente', 'weight', 'Peso (kg)', firstNumber(paciente.peso), hasText(paciente.peso) ? `${firstNumber(paciente.peso)} kg` : '');
  if (typeof paciente.esterilizado === 'boolean') {
    push(changes, 'Paciente', 'isSterilized', 'Esterilizado', paciente.esterilizado, paciente.esterilizado ? 'Sí' : 'No');
  }
  if (hasText(anamnesis.alergias)) {
    push(changes, 'Paciente', 'hasAllergies', 'Alergias conocidas', true, 'Sí');
    push(changes, 'Paciente', 'allergies', '¿Cuáles alergias?', anamnesis.alergias.trim());
  }
  push(changes, 'Paciente', 'generalCondition', 'Estado general', normalizeGeneralCondition(examen.estado_general));

  const background = joinParts([
    anamnesis.antecedentes,
    hasText(anamnesis.medicamentos) ? `Medicación: ${anamnesis.medicamentos}` : '',
    hasText(anamnesis.alimentacion) ? `Alimentación: ${anamnesis.alimentacion}` : '',
  ]);
  push(changes, 'Anamnesis', 'medicalBackground', 'Antecedentes médicos', background);

  return changes;
}

/**
 * Modal "Registrar Consulta Médica" de un paciente existente
 */
export function mapVoiceToConsulta(data) {
  const changes = [];
  if (!data) return changes;
  const { paciente = {}, anamnesis = {}, examen = {}, diagnostico = {} } = data;

  push(changes, 'Paciente', 'weight', 'Peso actual (kg)', firstNumber(paciente.peso), hasText(paciente.peso) ? `${firstNumber(paciente.peso)} kg` : '');
  push(changes, 'Examen', 'clinicalStatus', 'Estado clínico', normalizeClinicalStatus(examen.estado_general));
  push(changes, 'Examen', 'vitalSignsHeartRate', 'Frecuencia cardíaca', firstNumber(examen.frecuencia_cardiaca, false), hasText(examen.frecuencia_cardiaca) ? `${firstNumber(examen.frecuencia_cardiaca, false)} bpm` : '');
  push(changes, 'Examen', 'vitalSignsTemp', 'Temperatura', firstNumber(examen.temperatura), hasText(examen.temperatura) ? `${firstNumber(examen.temperatura)} °C` : '');
  push(changes, 'Examen', 'vitalSignsResp', 'Frecuencia respiratoria', firstNumber(examen.frecuencia_respiratoria, false), hasText(examen.frecuencia_respiratoria) ? `${firstNumber(examen.frecuencia_respiratoria, false)} rpm` : '');
  push(changes, 'Examen', 'vitalSignsMucosa', 'Mucosas', hasText(examen.mucosas) ? examen.mucosas.trim() : '');

  const sintomas = Array.isArray(anamnesis.sintomas) ? anamnesis.sintomas.filter(hasText) : [];
  const motivoBase = hasText(anamnesis.motivo_consulta) ? anamnesis.motivo_consulta.trim() : sintomas.join(', ');
  const reason = joinParts([
    motivoBase,
    sintomas.length && hasText(anamnesis.motivo_consulta) ? `Síntomas: ${sintomas.join(', ')}` : '',
    hasText(anamnesis.duracion) ? `Evolución: ${anamnesis.duracion}` : '',
  ]);
  push(changes, 'Anamnesis', 'reason', 'Motivo de la consulta', reason);
  push(changes, 'Anamnesis', 'medication', 'Medicación', hasText(anamnesis.medicamentos) ? anamnesis.medicamentos.trim() : '');

  const background = joinParts([
    anamnesis.antecedentes,
    hasText(anamnesis.alergias) ? `Alergias: ${anamnesis.alergias}` : '',
    hasText(anamnesis.alimentacion) ? `Alimentación: ${anamnesis.alimentacion}` : '',
  ]);
  push(changes, 'Anamnesis', 'relevantBackground', 'Antecedentes relevantes', background);

  const observations = joinParts([
    hasText(examen.hidratacion) ? `Hidratación: ${examen.hidratacion}` : '',
    hasText(examen.condicion_corporal) ? `Condición corporal: ${examen.condicion_corporal}` : '',
    hasText(examen.hallazgos) ? `Hallazgos: ${examen.hallazgos}` : '',
    anamnesis.observaciones,
    Array.isArray(diagnostico.diferenciales) && diagnostico.diferenciales.length ? `Diagnósticos diferenciales: ${diagnostico.diferenciales.join(', ')}` : '',
    Array.isArray(diagnostico.pruebas_recomendadas) && diagnostico.pruebas_recomendadas.length ? `Pruebas recomendadas: ${diagnostico.pruebas_recomendadas.join(', ')}` : '',
    hasText(diagnostico.recomendaciones) ? `Plan: ${diagnostico.recomendaciones}` : '',
  ]);
  push(changes, 'Examen y plan', 'observationsAndFollowUp', 'Observaciones y seguimiento', observations);

  return changes;
}
