/**
 * Validar coherencia de la solicitud (paso "Revisión de Logística" del proceso de Kea).
 *
 * Por ahora SOLO LECTURA: toma las solicitudes de SOLICITUD_MUESTRA que siguen en "Orden creada"
 * y las cruza con VETERINARIA, VETERINARIO, PACIENTE, PROPIETARIO, PERFIL y LISTA_PRECIOS.
 * El resultado se agrupa en las mismas 5 verificaciones del formulario de Kea, como sugerencia
 * para quien valida. La decisión no se escribe en Kea: esos campos son de la tarea del proceso
 * (no son columnas de SOLICITUD_MUESTRA), así que hay que completarla por el proceso.
 */
import dotenv from 'dotenv';
import keaService, { fetchAllKeaRecords } from './keaService.js';

dotenv.config();

const ESTADOS_PENDIENTES = ['orden creada'];
const CACHE_MS = 2 * 60 * 1000;
const DIAS_TOMA_MAX = 7;

/** Las 5 verificaciones del formulario "Revisión de Logística" de Kea, en su orden */
export const VERIFICACIONES = [
  { id: 'vet_mv', label: 'Veterinaria y MV correctos' },
  { id: 'direccion', label: 'Dirección de recolección clara' },
  { id: 'examenes', label: 'Exámenes y matrices coherentes' },
  { id: 'contacto', label: 'Correo y celular válidos' },
  { id: 'paciente', label: 'Paciente y propietario correctos' },
];
export const DECISIONES = [
  { id: 'coherente', label: 'Coherente: continuar' },
  { id: 'correccion', label: 'Requiere corrección con el cliente' },
];

let cache = null; // { ts, data }
let enCurso = null;

const norm = (v) => String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const soloDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const vacio = (v) => v === null || v === undefined || String(v).trim() === '';
const numero = (v) => (vacio(v) ? null : Number(String(v).replace(/[^\d.-]/g, '')));
const listaAgentes = (v) => String(v ?? '').split(/[;,\n]/).map((s) => norm(s)).filter(Boolean).sort();
const pesos = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;
const nombreCompleto = (p) => [p?.NOMBRE, p?.APELLIDOS].filter((x) => !vacio(x)).join(' ').trim();

const tabla = (envUrl, envToken, nombre) => {
  const url = String(process.env[envUrl] || '').replace(/\/$/, '').replace(/\/records$/, '');
  const token = process.env[envToken];
  if (!url || !token) return Promise.reject(new Error(`Falta configurar ${envUrl} / ${envToken}.`));
  return fetchAllKeaRecords(`${url}/records`, token, nombre);
};

/** Una tabla de apoyo que falla no tumba la bandeja: sus revisiones quedan "sin verificar" */
const tablaOpcional = (envUrl, envToken, nombre, avisos) => tabla(envUrl, envToken, nombre).catch((err) => {
  avisos.push(`No se pudo leer ${nombre}: ${err.message}`);
  return null;
});

const punto = (estado) => (grupo, id, label, detalle = '') => ({ grupo, id, label, estado, detalle });
const ok = punto('ok');
const alerta = punto('alerta');
const error = punto('error');
const sinVerificar = punto('sin_verificar');

function precioVigente(precios, idPerfil, zona, hoy) {
  if (!precios) return undefined;
  const vigentes = precios.filter((p) => p.ID_PERFIL === idPerfil
    && norm(p.ESTADO) !== 'inactivo'
    && (vacio(p.VIGENTE_DESDE) || String(p.VIGENTE_DESDE).slice(0, 10) <= hoy)
    && (vacio(p.VIGENTE_HASTA) || String(p.VIGENTE_HASTA).slice(0, 10) >= hoy));
  // Primero el de la zona de la solicitud; si no hay, el general (sin zona)
  return vigentes.find((p) => zona && p.ZONA === zona) || vigentes.find((p) => vacio(p.ZONA)) || null;
}

/* Tipos de muestra: palabras con las que se reconocen en MUESTRAS_CONFIRMADAS y en PERFIL.MATRIZ_MUESTRA */
const MATRICES = [
  { id: 'edta', nombre: 'sangre EDTA', claves: ['edta', 'sangre', 'tapa lila'] },
  { id: 'suero', nombre: 'suero', claves: ['suero'] },
  { id: 'orina', nombre: 'orina', claves: ['orina'] },
  { id: 'heces', nombre: 'materia fecal', claves: ['fecal', 'heces', 'materia', 'hisopado rectal'] },
  { id: 'hisopado', nombre: 'hisopado', claves: ['hisopado'] },
  { id: 'lcr', nombre: 'LCR', claves: ['lcr', 'cefalorraquideo'] },
  { id: 'liquido', nombre: 'líquido corporal', claves: ['liquido'] },
  { id: 'semen', nombre: 'semen', claves: ['semen'] },
  { id: 'biopsia', nombre: 'biopsia', claves: ['biopsia'] },
];
const matricesDe = (texto) => {
  const t = norm(texto);
  return MATRICES.filter((m) => m.claves.some((k) => t.includes(k)));
};

/** Celular colombiano (10 dígitos que empiezan por 3, con o sin +57) */
const esCelular = (v) => {
  let d = soloDigitos(v);
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return d.length === 10 && d.startsWith('3');
};
const esCorreo = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(v ?? '').trim());
const NOMENCLATURA = /\b(calle|cl|cll|carrera|cra|kr|kra|cr|avenida|av|diagonal|dg|transversal|tv|tr|circular|cq|autopista|km|kilometro|vereda|via|manzana|mz)\b|#/;

const especiesPerfil = (v) => {
  const t = norm(v);
  const out = [];
  if (t.includes('canin')) out.push('canino');
  if (t.includes('felin')) out.push('felino');
  return out; // vacío = "Por definir" o sin dato: no se compara
};

/** Revisa una solicitud contra las tablas de Kea. Cada punto: ok | alerta | error | sin_verificar */
export function revisarSolicitud(s, ctx) {
  const { veterinarias, medicos, pacientes, propietarios, perfiles, precios, codigos, hoy } = ctx;
  const r = [];
  const nit = soloDigitos(s.VETERINARIA);

  /* ---------- Veterinaria y MV correctos ---------- */
  if (!nit) r.push(error('vet_mv', 'veterinaria', 'Veterinaria', 'La solicitud no tiene NIT de veterinaria.'));
  else if (!veterinarias) r.push(sinVerificar('vet_mv', 'veterinaria', 'Veterinaria', 'No se pudo leer VETERINARIA.'));
  else {
    const v = veterinarias.find((x) => soloDigitos(x.NIT) === nit);
    if (!v) r.push(error('vet_mv', 'veterinaria', 'Veterinaria', `El NIT ${nit} no existe en VETERINARIA.`));
    else if (norm(v.ESTADO) === 'inactivo') r.push(error('vet_mv', 'veterinaria', 'Veterinaria', `${v.NOMBRE || nit} está inactiva.`));
    else if (!vacio(v.ESTADO_CARTERA) && norm(v.ESTADO_CARTERA) !== 'habilitado') {
      r.push(alerta('vet_mv', 'veterinaria', 'Veterinaria', `${v.NOMBRE || nit}: cartera "${v.ESTADO_CARTERA}".`));
    } else r.push(ok('vet_mv', 'veterinaria', 'Veterinaria', v.NOMBRE || nit));
  }

  // VETERINARIO de la solicitud = TARJETA_PROFESIONAL del médico
  const tp = String(s.VETERINARIO ?? '').trim();
  let medico = null;
  if (!tp) r.push(error('vet_mv', 'medico', 'Médico veterinario', 'La solicitud no tiene médico (tarjeta profesional).'));
  else if (!medicos) r.push(sinVerificar('vet_mv', 'medico', 'Médico veterinario', 'No se pudo leer VETERINARIO.'));
  else {
    medico = medicos.find((m) => String(m.TARJETA_PROFESIONAL ?? '').trim() === tp)
      || medicos.find((m) => soloDigitos(m.NIT_CEDULA) && soloDigitos(m.NIT_CEDULA) === soloDigitos(tp));
    if (!medico) r.push(error('vet_mv', 'medico', 'Médico veterinario', `La tarjeta ${tp} no existe en VETERINARIO.`));
    else if (norm(medico.ESTADO) === 'inactivo') r.push(error('vet_mv', 'medico', 'Médico veterinario', `${medico.NOMBRE || tp} está inactivo.`));
    else if (nit && soloDigitos(medico.VETERINARIA) !== nit) {
      r.push(error('vet_mv', 'medico', 'Médico veterinario', `${medico.NOMBRE || tp} pertenece a otra veterinaria (${medico.VETERINARIA || 'sin NIT'}).`));
    } else r.push(ok('vet_mv', 'medico', 'Médico veterinario', medico.NOMBRE || tp));
  }

  const sede = String(s.SEDE ?? '').trim();
  if (!sede) r.push(error('vet_mv', 'sede', 'Sede y zona', 'La solicitud no tiene sede.'));
  else if (nit && !soloDigitos(sede.split('-')[0]).startsWith(nit)) {
    r.push(error('vet_mv', 'sede', 'Sede y zona', `La sede ${sede} no es de la veterinaria ${nit}.`));
  } else if (vacio(s.ZONA)) r.push(alerta('vet_mv', 'sede', 'Sede y zona', `Sede ${sede}, pero sin zona: no se puede asignar mensajero.`));
  else r.push(ok('vet_mv', 'sede', 'Sede y zona', `${sede} · ${s.ZONA}`));

  /* ---------- Dirección de recolección clara ---------- */
  const dir = String(s.DIRECCION_RECOLECCION ?? '').trim();
  const modalidad = norm(s.MODALIDAD);
  if (vacio(s.CIUDAD)) r.push(error('direccion', 'ciudad', 'Ciudad', 'La solicitud no tiene ciudad.'));
  if (!dir) {
    r.push(modalidad === 'mensajero_propio'
      ? error('direccion', 'direccion', 'Dirección', 'Va con mensajero propio y no tiene dirección de recogida.')
      : alerta('direccion', 'direccion', 'Dirección', `Sin dirección de recogida (modalidad: ${String(s.MODALIDAD || 'sin definir').replace(/_/g, ' ')}).`));
  } else if (dir.length < 8 || !/\d/.test(dir)) {
    r.push(error('direccion', 'direccion', 'Dirección', `"${dir}" no parece una dirección completa.`));
  } else if (!NOMENCLATURA.test(norm(dir))) {
    r.push(alerta('direccion', 'direccion', 'Dirección', `"${dir}": revisa que tenga calle, carrera o referencia clara.`));
  } else r.push(ok('direccion', 'direccion', 'Dirección', `${dir}${s.CIUDAD ? ` · ${s.CIUDAD}` : ''}`));

  /* ---------- Exámenes y matrices coherentes ---------- */
  const idPerfil = String(s.PERFIL ?? '').trim();
  let perfil = null;
  if (!idPerfil) r.push(error('examenes', 'perfil', 'Perfil', 'La solicitud no tiene perfil.'));
  else if (!perfiles) r.push(sinVerificar('examenes', 'perfil', 'Perfil', 'No se pudo leer PERFIL.'));
  else {
    perfil = perfiles.find((p) => p.ID_PERFIL === idPerfil);
    if (!perfil) r.push(error('examenes', 'perfil', 'Perfil', `"${idPerfil}" no es un ID_PERFIL de Kea.`));
    else if (norm(perfil.ESTADO) === 'inactivo') r.push(error('examenes', 'perfil', 'Perfil', `${perfil.NOMBRE} está inactivo.`));
    else r.push(ok('examenes', 'perfil', 'Perfil', `${idPerfil} · ${perfil.NOMBRE}`));
  }

  const originales = listaAgentes(s.AGENTES_PERFIL_ORIGINAL);
  const finales = listaAgentes(s.AGENTES_FINALES);
  const cambios = Number(s.CAMBIOS_PERFIL) || 0;
  if (!finales.length) r.push(error('examenes', 'agentes', 'Agentes', 'No hay agentes finales.'));
  else if (originales.join('|') !== finales.join('|') && !cambios) {
    r.push(alerta('examenes', 'agentes', 'Agentes', 'Los agentes finales no coinciden con los del perfil y no hay cambios registrados.'));
  } else r.push(ok('examenes', 'agentes', 'Agentes', `${finales.length} agentes${cambios ? ` · ${cambios} cambio(s)` : ''}`));

  // Matriz: lo que confirmaron (MUESTRAS_CONFIRMADAS) frente a lo que pide el perfil (MATRIZ_MUESTRA)
  if (perfil) {
    const esperadas = matricesDe(perfil.MATRIZ_MUESTRA);
    const enviadas = matricesDe(s.MUESTRAS_CONFIRMADAS);
    const textoEsperado = String(perfil.MATRIZ_MUESTRA || '').trim();
    if (!esperadas.length) {
      const declarado = vacio(s.MUESTRAS_CONFIRMADAS) ? 'No declararon muestras' : `Declararon: ${s.MUESTRAS_CONFIRMADAS}`;
      r.push(sinVerificar('examenes', 'matriz', 'Matriz de muestra', textoEsperado
        ? `${declarado}. El perfil pide: ${textoEsperado}`
        : `${declarado}. El perfil no tiene la matriz registrada en Kea: verifícala a mano.`));
    } else if (vacio(s.MUESTRAS_CONFIRMADAS)) {
      r.push(alerta('examenes', 'matriz', 'Matriz de muestra', `No hay muestras declaradas. El perfil pide: ${textoEsperado}`));
    } else {
      const sobran = enviadas.filter((m) => !esperadas.some((e) => e.id === m.id));
      const coincide = enviadas.some((m) => esperadas.some((e) => e.id === m.id));
      if (!coincide) r.push(error('examenes', 'matriz', 'Matriz de muestra', `Declararon "${s.MUESTRAS_CONFIRMADAS}" y el perfil pide: ${textoEsperado}`));
      else if (sobran.length) r.push(alerta('examenes', 'matriz', 'Matriz de muestra', `"${sobran.map((m) => m.nombre).join(', ')}" no está entre lo que pide el perfil (${textoEsperado}).`));
      else r.push(ok('examenes', 'matriz', 'Matriz de muestra', String(s.MUESTRAS_CONFIRMADAS)));
    }
  }

  if (norm(s.TIPO_SOLICITUD) === 'complementario') {
    const orig = String(s.CODIGO_MUESTRA_ORIGINAL ?? '').trim();
    if (!orig) r.push(error('examenes', 'complementaria', 'Muestra original', 'Es complementaria y no tiene código de muestra original.'));
    else if (!codigos.has(orig)) r.push(alerta('examenes', 'complementaria', 'Muestra original', `No se encontró la muestra original ${orig}.`));
    else r.push(ok('examenes', 'complementaria', 'Muestra original', orig));
  }

  /* ---------- Paciente y propietario correctos ---------- */
  const codPaciente = String(s.PACIENTE ?? '').trim();
  let paciente = null;
  if (!codPaciente) r.push(error('paciente', 'paciente', 'Paciente', 'La solicitud no tiene paciente.'));
  else if (!pacientes) r.push(sinVerificar('paciente', 'paciente', 'Paciente', 'No se pudo leer PACIENTE.'));
  else {
    paciente = pacientes.find((p) => String(p.CODIGO_PACIENTE ?? '').trim() === codPaciente);
    if (!paciente) r.push(error('paciente', 'paciente', 'Paciente', `El paciente ${codPaciente} no existe en PACIENTE.`));
    else if (norm(paciente.ESTADO) === 'inactivo') r.push(error('paciente', 'paciente', 'Paciente', `${paciente.NOMBRE || codPaciente} está inactivo.`));
    else if (nit && !vacio(paciente.VETERINARIA) && soloDigitos(paciente.VETERINARIA) !== nit) {
      r.push(alerta('paciente', 'paciente', 'Paciente', `${paciente.NOMBRE || codPaciente} está registrado en otra veterinaria (${paciente.VETERINARIA}).`));
    } else r.push(ok('paciente', 'paciente', 'Paciente', [paciente.NOMBRE, paciente.ESPECIE, paciente.RAZA].filter((x) => !vacio(x)).join(' · ')));
  }

  // Especie del paciente frente a la del perfil (va en Exámenes: un perfil felino para un perro no es coherente)
  if (paciente && perfil) {
    const delPerfil = especiesPerfil(perfil.ESPECIE);
    const esp = norm(paciente.ESPECIE);
    if (delPerfil.length && esp && esp !== 'otro' && !delPerfil.some((e) => esp.startsWith(e.slice(0, 5)))) {
      r.push(error('examenes', 'especie', 'Especie', `El paciente es ${paciente.ESPECIE} y el perfil es para ${perfil.ESPECIE}.`));
    } else if (delPerfil.length && esp) r.push(ok('examenes', 'especie', 'Especie', `${paciente.ESPECIE} · perfil ${perfil.ESPECIE}`));
  }

  if (paciente) {
    const codProp = String(paciente.PROPIETARIO ?? '').trim();
    if (!codProp) r.push(error('paciente', 'propietario', 'Propietario', 'El paciente no tiene propietario.'));
    else if (!propietarios) r.push(sinVerificar('paciente', 'propietario', 'Propietario', 'No se pudo leer PROPIETARIO.'));
    else {
      const prop = propietarios.find((p) => String(p.CODIGO ?? '').trim() === codProp);
      if (!prop) r.push(error('paciente', 'propietario', 'Propietario', `El propietario ${codProp} no existe en PROPIETARIO.`));
      else if (!nombreCompleto(prop)) r.push(alerta('paciente', 'propietario', 'Propietario', `${codProp} no tiene nombre.`));
      else r.push(ok('paciente', 'propietario', 'Propietario', nombreCompleto(prop)));
    }
  }

  /* ---------- Correo y celular válidos ---------- */
  if (vacio(s.CORREO_REPORTE)) r.push(error('contacto', 'correo', 'Correo del reporte', 'No hay correo para enviar el reporte.'));
  else if (!esCorreo(s.CORREO_REPORTE)) r.push(error('contacto', 'correo', 'Correo del reporte', `"${s.CORREO_REPORTE}" no es un correo válido.`));
  else r.push(ok('contacto', 'correo', 'Correo del reporte', String(s.CORREO_REPORTE).trim()));

  if (vacio(s.TELEFONO_CONTACTO)) r.push(error('contacto', 'celular', 'Celular de contacto', 'No hay teléfono de contacto.'));
  else if (!esCelular(s.TELEFONO_CONTACTO)) {
    const d = soloDigitos(s.TELEFONO_CONTACTO);
    r.push(d.length >= 7
      ? alerta('contacto', 'celular', 'Celular de contacto', `${s.TELEFONO_CONTACTO} no parece un celular (10 dígitos que empiezan por 3).`)
      : error('contacto', 'celular', 'Celular de contacto', `${s.TELEFONO_CONTACTO} no es un número válido.`));
  } else r.push(ok('contacto', 'celular', 'Celular de contacto', String(s.TELEFONO_CONTACTO).trim()));

  /* ---------- Otras revisiones (no están en el formulario de Kea, pero ayudan) ---------- */
  const bruto = numero(s.VALOR_BRUTO);
  const neto = numero(s.VALOR_NETO);
  if (!bruto) r.push(error('otras', 'valor', 'Valor', 'El valor bruto está vacío o en 0.'));
  else if (neto !== null && neto > bruto) r.push(error('otras', 'valor', 'Valor', `El valor neto (${pesos(neto)}) supera al bruto (${pesos(bruto)}).`));
  else if (perfil) {
    const p = precioVigente(precios, idPerfil, s.ZONA, hoy);
    if (p === undefined) r.push(sinVerificar('otras', 'valor', 'Valor', 'No se pudo leer LISTA_PRECIOS.'));
    else if (!p) r.push(alerta('otras', 'valor', 'Valor', `No hay precio vigente para ${idPerfil} en LISTA_PRECIOS.`));
    else if (numero(p.PRECIO_IVA_INCLUIDO) !== bruto) {
      r.push(alerta('otras', 'valor', 'Valor', `Bruto ${pesos(bruto)}; la lista de precios dice ${pesos(numero(p.PRECIO_IVA_INCLUIDO))}.`));
    } else r.push(ok('otras', 'valor', 'Valor', pesos(bruto)));
  } else r.push(ok('otras', 'valor', 'Valor', pesos(bruto)));

  const fToma = String(s.FECHA_TOMA_MUESTRA ?? '').slice(0, 10);
  const fCrea = String(s.FECHA_CREACION ?? '').slice(0, 10) || hoy;
  if (!fToma) r.push(error('otras', 'toma', 'Toma de muestra', 'Falta la fecha de toma.'));
  else if (fToma > hoy) r.push(error('otras', 'toma', 'Toma de muestra', `La fecha de toma (${fToma}) está en el futuro.`));
  else if ((Date.parse(fCrea) - Date.parse(fToma)) / 86400000 > DIAS_TOMA_MAX) {
    r.push(alerta('otras', 'toma', 'Toma de muestra', `La muestra se tomó ${fToma}, más de ${DIAS_TOMA_MAX} días antes de la solicitud.`));
  } else if (vacio(s.HORA_TOMA_MUESTRA)) r.push(alerta('otras', 'toma', 'Toma de muestra', `${fToma}, sin hora de toma.`));
  else r.push(ok('otras', 'toma', 'Toma de muestra', `${fToma} ${String(s.HORA_TOMA_MUESTRA).slice(0, 5)}`));

  if (s.AUTORIZACION_MV !== true && norm(s.AUTORIZACION_MV) !== 'true') {
    r.push(error('otras', 'autorizacion', 'Pago y autorización', 'No hay autorización del médico veterinario.'));
  } else if (vacio(s.MEDIO_PAGO_DECLARADO)) r.push(alerta('otras', 'autorizacion', 'Pago y autorización', 'No hay medio de pago declarado.'));
  else r.push(ok('otras', 'autorizacion', 'Pago y autorización', `Autorizada · ${s.MEDIO_PAGO_DECLARADO}`));

  return { puntos: r, paciente, medico };
}

const resultadoGrupo = (puntos) => {
  if (!puntos.length) return 'sin_verificar';
  if (puntos.some((p) => p.estado === 'error')) return 'error';
  if (puntos.some((p) => p.estado === 'alerta')) return 'alerta';
  if (puntos.every((p) => p.estado === 'sin_verificar')) return 'sin_verificar';
  return 'ok';
};

const resumenSolicitud = (s, { puntos, paciente, medico }, ctx) => {
  const errores = puntos.filter((x) => x.estado === 'error').length;
  const alertas = puntos.filter((x) => x.estado === 'alerta').length;
  const nit = soloDigitos(s.VETERINARIA);
  const prop = paciente && ctx.propietarios?.find((p) => String(p.CODIGO ?? '').trim() === String(paciente.PROPIETARIO ?? '').trim());
  const perfil = ctx.perfiles?.find((p) => p.ID_PERFIL === String(s.PERFIL ?? '').trim());
  const grupos = [...VERIFICACIONES, { id: 'otras', label: 'Otras revisiones' }].map((v) => {
    const delGrupo = puntos.filter((p) => p.grupo === v.id);
    return { ...v, resultado: resultadoGrupo(delGrupo), puntos: delGrupo };
  });
  return {
    id: s.id,
    codigo: s.CODIGO || `#${s.id}`,
    estado: s.ESTADO,
    origen: s.ORIGEN,
    tipo: s.TIPO_SOLICITUD,
    fechaCreacion: s.FECHA_CREACION,
    paciente: s.PACIENTE,
    pacienteNombre: paciente?.NOMBRE || '',
    pacienteEspecie: [paciente?.ESPECIE, paciente?.RAZA, paciente?.SEXO].filter((x) => !vacio(x)).join(' · '),
    propietario: paciente?.PROPIETARIO || '',
    propietarioNombre: nombreCompleto(prop),
    veterinaria: s.VETERINARIA,
    veterinariaNombre: (nit && ctx.veterinarias?.find((v) => soloDigitos(v.NIT) === nit)?.NOMBRE) || '',
    veterinario: s.VETERINARIO,
    veterinarioNombre: medico?.NOMBRE || '',
    sede: s.SEDE,
    zona: s.ZONA,
    ciudad: s.CIUDAD,
    modalidad: s.MODALIDAD,
    direccion: s.DIRECCION_RECOLECCION,
    telefono: s.TELEFONO_CONTACTO,
    correo: s.CORREO_REPORTE,
    perfil: s.PERFIL,
    perfilNombre: s.PERFIL_NOMBRE || perfil?.NOMBRE || '',
    matrizEsperada: perfil?.MATRIZ_MUESTRA || '',
    muestrasConfirmadas: s.MUESTRAS_CONFIRMADAS,
    agentes: s.AGENTES_FINALES,
    valorBruto: numero(s.VALOR_BRUTO),
    valorNeto: numero(s.VALOR_NETO),
    medioPago: s.MEDIO_PAGO_DECLARADO,
    fechaToma: s.FECHA_TOMA_MUESTRA,
    horaToma: s.HORA_TOMA_MUESTRA,
    observaciones: s.OBSERVACIONES,
    codigoMuestraOriginal: s.CODIGO_MUESTRA_ORIGINAL,
    grupos,
    errores,
    alertas,
    sugerencia: errores ? 'no_coherente' : (alertas ? 'revisar' : 'coherente'),
  };
};

async function construir() {
  const avisos = [];
  const [solicitudes, veterinarias, medicos, pacientes, propietarios, perfiles, precios] = await Promise.all([
    keaService.fetchSolicitudesMuestraFromKea(),
    tablaOpcional('KEA_VETERINARIA_URL', 'KEA_VETERINARIA_TOKEN', 'VETERINARIA', avisos),
    tablaOpcional('KEA_MEDICOS_URL', 'KEA_MEDICOS_TOKEN', 'VETERINARIO', avisos),
    tablaOpcional('KEA_BASE_URL', 'KEA_API_TOKEN', 'PACIENTE', avisos),
    tablaOpcional('KEA_PROPIETARIOS_URL', 'KEA_PROPIETARIOS_TOKEN', 'PROPIETARIO', avisos),
    tablaOpcional('KEA_PERFILES_URL', 'KEA_PERFILES_TOKEN', 'PERFIL', avisos),
    tablaOpcional('KEA_LISTA_PRECIOS_URL', 'KEA_LISTA_PRECIOS_TOKEN', 'LISTA_PRECIOS', avisos),
  ]);
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const codigos = new Set(solicitudes.flatMap((s) => [s.CODIGO, s.CODIGO_MUESTRA]).filter(Boolean));
  const ctx = { veterinarias, medicos, pacientes, propietarios, perfiles, precios, codigos, hoy };

  const pendientes = solicitudes
    .filter((s) => ESTADOS_PENDIENTES.includes(norm(s.ESTADO)))
    .sort((a, b) => String(b.FECHA_CREACION || '').localeCompare(String(a.FECHA_CREACION || '')))
    .map((s) => resumenSolicitud(s, revisarSolicitud(s, ctx), ctx));

  return {
    actualizado: new Date().toISOString(),
    total: pendientes.length,
    conteo: {
      coherente: pendientes.filter((p) => p.sugerencia === 'coherente').length,
      revisar: pendientes.filter((p) => p.sugerencia === 'revisar').length,
      no_coherente: pendientes.filter((p) => p.sugerencia === 'no_coherente').length,
    },
    verificaciones: VERIFICACIONES,
    decisiones: DECISIONES,
    solicitudes: pendientes,
    avisos,
    // La decisión todavía no se registra en Kea (ver encabezado)
    decisionHabilitada: false,
  };
}

/** Bandeja de solicitudes por validar, con la revisión automática de cada una */
export async function bandejaCoherencia({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.ts < CACHE_MS) return cache.data;
  enCurso ||= construir()
    .then((data) => { cache = { ts: Date.now(), data }; return data; })
    .finally(() => { enCurso = null; });
  return enCurso;
}
