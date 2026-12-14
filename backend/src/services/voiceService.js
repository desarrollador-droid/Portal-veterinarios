// Asistente de voz veterinario: transcripción de audio y extracción estructurada (OpenAI API).
// Se usa fetch nativo de Node (>= 18) para no agregar dependencias.

import dotenv from 'dotenv';

dotenv.config();

const OPENAI_BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const MAX_TRANSCRIPT_CHARS = 12000;

const nullableString = { type: ['string', 'null'] };
const stringArray = { type: 'array', items: { type: 'string' } };
const nullableBoolean = { type: ['boolean', 'null'] };

const section = (props) => ({
  type: 'object',
  properties: props,
  required: Object.keys(props),
  additionalProperties: false,
});

/**
 * Esquema de intercambio entre Express y React: cinco secciones de la consulta.
 * Todos los campos son obligatorios en el esquema (requisito del modo strict);
 * los datos no mencionados llegan como null o arreglo vacío.
 */
export const CONSULTATION_SCHEMA = section({
  tutor: section({
    nombre: nullableString,
    apellidos: nullableString,
    tipo_documento: nullableString,
    documento: nullableString,
    telefono: nullableString,
    correo: nullableString,
    direccion: nullableString,
  }),
  paciente: section({
    nombre: nullableString,
    especie: nullableString,
    raza: nullableString,
    edad: nullableString,
    sexo: nullableString,
    peso: nullableString,
    color: nullableString,
    esterilizado: { type: ['boolean', 'null'] },
  }),
  anamnesis: section({
    motivo_consulta: nullableString,
    sintomas: stringArray,
    duracion: nullableString,
    antecedentes: nullableString,
    alergias: nullableString,
    alimentacion: nullableString,
    medicamentos: nullableString,
    observaciones: nullableString,
  }),
  examen: section({
    temperatura: nullableString,
    frecuencia_cardiaca: nullableString,
    frecuencia_respiratoria: nullableString,
    mucosas: nullableString,
    tllc: nullableString,
    hidratacion: nullableString,
    condicion_corporal: nullableString,
    estado_general: nullableString,
    hallazgos: nullableString,
  }),
  riesgo: section({
    habitat: nullableString,
    area_residencia: nullableString,
    tipo_vivienda: nullableString,
    convive_con_animales: nullableBoolean,
    especies_convivientes: stringArray,
    viaje_reciente: nullableBoolean,
    destino_viaje: nullableString,
    exposicion_garrapatas_pulgas: nullableBoolean,
    acceso_rural_bosque: nullableBoolean,
    agua_estancada_rios: nullableBoolean,
    otros_factores: stringArray,
  }),
  laboratorio: section({
    hematocrito: nullableString,
    hemoglobina: nullableString,
    leucocitos: nullableString,
    plaquetas: nullableString,
    observaciones: nullableString,
  }),
  diagnostico: section({
    diferenciales: stringArray,
    pruebas_recomendadas: stringArray,
    recomendaciones: nullableString,
  }),
});

const SECTION_LABELS = {
  tutor: 'Tutor / propietario',
  paciente: 'Paciente',
  anamnesis: 'Anamnesis',
  examen: 'Examen clínico',
  riesgo: 'Factores de riesgo',
  laboratorio: 'Hemograma / laboratorio',
  diagnostico: 'Diagnóstico',
};

const buildInstructions = (currentSection) => `
Eres un asistente especializado en documentación de consultas veterinarias en Colombia.
Organiza la información dictada por el médico veterinario en las secciones del
formulario: tutor, paciente, anamnesis, examen, riesgo, laboratorio y diagnostico.

Reglas:
1. Extrae solamente datos mencionados explícitamente en el dictado.
2. No inventes ni completes información. Los datos ausentes deben ser null (o [] en listas).
3. No conviertas síntomas ni hallazgos del examen en diagnósticos. "diferenciales" solo se llena
   si el veterinario los dice expresamente.
4. No inventes resultados de pruebas.
5. No confundas al tutor (persona) con el paciente (animal).
6. Mantén las unidades mencionadas (kg, °C, lpm, rpm). Escribe los números con dígitos.
7. Si el veterinario corrige un dato ("corrijo", "perdón, en realidad..."), devuelve solo el valor corregido.
8. Si un dato no puede clasificarse con seguridad, no lo fuerces en otra sección.
9. Especie: usa "Canino", "Felino" u otra especie en español. Sexo: "Macho" o "Hembra".
10. Separa nombre y apellidos del tutor cuando sea posible.
11. "tllc" es el tiempo de llenado capilar en segundos. "laboratorio" recoge solo valores de hemograma
    que el veterinario dicte (hematocrito %, hemoglobina g/dL, leucocitos, plaquetas).
12. En "sintomas" lista cada signo clínico por separado y en pocas palabras (ej. "fiebre", "vómito", "tos").
13. "riesgo" son factores epidemiológicos: hábitat (interiores, exterior o mixto), área (urbana o rural),
    tipo de vivienda, convivencia con otros animales y sus especies, viajes recientes y destino,
    exposición a garrapatas o pulgas, acceso a zonas rurales o boscosas y contacto con agua estancada o ríos.
    Los booleanos solo son true/false si el veterinario lo dice; si no lo menciona, null.
14. "otros_factores" es solo para factores de riesgo que no tienen campo propio (ej. "rescatado de la calle",
    "contacto con roedores"). No repitas ahí nada que ya quedó en otro campo: ni el viaje o su destino o fecha,
    ni el hábitat, la vivienda, la convivencia, las garrapatas o pulgas, las zonas rurales o el agua.
    Si no queda ningún factor adicional, devuelve una lista vacía.

Sección visible cuando el veterinario empezó a dictar: ${SECTION_LABELS[currentSection] || currentSection || 'No especificada'}.
Esta sección es una pista, no una restricción: extrae también datos de las demás secciones.
`.trim();

const httpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  return err;
};

export const voiceService = {
  /**
   * Indica qué partes del asistente están configuradas (sin exponer la clave)
   */
  getStatus() {
    const hasKey = Boolean(process.env.OPENAI_API_KEY);
    return {
      configured: hasKey && Boolean(process.env.OPENAI_TRANSCRIBE_MODEL) && Boolean(process.env.OPENAI_TEXT_MODEL),
      hasApiKey: hasKey,
      transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || null,
      textModel: process.env.OPENAI_TEXT_MODEL || null,
    };
  },

  assertConfigured() {
    const status = this.getStatus();
    if (!status.configured) {
      const missing = [
        !status.hasApiKey && 'OPENAI_API_KEY',
        !status.transcribeModel && 'OPENAI_TRANSCRIBE_MODEL',
        !status.textModel && 'OPENAI_TEXT_MODEL',
      ].filter(Boolean).join(', ');
      throw httpError(503, `El asistente de voz no está configurado. Define ${missing} en backend/.env y reinicia el backend.`);
    }
  },

  async callOpenAI(path, init) {
    let res;
    try {
      res = await fetch(`${OPENAI_BASE_URL}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...(init.headers || {}) },
        signal: AbortSignal.timeout(90 * 1000),
      });
    } catch (err) {
      throw httpError(502, `No fue posible conectar con el servicio de IA: ${err.message}`);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data?.error?.message || `HTTP ${res.status}`;
      const status = res.status === 401 ? 503 : (res.status === 429 ? 429 : 502);
      throw httpError(status, `El servicio de IA rechazó la solicitud: ${detail}`);
    }
    return data;
  },

  /**
   * Transcribe una grabación (buffer) a texto en español
   */
  async transcribe(buffer, mimeType = 'audio/webm') {
    this.assertConfigured();
    if (!buffer || buffer.length === 0) throw httpError(400, 'No se recibió audio para transcribir.');

    const ext = mimeType.includes('ogg') ? 'ogg'
      : mimeType.includes('mp4') || mimeType.includes('m4a') ? 'm4a'
      : mimeType.includes('wav') ? 'wav'
      : mimeType.includes('mpeg') ? 'mp3'
      : 'webm';

    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType.split(';')[0] }), `consulta.${ext}`);
    form.append('model', process.env.OPENAI_TRANSCRIBE_MODEL);
    form.append('language', 'es');
    form.append('response_format', 'json');

    const data = await this.callOpenAI('/audio/transcriptions', { method: 'POST', body: form });
    return String(data.text || '').trim();
  },

  /**
   * Extrae la información de la consulta en las cinco secciones del formulario
   */
  async extract(transcript, currentSection) {
    this.assertConfigured();
    const text = String(transcript || '').trim();
    if (!text) throw httpError(400, 'La transcripción está vacía.');
    if (text.length > MAX_TRANSCRIPT_CHARS) throw httpError(413, 'La transcripción es demasiado larga. Graba fragmentos más cortos.');

    const data = await this.callOpenAI('/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_TEXT_MODEL,
        instructions: buildInstructions(currentSection),
        input: text,
        text: {
          format: {
            type: 'json_schema',
            name: 'veterinary_consultation',
            strict: true,
            schema: CONSULTATION_SCHEMA,
          },
        },
      }),
    });

    const outputText = data.output_text
      || (data.output || [])
        .flatMap((item) => item.content || [])
        .filter((c) => c.type === 'output_text')
        .map((c) => c.text)
        .join('');

    const refusal = (data.output || []).flatMap((item) => item.content || []).find((c) => c.type === 'refusal');
    if (refusal) throw httpError(422, `El modelo no procesó el dictado: ${refusal.refusal}`);

    try {
      return JSON.parse(outputText);
    } catch (_) {
      throw httpError(502, 'La respuesta del servicio de IA no tiene el formato esperado.');
    }
  },
};

export default voiceService;
