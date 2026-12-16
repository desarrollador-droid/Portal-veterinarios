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

const push = (list, section, field, label, value, display) => {
  if (value === '' || value === null || value === undefined) return;
  list.push({ section, field, label, value, display: display ?? String(value) });
};

const normalizeMucosa = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('palid')) return 'Pálidas (Anemia)';
  if (n.includes('icteric') || n.includes('amarill')) return 'Ictéricas (Hepatobiliar)';
  if (n.includes('cianot') || n.includes('azul')) return 'Cianóticas (Hipoxia)';
  if (n.includes('congest') || n.includes('hiperem')) return 'Congestivas';
  if (n.includes('rosad') || n.includes('normal')) return 'Rosadas (Normales)';
  return '';
};

/** Conteos celulares: "18.500" -> "18500", "90 mil" -> "90000", "2,5 millones" -> "2500000" */
const countNumber = (v) => {
  if (!hasText(v)) return '';
  const s = String(v).toLowerCase();
  const m = s.match(/\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/);
  if (!m) return '';
  const raw = m[0];
  let n = /^\d{1,3}(?:[.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, '')) : Number(raw.replace(',', '.'));
  if (/mill[oó]n/.test(s)) n *= 1e6;
  else if (/\bmil\b/.test(s)) n *= 1e3;
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '';
};

/**
 * Conteo celular completo por µL. Si el valor dictado es demasiado bajo para ser un conteo real,
 * se dictó en miles ("leucocitos diez", "plaquetas 90", "10 x 10³"): se completan los ceros.
 * minFull: valor mínimo que ya se considera conteo completo (por debajo se multiplica por 1000).
 */
const cellCount = (v, minFull) => {
  const s = countNumber(v);
  if (!s) return '';
  let n = Number(s);
  if (n > 0 && n < minFull) n *= 1000;
  return String(Math.round(n));
};

const normalizeHabitat = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('mixt') || (n.includes('dentro') && n.includes('fuera'))) return 'Mixto';
  if (n.includes('interior') || n.includes('dentro') || n.includes('casa')) return 'Interiores';
  if (n.includes('exterior') || n.includes('fuera') || n.includes('afuera') || n.includes('calle')) return 'Exterior';
  return '';
};

const normalizeArea = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('rural') || n.includes('campo') || n.includes('campestre') || n.includes('vereda')) return 'Rural';
  if (n.includes('urban') || n.includes('ciudad')) return 'Urbana';
  return '';
};

const normalizeHousingType = (v) => {
  const n = norm(v);
  if (!n) return '';
  if (n.includes('apartament') || n.includes('apto')) return 'Apartamento';
  if (n.includes('finca') || n.includes('parcela') || n.includes('hacienda')) return 'Finca / Parcela / Hacienda';
  if (n.includes('albergue') || n.includes('refugio') || n.includes('fundacion')) return 'Albergue / Refugio';
  if (n.includes('casa') && (n.includes('sin patio') || n.includes('cerrada'))) return 'Casa cerrada (sin patio)';
  if (n.includes('casa') || n.includes('jardin') || n.includes('patio')) return 'Casa con jardín / patio';
  return 'Otro';
};

const normalizeCohabitingSpecies = (v) => {
  const n = norm(v);
  if (n.includes('perr') || n.includes('canin')) return 'Caninos';
  if (n.includes('gat') || n.includes('felin')) return 'Felinos';
  if (n.includes('ave') || n.includes('pajar') || n.includes('loro') || n.includes('gallin')) return 'Aves';
  if (n.includes('roedor') || n.includes('raton') || n.includes('rata') || n.includes('hamster') || n.includes('cuy')) return 'Roedores';
  if (n.includes('caball') || n.includes('equin') || n.includes('vaca') || n.includes('cerd') || n.includes('granja') || n.includes('bovin')) return 'Equinos / Granja';
  // Especie que no está en las opciones (ej. conejos): se agrega como "otra especie" con su nombre
  const raw = String(v || '').replace(/^\d+\s+/, '').trim();
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
};

const yesNo = (b) => (b ? 'Sí' : 'No');

const unique = (list) => Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)));

/**
 * Solicitud qPCR, pasos 2 y 3: factores de riesgo, signos clínicos, constantes vitales,
 * hemograma y comentarios. Las listas (hallazgos, especies, otros factores) se agregan, no reemplazan.
 * Los campos de factores de riesgo usan el prefijo "rf." (clave dentro de riskFactors).
 */
export function mapVoiceToSolicitudQpcr(data) {
  const changes = [];
  if (!data) return changes;
  const { anamnesis = {}, examen = {}, laboratorio = {}, diagnostico = {}, riesgo = {} } = data;

  push(changes, 'Factores de riesgo', 'rf.habitat', 'Hábitat principal', normalizeHabitat(riesgo.habitat));
  push(changes, 'Factores de riesgo', 'rf.housingArea', 'Área de residencia', normalizeArea(riesgo.area_residencia));
  const housingType = normalizeHousingType(riesgo.tipo_vivienda);
  push(changes, 'Factores de riesgo', 'rf.housingType', 'Tipo de vivienda', housingType);
  if (housingType === 'Otro' && hasText(riesgo.tipo_vivienda)) {
    push(changes, 'Factores de riesgo', 'rf.otherHousingType', 'Otro tipo de vivienda', riesgo.tipo_vivienda.trim());
  }
  const species = unique((Array.isArray(riesgo.especies_convivientes) ? riesgo.especies_convivientes : [])
    .filter(hasText).map(normalizeCohabitingSpecies));
  const livesWith = species.length > 0 ? true : riesgo.convive_con_animales;
  if (typeof livesWith === 'boolean') push(changes, 'Factores de riesgo', 'rf.livesWithOtherAnimals', 'Convive con otros animales', livesWith, yesNo(livesWith));
  if (species.length) push(changes, 'Factores de riesgo', 'rf.cohabitingSpecies', 'Especies con las que convive (se agregan)', species, species.join(', '));
  const travel = hasText(riesgo.destino_viaje) ? true : riesgo.viaje_reciente;
  if (typeof travel === 'boolean') push(changes, 'Factores de riesgo', 'rf.recentTravel', 'Viaje reciente', travel, yesNo(travel));
  push(changes, 'Factores de riesgo', 'rf.recentTravelDetails', 'Destino del viaje', hasText(riesgo.destino_viaje) ? riesgo.destino_viaje.trim() : '');
  if (typeof riesgo.exposicion_garrapatas_pulgas === 'boolean') push(changes, 'Factores de riesgo', 'rf.parasiteExposure', 'Exposición a garrapatas o pulgas', riesgo.exposicion_garrapatas_pulgas, yesNo(riesgo.exposicion_garrapatas_pulgas));
  if (typeof riesgo.acceso_rural_bosque === 'boolean') push(changes, 'Factores de riesgo', 'rf.ruralAccess', 'Acceso a zonas boscosas o rurales', riesgo.acceso_rural_bosque, yesNo(riesgo.acceso_rural_bosque));
  if (typeof riesgo.agua_estancada_rios === 'boolean') push(changes, 'Factores de riesgo', 'rf.outdoorWater', 'Contacto con aguas estancadas o ríos', riesgo.agua_estancada_rios, yesNo(riesgo.agua_estancada_rios));
  const otros = unique(Array.isArray(riesgo.otros_factores) ? riesgo.otros_factores.filter(hasText) : []);
  if (otros.length) push(changes, 'Factores de riesgo', 'otherRiskFactors', 'Otros factores (se agregan)', otros, otros.join(', '));

  const signos = unique(Array.isArray(anamnesis.sintomas) ? anamnesis.sintomas.filter(hasText) : []);
  if (signos.length) push(changes, 'Signos clínicos', 'findings', 'Hallazgos a agregar', signos, signos.join(', '));

  // Síndromes nombrados en el dictado; el formulario los empareja con su lista de síndromes
  const sindromes = unique(Array.isArray(examen.sindromes_clinicos) ? examen.sindromes_clinicos.filter(hasText) : []);
  if (sindromes.length) push(changes, 'Síndrome clínico', 'syndromes', 'Síndromes observados', sindromes, sindromes.join(', '));

  push(changes, 'Constantes vitales', 'vitalSignsTemp', 'Temperatura', firstNumber(examen.temperatura), hasText(examen.temperatura) ? `${firstNumber(examen.temperatura)} °C` : '');
  push(changes, 'Constantes vitales', 'vitalSignsHeartRate', 'Frecuencia cardíaca', firstNumber(examen.frecuencia_cardiaca, false), hasText(examen.frecuencia_cardiaca) ? `${firstNumber(examen.frecuencia_cardiaca, false)} bpm` : '');
  push(changes, 'Constantes vitales', 'vitalSignsResp', 'Frecuencia respiratoria', firstNumber(examen.frecuencia_respiratoria, false), hasText(examen.frecuencia_respiratoria) ? `${firstNumber(examen.frecuencia_respiratoria, false)} rpm` : '');
  push(changes, 'Constantes vitales', 'vitalSignsCapillaryRefillTime', 'TLLC', firstNumber(examen.tllc), hasText(examen.tllc) ? `${firstNumber(examen.tllc)} s` : '');
  push(changes, 'Constantes vitales', 'vitalSignsMucosa', 'Mucosas', normalizeMucosa(examen.mucosas));

  // "Sí se le ha hecho hemograma" / "no tiene exámenes previos" (pregunta obligatoria del paso 3)
  if (typeof laboratorio.examen_previo === 'boolean') {
    push(changes, 'Hemograma', 'hasPreviousClinicalExam', 'Examen clínico o hemograma previo', laboratorio.examen_previo ? 'si' : 'no', yesNo(laboratorio.examen_previo));
  }
  push(changes, 'Hemograma', 'cuadroHematicoHematocrito', 'Hematocrito (%)', firstNumber(laboratorio.hematocrito));
  push(changes, 'Hemograma', 'cuadroHematicoHemoglobina', 'Hemoglobina', firstNumber(laboratorio.hemoglobina));
  // Leucocitos: menos de 200 es un valor en miles (10 → 10000). Plaquetas: menos de 2000 (90 → 90000).
  push(changes, 'Hemograma', 'cuadroHematicoLeucocitos', 'Leucocitos', cellCount(laboratorio.leucocitos, 200));
  push(changes, 'Hemograma', 'cuadroHematicoPlaquetas', 'Plaquetas', cellCount(laboratorio.plaquetas, 2000));
  push(changes, 'Hemograma', 'cuadroHematicoObservaciones', 'Observaciones del hemograma', hasText(laboratorio.observaciones) ? laboratorio.observaciones.trim() : '');

  const notes = joinParts([
    hasText(anamnesis.motivo_consulta) ? `Motivo: ${anamnesis.motivo_consulta}` : '',
    hasText(anamnesis.duracion) ? `Evolución: ${anamnesis.duracion}` : '',
    anamnesis.antecedentes,
    hasText(anamnesis.medicamentos) ? `Tratamientos: ${anamnesis.medicamentos}` : '',
    hasText(examen.hallazgos) ? `Examen físico: ${examen.hallazgos}` : '',
    hasText(examen.hidratacion) ? `Hidratación: ${examen.hidratacion}` : '',
    anamnesis.observaciones,
    Array.isArray(diagnostico.diferenciales) && diagnostico.diferenciales.length ? `Diferenciales: ${diagnostico.diferenciales.join(', ')}` : '',
  ]);
  push(changes, 'Historia clínica', 'historiaClinicaNotes', 'Comentarios y antecedentes (se agregan)', notes);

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
