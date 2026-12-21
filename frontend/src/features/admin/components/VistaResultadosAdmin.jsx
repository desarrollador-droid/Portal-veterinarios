import React, { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Badge, Button, SearchInput, Select, DataTable, Pagination, Modal,
  LoadingState, ErrorState, formatDate, useAdminData, useDebounced, usePaged,
} from './AdminUI.jsx';
import {
  ChartCard, SimpleTable, RankedBars, ShareList, TipRow, WeeklyColumns, BAR_BRAND,
} from './AnaliticaSolicitudes.jsx';

const fmtPct = (n) => `${Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;
const fmtInt = (n) => Number(n || 0).toLocaleString('es-CO');

export function ResultadoBadge({ resultado }) {
  if (resultado === 'positivo') return <Badge color="purple">Positivo</Badge>;
  if (resultado === 'negativo') return <Badge color="slate">Negativo</Badge>;
  return <Badge color="amber">Pendiente</Badge>;
}

/**
 * Proporción de pruebas positivas y negativas (sobre las concluyentes).
 * Barra única al 100 % con etiquetas directas; los pendientes se informan aparte.
 */
export function ResumenPositividad({ resumen, title = 'Positividad de las pruebas', onClick }) {
  if (!resumen) return null;
  const { positivos, negativos, pendientes, concluyentes, porcentajePositivos, porcentajeNegativos, totalPruebas, muestras } = resumen;
  return (
    <Card className={onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}>
      <div onClick={onClick} className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h2 className="font-extrabold text-slate-900 dark:text-white">{title}</h2>
          <span className="text-xs text-slate-500">
            {fmtInt(totalPruebas)} pruebas en {fmtInt(muestras)} muestras · una prueba = un agente en una muestra
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6F2BCC]">Positivos</div>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(porcentajePositivos)}</div>
            <div className="text-xs text-slate-500">{fmtInt(positivos)} pruebas detectadas</div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Negativos</div>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(porcentajeNegativos)}</div>
            <div className="text-xs text-slate-500">{fmtInt(negativos)} pruebas no detectadas</div>
          </div>
        </div>

        {concluyentes > 0 ? (
          <div
            className="flex h-3 w-full gap-[2px] rounded-full overflow-hidden bg-white dark:bg-slate-900"
            role="img"
            aria-label={`Positivos ${fmtPct(porcentajePositivos)}, negativos ${fmtPct(porcentajeNegativos)}`}
          >
            {positivos > 0 && (
              <div className="h-full bg-[#6F2BCC]" style={{ width: `${(positivos / concluyentes) * 100}%` }} title={`Positivos: ${fmtInt(positivos)} (${fmtPct(porcentajePositivos)})`} />
            )}
            {negativos > 0 && (
              <div className="h-full bg-slate-300 dark:bg-slate-600" style={{ width: `${(negativos / concluyentes) * 100}%` }} title={`Negativos: ${fmtInt(negativos)} (${fmtPct(porcentajeNegativos)})`} />
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Aún no hay pruebas con resultado concluyente.</p>
        )}

        <p className="text-xs text-slate-500">
          Porcentajes calculados sobre {fmtInt(concluyentes)} pruebas con resultado.
          {pendientes > 0 && ` ${fmtInt(pendientes)} siguen pendientes y no se cuentan.`}
        </p>
      </div>
    </Card>
  );
}

function ModalInforme({ informe, onClose }) {
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Muestra ${informe.muestra || '—'}`}
      subtitle={[informe.examen, informe.solicitud].filter(Boolean).join(' · ')}
      footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm mb-5">
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Veterinaria</div><div className="font-semibold">{informe.clinicNombre}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Paciente</div><div className="font-semibold">{informe.pacienteNombre || informe.pacienteCodigo || '—'}{informe.pacienteEspecie ? ` · ${informe.pacienteEspecie}` : ''}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Veterinario</div><div className="font-semibold">{informe.veterinario || '—'}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Versión del informe</div><div className="font-semibold">{informe.versionInforme || '—'}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Fecha de solicitud</div><div className="font-semibold">{formatDate(informe.fechaSolicitud)}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Conclusión</div><ResultadoBadge resultado={informe.conclusion} /></div>
      </div>
      <Card>
        <DataTable
          rowKey={(a) => a.id ?? a.agente}
          rows={informe.agentes}
          columns={[
            { key: 'agente', label: 'Agente', render: (a) => <span className="italic font-semibold">{a.agente}</span> },
            { key: 'resultado', label: 'Resultado', render: (a) => <ResultadoBadge resultado={a.resultado} /> },
            { key: 'ct', label: 'Ct', className: 'text-right tabular-nums', render: (a) => (a.ct != null ? a.ct.toLocaleString('es-CO') : '—') },
            { key: 'copias', label: 'Copias/µL', className: 'text-right tabular-nums', render: (a) => (a.copiasUl != null ? fmtInt(a.copiasUl) : '—') },
            { key: 'obs', label: 'Observaciones', render: (a) => a.observaciones || '—' },
          ]}
        />
      </Card>
    </Modal>
  );
}

// ── Filtros de periodo ──────────────────────────────────────────────
const pad2 = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/** Día local (YYYY-MM-DD) de una fecha ISO de Kea, o null */
const dayKey = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : toKey(d);
};
const keyToLabel = (key) => {
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
};

const PERIODOS = [
  { value: 'all', chip: 'Todo' },
  { value: 'hoy', chip: 'Hoy' },
  { value: '7d', chip: '7 días' },
  { value: '30d', chip: '30 días' },
  { value: 'mes', chip: 'Este mes' },
  { value: 'mes_ant', chip: 'Mes anterior' },
  { value: 'anio', chip: 'Este año' },
  { value: 'custom', chip: '📅 Rango' },
];

/** Rango {desde, hasta} (YYYY-MM-DD, inclusivo) de un periodo predefinido */
const rangoDePeriodo = (periodo, custom) => {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  const menosDias = (n) => { const d = new Date(hoy); d.setDate(d.getDate() - n); return toKey(d); };
  switch (periodo) {
    case 'hoy': return { desde: toKey(hoy), hasta: toKey(hoy) };
    case '7d': return { desde: menosDias(6), hasta: toKey(hoy) };
    case '30d': return { desde: menosDias(29), hasta: toKey(hoy) };
    case 'mes': return { desde: toKey(new Date(y, m, 1)), hasta: toKey(hoy) };
    case 'mes_ant': return { desde: toKey(new Date(y, m - 1, 1)), hasta: toKey(new Date(y, m, 0)) };
    case 'anio': return { desde: toKey(new Date(y, 0, 1)), hasta: toKey(hoy) };
    case 'custom': {
      let { desde, hasta } = custom;
      if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];
      return { desde: desde || '', hasta: hasta || '' };
    }
    default: return { desde: '', hasta: '' };
  }
};

/** Mismo cálculo que resultadosService.summarize del backend, sobre los informes filtrados */
const resumir = (informes) => {
  const rows = informes.flatMap((i) => i.agentes.map((a) => ({ ...a, muestra: i.muestra })));
  const positivos = rows.filter((r) => r.resultado === 'positivo').length;
  const negativos = rows.filter((r) => r.resultado === 'negativo').length;
  const pendientes = rows.length - positivos - negativos;
  const concluyentes = positivos + negativos;
  const pct = (n, base) => (base ? Math.round((n / base) * 1000) / 10 : 0);
  const map = new Map();
  rows.forEach((r) => {
    const key = r.agente || 'Sin agente';
    const a = map.get(key) || { agente: key, positivos: 0, negativos: 0, pendientes: 0 };
    if (r.resultado === 'positivo') a.positivos += 1;
    else if (r.resultado === 'negativo') a.negativos += 1;
    else a.pendientes += 1;
    map.set(key, a);
  });
  const porAgente = [...map.values()]
    .map((a) => ({ ...a, total: a.positivos + a.negativos + a.pendientes, porcentajePositivos: pct(a.positivos, a.positivos + a.negativos) }))
    .sort((a, b) => b.total - a.total);
  return {
    totalPruebas: rows.length,
    muestras: new Set(rows.map((r) => r.muestra).filter(Boolean)).size,
    positivos, negativos, pendientes, concluyentes,
    porcentajePositivos: pct(positivos, concluyentes),
    porcentajeNegativos: pct(negativos, concluyentes),
    porAgente,
  };
};

/** CSV (una fila por agente) que Excel en español abre bien: separador ; y BOM UTF-8 */
const exportarCsv = (informes, nombre) => {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const etiqueta = { positivo: 'Detectado', negativo: 'No detectado', pendiente: 'Pendiente' };
  const header = ['Fecha solicitud', 'Muestra', 'Solicitud', 'Veterinaria', 'Veterinario', 'Paciente', 'Especie', 'Examen',
    'Versión informe', 'Estado', 'Conclusión muestra', 'Agentes detectados en la muestra',
    'Agente', 'Resultado agente', 'Ct', 'Copias/µL', 'Observaciones'];
  const lines = [header.join(';')];
  informes.forEach((i) => {
    const nombres = (res) => [...new Set(i.agentes.filter((a) => a.resultado === res).map((a) => a.agente || 'Sin agente'))];
    const detectados = nombres('positivo');
    const pendientes = nombres('pendiente');
    // La conclusión dice qué se detectó, no solo "Detectado"
    const conclusion = detectados.length
      ? `Detectado: ${detectados.join(', ')}`
      : pendientes.length
        ? `Pendiente: ${pendientes.join(', ')}`
        : 'No detectado';
    const base = [
      dayKey(i.fechaSolicitud) || '', i.muestra, i.solicitud, i.clinicNombre, i.veterinario,
      i.pacienteNombre || i.pacienteCodigo, i.pacienteEspecie, i.examen, i.versionInforme,
      i.emitido ? 'Emitido' : 'En proceso', conclusion, detectados.join(', ') || 'Ninguno',
    ];
    const agentes = i.agentes.length ? i.agentes : [{}];
    agentes.forEach((a) => {
      lines.push([...base, a.agente, etiqueta[a.resultado] || '', a.ct ?? '', a.copiasUl ?? '', a.observaciones]
        .map(esc).join(';'));
    });
  });
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

const sortedOptions = (map, allLabel) => [
  { value: 'all', label: allLabel },
  ...[...map.entries()]
    .sort((a, b) => a[1].label.localeCompare(b[1].label, 'es'))
    .map(([value, o]) => ({ value, label: `${o.label} (${o.count})` })),
];

// ── Tablero (mismo estilo que la analítica del dashboard) ─────────────
// Colores: marca para positivos (igual que la barra de positividad), gris para negativos
// y ámbar para pendientes. Validado con validate_palette.js (claro #94a3b8/#d97706/#6F2BCC,
// oscuro #64748b/#d97706/#9a79f2): el gris es neutro a propósito y hay vista de tabla. Texto en tintas de texto.
const BAR_NEG = 'bg-slate-400 dark:bg-slate-500';
const BAR_PEND = 'bg-amber-600 dark:bg-amber-600';
const PARTES_INFORMES = [
  { label: 'Todo negativo', value: (s) => s.negativos, barClass: BAR_NEG },
  { label: 'Con pendientes', value: (s) => s.pendientes, barClass: BAR_PEND },
  { label: 'Con algún positivo', value: (s) => s.positivos, barClass: BAR_BRAND },
];

/** Lunes (YYYY-MM-DD) de la semana de una fecha */
const lunesDe = (value) => {
  if (!value) return null; // new Date(null) sería 1970
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return toKey(l);
};

const contarPor = (rows, keyFn, extra = () => ({})) => {
  const map = new Map();
  rows.forEach((r) => {
    const k = keyFn(r);
    if (!k) return;
    const o = map.get(k) || { nombre: k, total: 0, positivos: 0, ...extra(r) };
    o.total += 1;
    if (r.conclusion === 'positivo') o.positivos += 1;
    map.set(k, o);
  });
  return [...map.values()]
    .map((o) => ({ ...o, tasaPositivos: o.total ? o.positivos / o.total : 0 }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
};

const analizar = (rows, resumen) => {
  const emitidos = rows.filter((i) => i.emitido).length;
  const conPositivo = rows.filter((i) => i.conclusion === 'positivo').length;

  // Tendencia: por semana si el periodo es corto, por mes si es largo (nunca más de ~30 columnas).
  // Se incluyen los periodos vacíos de en medio para que la tendencia no engañe.
  const fechas = rows.map((i) => dayKey(i.fechaSolicitud)).filter(Boolean).sort();
  const spanDias = fechas.length
    ? (new Date(fechas[fechas.length - 1]) - new Date(fechas[0])) / 86400000
    : 0;
  const porMes = spanDias > 7 * 16;
  const bucketDe = (value) => {
    if (porMes) {
      const k = dayKey(value);
      return k ? `${k.slice(0, 7)}-01` : null;
    }
    return lunesDe(value);
  };
  const semMap = new Map();
  rows.forEach((i) => {
    const k = bucketDe(i.fechaSolicitud);
    if (!k) return;
    const s = semMap.get(k) || { semana: k, total: 0, positivos: 0, negativos: 0, pendientes: 0 };
    s.total += 1;
    if (i.conclusion === 'positivo') s.positivos += 1;
    else if (i.conclusion === 'negativo') s.negativos += 1;
    else s.pendientes += 1;
    semMap.set(k, s);
  });
  const claves = [...semMap.keys()].sort();
  let semanas = [];
  if (claves.length) {
    const [y, m, d] = claves[0].split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    const fin = claves[claves.length - 1];
    for (let n = 0; n < 400 && toKey(cur) <= fin; n += 1) {
      const k = toKey(cur);
      semanas.push(semMap.get(k) || { semana: k, total: 0, positivos: 0, negativos: 0, pendientes: 0 });
      if (porMes) cur.setMonth(cur.getMonth() + 1);
      else cur.setDate(cur.getDate() + 7);
    }
    // Un periodo muy largo con meses vacíos: solo los últimos 24 meses
    if (semanas.length > 24) semanas = semanas.slice(-24);
  }

  const examenes = contarPor(rows, (i) => i.examen || 'Sin examen');
  const clinicas = contarPor(rows, (i) => i.clinicNombre);
  const veterinarios = contarPor(rows, (i) => i.veterinario, (i) => ({ clinicNombre: i.clinicNombre }));
  const especies = contarPor(rows, (i) => i.pacienteEspecie || 'Sin especie registrada');
  const agentesDetectados = resumen.porAgente
    .filter((a) => a.positivos > 0)
    .sort((a, b) => b.positivos - a.positivos || b.porcentajePositivos - a.porcentajePositivos);

  // Agente más detectado en cada ubicación. La ubicación (zonaCiudad) la decide el backend:
  // lugar del rescate costero > municipio y departamento del propietario en Kea.
  const ciudadMap = new Map();
  rows.forEach((i) => {
    const ciudad = i.zonaCiudad || 'Sin ubicación del propietario';
    const c = ciudadMap.get(ciudad) || { ciudad, informes: 0, rescateCostero: 0, agentes: new Map() };
    c.informes += 1;
    if (i.zonaOrigen === 'rescate_costero') c.rescateCostero += 1;
    (i.agentes || []).forEach((ag) => {
      if (ag.resultado !== 'positivo' && ag.resultado !== 'negativo') return; // los pendientes no cuentan
      const nombre = ag.agente || 'Sin agente';
      const x = c.agentes.get(nombre) || { agente: nombre, positivos: 0, negativos: 0 };
      if (ag.resultado === 'positivo') x.positivos += 1;
      else x.negativos += 1;
      c.agentes.set(nombre, x);
    });
    ciudadMap.set(ciudad, c);
  });
  const agentesPorCiudad = [...ciudadMap.values()]
    .map((c) => {
      const detectados = [...c.agentes.values()]
        .filter((x) => x.positivos > 0)
        .sort((a, b) => b.positivos - a.positivos || a.agente.localeCompare(b.agente, 'es'));
      const top = detectados[0];
      return {
        ciudad: c.ciudad,
        informes: c.informes,
        rescateCostero: c.rescateCostero,
        positivos: detectados.reduce((s, x) => s + x.positivos, 0),
        topAgente: top
          ? { ...top, pruebas: top.positivos + top.negativos, porcentaje: (top.positivos / (top.positivos + top.negativos)) * 100 }
          : null,
      };
    })
    .sort((a, b) => b.positivos - a.positivos || b.informes - a.informes || a.ciudad.localeCompare(b.ciudad, 'es'));

  return {
    emitidos,
    enProceso: rows.length - emitidos,
    conPositivo,
    pacientes: new Set(rows.map((i) => i.pacienteCodigo || i.pacienteId).filter(Boolean)).size,
    semanas,
    porMes,
    sinFecha: rows.length - fechas.length,
    recortado: claves.length > 0 && semanas.length && semanas[0].semana > claves[0],
    examenes,
    clinicas,
    veterinarios,
    especies,
    agentesDetectados,
    agentesPorCiudad,
    porConclusion: [
      { nombre: 'Con algún positivo', total: conPositivo },
      { nombre: 'Todo negativo', total: rows.filter((i) => i.conclusion === 'negativo').length },
      { nombre: 'Con pendientes', total: rows.filter((i) => i.conclusion === 'pendiente').length },
    ],
    porEstado: [
      { nombre: 'Emitidos', total: emitidos },
      { nombre: 'En proceso', total: rows.length - emitidos },
    ],
  };
};

const pctTxt = (r) => `${Math.round((r || 0) * 100)} %`;

/** "oct 2026" / "octubre de 2026" a partir de YYYY-MM-01 */
const mesLabel = (key, largo = false) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return largo
    ? d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
    : `${d.toLocaleDateString('es-CO', { month: 'short' }).replace('.', '')} ${String(y).slice(2)}`;
};

function Tile({ label, icon, className = '', children }) {
  return (
    <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</span>
        {icon && <span className="text-base opacity-70" aria-hidden="true">{icon}</span>}
      </div>
      {children}
    </div>
  );
}

function Destacado({ icon, label, nombre, detalle, share = 0, italic = false }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-4">
      <div className="shrink-0 w-12 h-12 rounded-xl bg-[#6F2BCC]/10 dark:bg-[#9a79f2]/15 flex items-center justify-center text-2xl" aria-hidden="true">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</div>
        <div className={`text-lg font-black text-slate-900 dark:text-white leading-snug truncate ${italic ? 'italic' : ''}`} title={nombre}>{nombre}</div>
        {detalle && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{detalle}</div>}
        <div className="mt-2 h-1.5 rounded-full bg-[#6F2BCC]/10 dark:bg-[#9a79f2]/15 overflow-hidden">
          <div className={`h-full rounded-full ${BAR_BRAND}`} style={{ width: `${Math.min(100, share * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}

/** Agente más detectado en cada ciudad (o lugar de rescate costero) */
function AgentePorCiudad({ ciudades }) {
  const conPositivo = ciudades.filter((c) => c.topAgente);
  const visibles = conPositivo.slice(0, 6);
  const restantes = conPositivo.length - visibles.length;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex items-center gap-4 mb-3">
        <div className="shrink-0 w-12 h-12 rounded-xl bg-[#6F2BCC]/10 dark:bg-[#9a79f2]/15 flex items-center justify-center text-2xl" aria-hidden="true">🦠</div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Agente más detectado por ubicación</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Según el municipio y departamento donde reside el paciente (los del propietario). Si fue rescatado de zona costera, cuenta el lugar del rescate.
          </div>
        </div>
      </div>

      {visibles.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">No hay pruebas detectadas con estos filtros.</p>
      ) : (
        <ul className="space-y-3">
          {visibles.map((c) => (
            <li key={c.ciudad}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 flex items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate" title={c.ciudad}>{c.ciudad}</span>
                  {c.rescateCostero > 0 && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                      {c.rescateCostero === 1 ? '1 rescate costero' : `${fmtInt(c.rescateCostero)} rescates costeros`}
                    </span>
                  )}
                </span>
                <span className="text-sm font-black italic text-slate-900 dark:text-white truncate text-right" title={c.topAgente.agente}>{c.topAgente.agente}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {fmtInt(c.topAgente.positivos)} positivos de {fmtInt(c.topAgente.pruebas)} pruebas ({fmtPct(c.topAgente.porcentaje)})
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[#6F2BCC]/10 dark:bg-[#9a79f2]/15 overflow-hidden">
                <div className={`h-full rounded-full ${BAR_BRAND}`} style={{ width: `${Math.min(100, c.topAgente.porcentaje)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {restantes > 0 && (
        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          {restantes === 1 ? 'Y 1 ciudad más con positivos.' : `Y ${fmtInt(restantes)} ciudades más con positivos.`}
        </p>
      )}
    </div>
  );
}

function TableroResultados({ rows, resumen, porClinica }) {
  const a = useMemo(() => analizar(rows, resumen), [rows, resumen]);
  const topExamen = a.examenes.find((e) => e.nombre !== 'Sin examen') || a.examenes[0];
  const top = (list) => list.slice(0, 8);

  if (!rows.length) {
    return (
      <Card>
        <p className="px-5 py-10 text-center text-sm text-slate-500">No hay informes con estos filtros. Prueba con otro periodo o veterinaria.</p>
      </Card>
    );
  }

  return (
    <section aria-label="Tablero de resultados" className="space-y-4">
      {/* Indicadores principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Informes" icon="📋">
          <div className="text-4xl font-black text-slate-900 dark:text-white tabular-nums">{fmtInt(rows.length)}</div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">{fmtInt(a.emitidos)} emitidos</span>
            {a.enProceso > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">{fmtInt(a.enProceso)} en proceso</span>}
          </div>
        </Tile>

        <Tile label="Positividad de las pruebas" icon="🧬" className="sm:col-span-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6F2BCC] dark:text-[#b9a3f7]">
                <span className={`w-2 h-2 rounded-full ${BAR_BRAND}`} aria-hidden="true" />Positivos
              </div>
              <div className="text-4xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(resumen.porcentajePositivos)}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{fmtInt(resumen.positivos)} pruebas detectadas</div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span className={`w-2 h-2 rounded-full ${BAR_NEG}`} aria-hidden="true" />Negativos
              </div>
              <div className="text-4xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(resumen.porcentajeNegativos)}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{fmtInt(resumen.negativos)} pruebas no detectadas</div>
            </div>
          </div>
          {resumen.concluyentes > 0 && (
            <div
              className="mt-3 flex h-2.5 w-full gap-[2px] rounded-full overflow-hidden"
              role="img"
              aria-label={`Positivos ${fmtPct(resumen.porcentajePositivos)}, negativos ${fmtPct(resumen.porcentajeNegativos)}`}
            >
              {resumen.positivos > 0 && <div className={BAR_BRAND} style={{ width: `${(resumen.positivos / resumen.concluyentes) * 100}%` }} />}
              {resumen.negativos > 0 && <div className={BAR_NEG} style={{ width: `${(resumen.negativos / resumen.concluyentes) * 100}%` }} />}
            </div>
          )}
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Sobre {fmtInt(resumen.concluyentes)} pruebas con resultado en {fmtInt(resumen.muestras)} muestras
            {resumen.pendientes > 0 && ` · ${fmtInt(resumen.pendientes)} pendientes no se cuentan`}
          </div>
        </Tile>

        <Tile label="Muestras con algún positivo" icon="🔬">
          <div className="text-4xl font-black text-slate-900 dark:text-white tabular-nums">{fmtInt(a.conPositivo)}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {pctTxt(rows.length ? a.conPositivo / rows.length : 0)} de los informes · {fmtInt(a.pacientes)} {a.pacientes === 1 ? 'paciente' : 'pacientes'}
          </div>
        </Tile>
      </div>

      {/* Destacados */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Destacado
          icon="🏆"
          label="Prueba más solicitada"
          nombre={topExamen?.nombre || '—'}
          detalle={topExamen ? `${fmtInt(topExamen.total)} de ${fmtInt(rows.length)} informes (${pctTxt(topExamen.total / rows.length)}) · ${fmtInt(topExamen.positivos)} con algún positivo` : null}
          share={topExamen ? topExamen.total / rows.length : 0}
        />
        <AgentePorCiudad ciudades={a.agentesPorCiudad} />
      </div>

      {/* Tendencia */}
      <ChartCard
        title={a.porMes ? 'Informes por mes' : 'Informes por semana'}
        subtitle={`Conclusión de cada muestra, por ${a.porMes ? 'mes' : 'semana'} de solicitud`}
        footnote={[
          a.recortado && 'Se muestran los últimos 24 meses. Elige un periodo para ver fechas anteriores.',
          a.sinFecha > 0 && (a.sinFecha === 1
            ? '1 informe sin solicitud enlazada no tiene fecha y no aparece en la gráfica.'
            : `${fmtInt(a.sinFecha)} informes sin solicitud enlazada no tienen fecha y no aparecen en la gráfica.`),
        ].filter(Boolean).join(' ') || null}
        table={
          <SimpleTable
            columns={[
              { key: 'semana', label: a.porMes ? 'Mes' : 'Semana del', render: (r) => (a.porMes ? mesLabel(r.semana, true) : keyToLabel(r.semana)) },
              { key: 'total', label: 'Informes', numeric: true },
              { key: 'positivos', label: 'Con positivo', numeric: true },
              { key: 'negativos', label: 'Todo negativo', numeric: true },
              { key: 'pendientes', label: 'Con pendientes', numeric: true },
            ]}
            rows={a.semanas}
          />
        }
      >
        <WeeklyColumns
          semanas={a.semanas}
          parts={PARTES_INFORMES}
          unit="informes"
          emptyText="Sin informes con fecha en este periodo."
          formatLabel={a.porMes ? (k) => mesLabel(k) : undefined}
          tipTitle={a.porMes ? (k) => mesLabel(k, true) : undefined}
        />
      </ChartCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard
          title="Pruebas más solicitadas"
          subtitle="Informes por examen"
          table={
            <SimpleTable
              columns={[
                { key: 'nombre', label: 'Examen' },
                { key: 'total', label: 'Informes', numeric: true },
                { key: 'positivos', label: 'Con positivo', numeric: true },
                { key: 'tasa', label: '% con positivo', numeric: true, render: (r) => pctTxt(r.tasaPositivos) },
              ]}
              rows={a.examenes}
            />
          }
        >
          <RankedBars
            items={top(a.examenes)}
            value={(r) => r.total}
            label={(r) => r.nombre}
            sublabel={(r) => `${fmtInt(r.positivos)} con positivo`}
            tooltip={(r) => (
              <>
                <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                <TipRow label="Informes" value={fmtInt(r.total)} />
                <TipRow label="Con algún positivo" value={`${fmtInt(r.positivos)} (${pctTxt(r.tasaPositivos)})`} />
              </>
            )}
          />
        </ChartCard>

        <ChartCard
          title="Agentes más detectados"
          subtitle="Pruebas positivas por agente"
          footnote="El porcentaje se calcula sobre las pruebas de ese agente con resultado (sin pendientes)."
          table={
            <SimpleTable
              columns={[
                { key: 'agente', label: 'Agente', render: (r) => <span className="italic">{r.agente}</span> },
                { key: 'positivos', label: 'Positivos', numeric: true },
                { key: 'negativos', label: 'Negativos', numeric: true },
                { key: 'pendientes', label: 'Pendientes', numeric: true },
                { key: 'pct', label: '% positivos', numeric: true, render: (r) => fmtPct(r.porcentajePositivos) },
              ]}
              rows={resumen.porAgente}
            />
          }
        >
          <RankedBars
            items={top(a.agentesDetectados)}
            value={(r) => r.positivos}
            label={(r) => <span className="italic">{r.agente}</span>}
            sublabel={(r) => `de ${fmtInt(r.positivos + r.negativos)} · ${fmtPct(r.porcentajePositivos)}`}
            emptyText="Ningún agente detectado en este periodo."
            tooltip={(r) => (
              <>
                <div className="font-bold italic text-slate-900 dark:text-white mb-1">{r.agente}</div>
                <TipRow swatch={BAR_BRAND} label="Positivos" value={fmtInt(r.positivos)} />
                <TipRow swatch={BAR_NEG} label="Negativos" value={fmtInt(r.negativos)} />
                {r.pendientes > 0 && <TipRow swatch={BAR_PEND} label="Pendientes" value={fmtInt(r.pendientes)} />}
                <TipRow label="% positivos" value={fmtPct(r.porcentajePositivos)} />
              </>
            )}
          />
        </ChartCard>

        {porClinica && (
          <ChartCard
            title="Veterinarias con más informes"
            subtitle="Informes por cliente"
            table={
              <SimpleTable
                columns={[
                  { key: 'nombre', label: 'Veterinaria' },
                  { key: 'total', label: 'Informes', numeric: true },
                  { key: 'positivos', label: 'Con positivo', numeric: true },
                  { key: 'tasa', label: '% con positivo', numeric: true, render: (r) => pctTxt(r.tasaPositivos) },
                ]}
                rows={a.clinicas}
              />
            }
          >
            <RankedBars
              items={top(a.clinicas)}
              value={(r) => r.total}
              label={(r) => r.nombre}
              tooltip={(r) => (
                <>
                  <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                  <TipRow label="Informes" value={fmtInt(r.total)} />
                  <TipRow label="Con algún positivo" value={`${fmtInt(r.positivos)} (${pctTxt(r.tasaPositivos)})`} />
                </>
              )}
            />
          </ChartCard>
        )}

        <ChartCard
          title="Médicos que más solicitan"
          subtitle="Informes por médico veterinario"
          table={
            <SimpleTable
              columns={[
                { key: 'nombre', label: 'Médico' },
                { key: 'clinicNombre', label: 'Veterinaria' },
                { key: 'total', label: 'Informes', numeric: true },
                { key: 'positivos', label: 'Con positivo', numeric: true },
              ]}
              rows={a.veterinarios}
            />
          }
        >
          <RankedBars
            items={top(a.veterinarios)}
            value={(r) => r.total}
            label={(r) => r.nombre}
            emptyText="Los informes no registran médico."
            tooltip={(r) => (
              <>
                <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                <TipRow label="Veterinaria" value={r.clinicNombre} />
                <TipRow label="Informes" value={fmtInt(r.total)} />
                <TipRow label="Con algún positivo" value={fmtInt(r.positivos)} />
              </>
            )}
          />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChartCard title="Conclusión de las muestras" subtitle="Un informe por muestra">
          <ShareList items={a.porConclusion} total={rows.length} />
        </ChartCard>
        <ChartCard title="Especies" subtitle={a.pacientes === 1 ? '1 paciente' : `${fmtInt(a.pacientes)} pacientes distintos`}>
          <ShareList items={top(a.especies)} total={rows.length} />
        </ChartCard>
        <ChartCard title="Estado del informe" subtitle="Emitido por el laboratorio o aún en proceso">
          <ShareList items={a.porEstado} total={rows.length} />
        </ChartCard>
      </div>
    </section>
  );
}

const FIELD_LABEL = 'text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400';

/** Conteo de agentes del informe: puntos de color + cifra (detectados / no detectados / pendientes) */
function AgentesMini({ informe: i }) {
  const items = [
    { n: i.positivos, cls: BAR_BRAND, t: 'detectado' },
    { n: i.negativos, cls: BAR_NEG, t: 'no detectado' },
    { n: i.pendientes, cls: BAR_PEND, t: 'pendiente' },
  ].filter((x) => x.n > 0);
  if (!items.length) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex items-center gap-2.5 text-xs tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap"
      title={items.map((x) => `${x.n} ${x.t}${x.n > 1 ? 's' : ''}`).join(' · ')}>
      {items.map((x) => (
        <span key={x.t} className="inline-flex items-center gap-1">
          <span className={`w-2 h-2 rounded-full ${x.cls}`} aria-hidden="true" />
          {x.n}
          <span className="sr-only"> {x.t}</span>
        </span>
      ))}
    </div>
  );
}

function Campo({ label, className = '', children }) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className={FIELD_LABEL}>{label}</span>
      {children}
    </label>
  );
}

/* ---------------------- buscador de veterinaria ---------------------- */

const normBusqueda = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
const soloDigitos = (s) => String(s || '').replace(/\D/g, '');

/** ¿El texto escrito identifica esta veterinaria? (nombre, NIT con o sin puntos/dígito, ciudad, correo…) */
const coincideTexto = (textos, nits, q) => {
  const t = normBusqueda(q);
  if (!t) return true;
  if (textos.some((x) => normBusqueda(x).includes(t))) return true;
  const d = soloDigitos(q);
  if (d.length >= 4) {
    return nits.some((n) => {
      const nd = soloDigitos(n);
      return nd && (nd.includes(d) || (nd.length >= 6 && d.startsWith(nd)));
    });
  }
  return false;
};

/**
 * Campo para escribir lo que identifique a la veterinaria. Sugiere todas las registradas
 * (tengan o no informes); al elegir una se filtra por ella exactamente. Sin elegir, el texto
 * escrito filtra los informes cuyo nombre o NIT coincidan.
 */
function BuscadorVeterinaria({ id, directorio, seleccion, onSeleccion, texto, onTexto }) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const sugerencias = useMemo(() => {
    const lista = texto.trim()
      ? directorio.filter((c) => coincideTexto(c.textos, c.nits, texto))
      : directorio;
    return lista.slice(0, 8);
  }, [directorio, texto]);
  const total = texto.trim() ? directorio.filter((c) => coincideTexto(c.textos, c.nits, texto)).length : directorio.length;

  const elegir = (c) => {
    onSeleccion(c);
    onTexto('');
    setAbierto(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, sugerencias.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && abierto && sugerencias[activo]) { e.preventDefault(); elegir(sugerencias[activo]); }
    else if (e.key === 'Escape') setAbierto(false);
  };

  if (seleccion) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#6F2BCC]/40 bg-[#6F2BCC]/[0.04] dark:bg-[#6F2BCC]/10 text-sm min-w-0">
        <span aria-hidden="true">🏥</span>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-slate-900 dark:text-white truncate">{seleccion.nombre}</div>
          {(seleccion.nit || seleccion.ciudad) && (
            <div className="text-[11px] text-slate-500 truncate">{[seleccion.nit && `NIT ${seleccion.nit}`, seleccion.ciudad].filter(Boolean).join(' · ')}</div>
          )}
        </div>
        <button type="button" onClick={() => onSeleccion(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer px-1" aria-label="Quitar veterinaria">✕</button>
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        value={texto}
        onChange={(e) => { onTexto(e.target.value); setAbierto(true); setActivo(0); }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onKeyDown={onKeyDown}
        placeholder="Nombre, NIT, ciudad o correo…"
        autoComplete="off"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={`${id}-lista`}
        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] outline-none"
      />
      {abierto && (
        <ul id={`${id}-lista`} role="listbox" className="absolute z-30 mt-1 w-full max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1">
          {sugerencias.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-slate-500">
              Ninguna veterinaria registrada coincide. {texto.trim() && 'Se filtran los informes con ese nombre o NIT.'}
            </li>
          ) : sugerencias.map((c, idx) => (
            <li key={c.key} role="option" aria-selected={idx === activo}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(c)}
                onMouseEnter={() => setActivo(idx)}
                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 cursor-pointer ${idx === activo ? 'bg-[#6F2BCC]/[0.07] dark:bg-[#6F2BCC]/20' : ''}`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{c.nombre}</span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {[c.nit ? `NIT ${c.nit}` : 'Sin NIT', c.ciudad].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={`shrink-0 text-[11px] font-bold tabular-nums ${c.informes ? 'text-[#6F2BCC] dark:text-[#b9a3f7]' : 'text-slate-400'}`}>
                  {c.informes ? `${fmtInt(c.informes)} informe${c.informes === 1 ? '' : 's'}` : 'Sin informes'}
                </span>
              </button>
            </li>
          ))}
          {total > sugerencias.length && (
            <li className="px-3 py-1.5 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800">
              {fmtInt(total - sugerencias.length)} más: escribe más para acotar
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

const dateInputClass ='px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] outline-none';

export default function VistaResultadosAdmin() {
  const [search, setSearch] = useState('');
  const [resultado, setResultado] = useState('all');
  const [clinica, setClinica] = useState(null); // veterinaria elegida del directorio
  const [clinicaTexto, setClinicaTexto] = useState(''); // lo escrito sin elegir (nombre, NIT…)
  const clinicaTextoDeb = useDebounced(clinicaTexto);
  const [veterinario, setVeterinario] = useState('all');
  const [examen, setExamen] = useState('all');
  const [estado, setEstado] = useState('all');
  const [periodo, setPeriodo] = useState('all');
  const [custom, setCustom] = useState({ desde: '', hasta: '' });
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData((force) => adminApi.getResultados(force ? { force: true } : {}), []);
  const all = data?.informes || [];

  const rango = useMemo(() => rangoDePeriodo(periodo, custom), [periodo, custom]);

  // Informes dentro del periodo: de aquí salen las opciones de los demás filtros
  const enPeriodo = useMemo(() => {
    if (!rango.desde && !rango.hasta) return all;
    return all.filter((i) => {
      const k = dayKey(i.fechaSolicitud);
      if (!k) return false;
      if (rango.desde && k < rango.desde) return false;
      if (rango.hasta && k > rango.hasta) return false;
      return true;
    });
  }, [all, rango]);

  // Directorio completo de veterinarias registradas (no solo las que ya tienen informes)
  const { data: clinicsData } = useAdminData(() => adminApi.getClinics({}), []);
  const directorio = useMemo(() => {
    const porNit = (i) => soloDigitos(i.veterinariaNit || i.solicitudNit);
    const conteo = new Map();
    enPeriodo.forEach((i) => {
      const k = i.clinicId || (porNit(i) && `nit:${porNit(i)}`);
      if (k) conteo.set(k, (conteo.get(k) || 0) + 1);
    });
    const lista = [];
    const vistos = new Set();
    (clinicsData || []).forEach((c) => {
      const nit = soloDigitos(c.nit || c.cedula);
      vistos.add(c.id);
      if (nit) vistos.add(`nit:${nit}`);
      lista.push({
        key: c.id,
        id: c.id,
        nombre: c.nombre,
        nit,
        ciudad: c.recoleccion?.ciudad || c.ciudad || '',
        nits: [c.nit, c.cedula].filter(Boolean),
        textos: [c.nombre, c.nombreVeterinaria, c.nombreMedico, c.razonSocial, c.recoleccion?.ciudad, c.ciudad,
          c.email, c.correo, c.correos?.resultados, c.correos?.facturacion, c.codigoIngreso, c.intakeCode],
        informes: (conteo.get(c.id) || 0) + (nit ? conteo.get(`nit:${nit}`) || 0 : 0),
      });
    });
    // Veterinarias que aparecen en informes pero no están en el directorio (p. ej. solo con NIT)
    all.forEach((i) => {
      const nit = porNit(i);
      const k = i.clinicId || (nit && `nit:${nit}`);
      if (!k || vistos.has(k) || (nit && vistos.has(`nit:${nit}`))) return;
      vistos.add(k);
      lista.push({
        key: k, id: i.clinicId || null, nombre: i.clinicNombre, nit, ciudad: '',
        nits: [nit], textos: [i.clinicNombre], informes: conteo.get(k) || 0,
      });
    });
    return lista.sort((a, b) => b.informes - a.informes || String(a.nombre).localeCompare(String(b.nombre), 'es'));
  }, [clinicsData, all, enPeriodo]);
  const directorioPorId = useMemo(() => new Map(directorio.filter((c) => c.id).map((c) => [c.id, c])), [directorio]);

  const deClinica = useMemo(() => {
    if (clinica) {
      return enPeriodo.filter((i) => (clinica.id && i.clinicId === clinica.id)
        || (clinica.nit && soloDigitos(i.veterinariaNit || i.solicitudNit) === clinica.nit));
    }
    if (!clinicaTextoDeb.trim()) return enPeriodo;
    return enPeriodo.filter((i) => {
      const d = i.clinicId ? directorioPorId.get(i.clinicId) : null;
      return coincideTexto([i.clinicNombre, ...(d?.textos || [])], [i.veterinariaNit, i.solicitudNit, ...(d?.nits || [])], clinicaTextoDeb);
    });
  }, [enPeriodo, clinica, clinicaTextoDeb, directorioPorId]);

  const vetOptions = useMemo(() => {
    const map = new Map();
    deClinica.forEach((i) => {
      if (!i.veterinario) return;
      const o = map.get(i.veterinario) || { label: i.veterinario, count: 0 };
      o.count += 1;
      map.set(i.veterinario, o);
    });
    return sortedOptions(map, 'Todos');
  }, [deClinica]);

  const examenOptions = useMemo(() => {
    const map = new Map();
    deClinica.forEach((i) => {
      if (!i.examen) return;
      const o = map.get(i.examen) || { label: i.examen, count: 0 };
      o.count += 1;
      map.set(i.examen, o);
    });
    return sortedOptions(map, 'Todos');
  }, [deClinica]);

  // Si al cambiar de clínica o de periodo el veterinario/examen elegido ya no existe, se vuelve a "todos"
  useEffect(() => {
    if (veterinario !== 'all' && !vetOptions.some((o) => o.value === veterinario)) setVeterinario('all');
  }, [vetOptions, veterinario]);
  useEffect(() => {
    if (examen !== 'all' && !examenOptions.some((o) => o.value === examen)) setExamen('all');
  }, [examenOptions, examen]);

  const rows = useMemo(() => {
    let list = deClinica;
    if (veterinario !== 'all') list = list.filter((i) => i.veterinario === veterinario);
    if (examen !== 'all') list = list.filter((i) => i.examen === examen);
    if (estado === 'emitido') list = list.filter((i) => i.emitido);
    if (estado === 'proceso') list = list.filter((i) => !i.emitido);
    if (resultado !== 'all') list = list.filter((i) => i.conclusion === resultado);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((i) =>
        [i.muestra, i.solicitud, i.clinicNombre, i.pacienteNombre, i.pacienteCodigo, i.examen, i.veterinario, ...i.agentes.map((a) => a.agente)]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [deClinica, veterinario, examen, estado, resultado, debouncedSearch]);

  const resumen = useMemo(() => resumir(rows), [rows]);
  const { page, setPage, totalPages, pageRows } = usePaged(rows);

  const textoClinica = clinicaTexto.trim();
  const clinicaLabel = clinica ? clinica.nombre : textoClinica ? `Veterinaria: “${textoClinica}”` : 'Todas las veterinarias';
  const hayClinica = Boolean(clinica || textoClinica);
  const quitarClinica = () => { setClinica(null); setClinicaTexto(''); };
  const periodoLabel = !rango.desde && !rango.hasta
    ? 'Todas las fechas'
    : rango.desde === rango.hasta
      ? keyToLabel(rango.desde)
      : `${rango.desde ? keyToLabel(rango.desde) : 'Inicio'} – ${rango.hasta ? keyToLabel(rango.hasta) : 'hoy'}`;
  const hayFiltros = search || resultado !== 'all' || hayClinica || veterinario !== 'all' || examen !== 'all' || estado !== 'all' || periodo !== 'all';

  const labelDe = (opts, v) => String(opts.find((o) => o.value === v)?.label || v).replace(/ \(\d+\)$/, '');
  const chips = [
    hayClinica && { key: 'clinica', label: clinicaLabel, quitar: quitarClinica },
    veterinario !== 'all' && { key: 'vet', label: `Médico: ${veterinario}`, quitar: () => setVeterinario('all') },
    examen !== 'all' && { key: 'examen', label: labelDe(examenOptions, examen), quitar: () => setExamen('all') },
    estado !== 'all' && { key: 'estado', label: estado === 'emitido' ? 'Emitidos' : 'En proceso', quitar: () => setEstado('all') },
    resultado !== 'all' && { key: 'res', label: { positivo: 'Con algún positivo', negativo: 'Todo negativo', pendiente: 'Con pendientes' }[resultado], quitar: () => setResultado('all') },
    search.trim() && { key: 'q', label: `“${search.trim()}”`, quitar: () => setSearch('') },
  ].filter(Boolean);

  const limpiar = () => {
    setSearch(''); setResultado('all'); quitarClinica(); setVeterinario('all');
    setExamen('all'); setEstado('all'); setPeriodo('all'); setCustom({ desde: '', hasta: '' });
  };

  const descargar = () => {
    const partes = ['informes', clinica ? slug(clinica.nombre) : textoClinica ? slug(textoClinica) : 'todas', rango.desde || 'inicio', rango.hasta || toKey(new Date())];
    exportarCsv(rows, `${partes.filter(Boolean).join('_')}.csv`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Resultados emitidos"
        subtitle="Informes qPCR por muestra y agente. Filtra por veterinaria, periodo, veterinario, examen o estado."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={descargar} disabled={!rows.length}>⬇ Exportar CSV</Button>
            <Button variant="secondary" onClick={() => reload(true)} disabled={loading}>↻ Actualizar</Button>
          </div>
        )}
      />

      {error && <ErrorState message={error} onRetry={() => reload(true)} />}
      {loading && !data && <LoadingState text="Consultando resultados..." />}

      {data && (
        <>
          <Card>
            {/* Periodo: chips en una fila, como en la analítica del resumen */}
            <div className="px-5 pt-4 pb-3 flex flex-wrap items-center gap-3 border-b border-slate-100 dark:border-slate-800">
              <span className={FIELD_LABEL}>Periodo</span>
              <div role="group" aria-label="Periodo" className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70">
                {PERIODOS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setPeriodo(p.value)}
                    aria-pressed={periodo === p.value}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      periodo === p.value
                        ? 'bg-white dark:bg-slate-900 text-[#6F2BCC] dark:text-[#b9a3f7] shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {p.chip}
                  </button>
                ))}
              </div>
              {periodo === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label="Desde" type="date" value={custom.desde} max={custom.hasta || undefined}
                    onChange={(e) => setCustom((c) => ({ ...c, desde: e.target.value }))} className={dateInputClass} />
                  <span className="text-slate-400 text-sm">→</span>
                  <input aria-label="Hasta" type="date" value={custom.hasta} min={custom.desde || undefined}
                    onChange={(e) => setCustom((c) => ({ ...c, hasta: e.target.value }))} className={dateInputClass} />
                </div>
              )}
            </div>

            {/* Demás filtros, con su etiqueta */}
            <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="flex flex-col gap-1.5 min-w-0 lg:col-span-2">
                <label htmlFor="filtro-veterinaria" className={FIELD_LABEL}>Veterinaria</label>
                <BuscadorVeterinaria
                  id="filtro-veterinaria"
                  directorio={directorio}
                  seleccion={clinica}
                  onSeleccion={setClinica}
                  texto={clinicaTexto}
                  onTexto={setClinicaTexto}
                />
              </div>
              <Campo label="Veterinario">
                <Select value={veterinario} onChange={setVeterinario} options={vetOptions} className="w-full" />
              </Campo>
              <Campo label="Examen">
                <Select value={examen} onChange={setExamen} options={examenOptions} className="w-full" />
              </Campo>
              <Campo label="Estado">
                <Select
                  value={estado}
                  onChange={setEstado}
                  className="w-full"
                  options={[
                    { value: 'all', label: 'Todos' },
                    { value: 'emitido', label: 'Emitidos' },
                    { value: 'proceso', label: 'En proceso' },
                  ]}
                />
              </Campo>
              <Campo label="Resultado">
                <Select
                  value={resultado}
                  onChange={setResultado}
                  className="w-full"
                  options={[
                    { value: 'all', label: 'Todos' },
                    { value: 'positivo', label: 'Con algún positivo' },
                    { value: 'negativo', label: 'Todo negativo' },
                    { value: 'pendiente', label: 'Con pendientes' },
                  ]}
                />
              </Campo>
            </div>

            {/* Lo que se está viendo */}
            <div className="px-5 py-3 flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800/40 rounded-b-2xl border-t border-slate-100 dark:border-slate-800 text-sm">
              <span className="text-slate-600 dark:text-slate-300 mr-1">
                <span className="font-black text-slate-900 dark:text-white">{fmtInt(rows.length)}</span> informes · {periodoLabel}
                {periodo === 'custom' && !custom.desde && !custom.hasta && <span className="text-slate-500"> (elige las fechas)</span>}
              </span>
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.quitar}
                  title="Quitar este filtro"
                  className="inline-flex items-center gap-1.5 max-w-[260px] px-2.5 py-1 rounded-full text-xs font-semibold bg-[#6F2BCC]/10 text-[#5b20a8] dark:bg-[#9a79f2]/15 dark:text-[#c9b6fa] hover:bg-[#6F2BCC]/20 cursor-pointer"
                >
                  <span className="truncate">{c.label}</span>
                  <span aria-hidden="true">✕</span>
                </button>
              ))}
              {hayFiltros && (
                <button type="button" onClick={limpiar} className="ml-auto text-xs font-bold text-[#6F2BCC] dark:text-[#b9a3f7] hover:underline cursor-pointer">
                  Limpiar todo
                </button>
              )}
            </div>
          </Card>

          <TableroResultados rows={rows} resumen={resumen} porClinica={!clinica} />

          <Card>
            <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="mr-auto">
                <h2 className="font-extrabold text-slate-900 dark:text-white">Informes</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Haz clic en una fila para ver el detalle por agente</p>
              </div>
              <div className="w-full sm:w-auto sm:min-w-[360px] flex">
                <SearchInput value={search} onChange={setSearch} placeholder="Buscar muestra, paciente, agente, médico..." />
              </div>
            </div>
            <DataTable
              rowKey={(i) => i.muestra || i.solicitud}
              rows={pageRows}
              onRowClick={setSelected}
              emptyText="No se encontraron resultados con esos filtros."
              columns={[
                { key: 'muestra', label: 'Muestra', render: (i) => <div><div className="font-mono text-xs font-bold">{i.muestra || '—'}</div>{i.solicitud && <div className="text-[11px] text-slate-500 font-mono">{i.solicitud}</div>}</div> },
                { key: 'fecha', label: 'Fecha', render: (i) => <span className="whitespace-nowrap">{formatDate(i.fechaSolicitud)}</span> },
                { key: 'clinica', label: 'Veterinaria', render: (i) => <span className="truncate block max-w-[200px]">{i.clinicNombre}</span> },
                { key: 'paciente', label: 'Paciente', render: (i) => i.pacienteNombre || i.pacienteCodigo || '—' },
                { key: 'examen', label: 'Examen', render: (i) => <span className="truncate block max-w-[180px]">{i.examen || '—'}</span> },
                { key: 'agentes', label: 'Agentes', render: (i) => <AgentesMini informe={i} /> },
                { key: 'conclusion', label: 'Resultado', render: (i) => (
                  <div className="flex flex-col items-start gap-1">
                    <ResultadoBadge resultado={i.conclusion} />
                    {!i.emitido && <span className="text-[10px] font-semibold text-slate-500">En proceso</span>}
                  </div>
                ) },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </Card>
        </>
      )}

      {selected && <ModalInforme informe={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
