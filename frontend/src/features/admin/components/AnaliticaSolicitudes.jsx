import React, { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import { Card, LoadingState, ErrorState, formatMoney, useAdminData } from './AdminUI.jsx';

/*
 * Analítica de solicitudes del dashboard del administrador.
 * Colores validados (validate_palette.js) contra la superficie de las tarjetas:
 *   claro  (#ffffff): marca #6F2BCC · canceladas #dc3c3d
 *   oscuro (#0f172a): marca #9a79f2 · canceladas #eb6263
 * Texto siempre en tintas de texto; el color va solo en las marcas.
 */
export const BAR_BRAND = 'bg-[#6F2BCC] dark:bg-[#9a79f2]';
const BAR_CANCEL = 'bg-[#dc3c3d] dark:bg-[#eb6263]';

const PERIODOS = [
  { id: 7, label: 'Últimos 7 días' },
  { id: 30, label: 'Últimos 30 días' },
  { id: 90, label: 'Últimos 90 días' },
  { id: 365, label: 'Último año' },
  { id: null, label: 'Todo' },
];

const fmtInt = (n) => Number(n || 0).toLocaleString('es-CO');
const fmtPct = (r) => `${Math.round((r || 0) * 100)} %`;
const fmtCompactMoney = (n) => {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `$${(v / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  if (v >= 1_000) return `$${Math.round(v / 1_000).toLocaleString('es-CO')} mil`;
  return `$${fmtInt(v)}`;
};
const fmtWeek = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
};
const fmtLongDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** true en pantallas de celular (< 640 px) */
function useIsNarrow() {
  const query = '(max-width: 639px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

/* ---------------------------------------------------------------- tooltip */

function useTooltip() {
  const [tip, setTip] = useState(null);
  const containerRef = useRef(null);

  const place = (target, clientX, clientY, content) => {
    const box = containerRef.current?.getBoundingClientRect();
    if (!box) return;
    let x = clientX;
    let y = clientY;
    if (x == null) {
      const r = target.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top;
    }
    setTip({ x: x - box.left, y: y - box.top, content, width: box.width });
  };

  const bind = (content) => ({
    onPointerMove: (e) => place(e.currentTarget, e.clientX, e.clientY, content),
    onPointerLeave: () => setTip(null),
    onFocus: (e) => place(e.currentTarget, null, null, content),
    onBlur: () => setTip(null),
  });

  const node = tip ? (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 min-w-[180px] max-w-[260px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg px-3 py-2 text-xs"
      style={{
        left: Math.min(Math.max(tip.x + 12, 8), Math.max(8, tip.width - 268)),
        top: tip.y + 14,
      }}
    >
      {tip.content}
    </div>
  ) : null;

  return { containerRef, bind, node };
}

export function TipRow({ swatch, label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
        {swatch && <span className={`inline-block w-3 h-0.5 rounded-full ${swatch}`} aria-hidden="true" />}
        {label}
      </span>
      <strong className="text-slate-900 dark:text-white tabular-nums">{value}</strong>
    </div>
  );
}

/* ----------------------------------------------------------- piezas base */

export function KpiTile({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">{value}</div>
      {hint && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

export function ChartCard({ title, subtitle, children, table, footnote }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="font-extrabold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {table && (
          <button
            type="button"
            onClick={() => setShowTable((s) => !s)}
            aria-pressed={showTable}
            className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {showTable ? 'Ver gráfica' : 'Ver tabla'}
          </button>
        )}
      </div>
      <div className="px-5 py-4 flex-1">{showTable && table ? table : children}</div>
      {footnote && <div className="px-5 pb-4 -mt-1 text-[11px] text-slate-500 dark:text-slate-400">{footnote}</div>}
    </Card>
  );
}

export function SimpleTable({ columns, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            {columns.map((c) => (
              <th key={c.key} className={`py-2 pr-3 font-bold ${c.numeric ? 'text-right' : ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
              {columns.map((c) => (
                <td key={c.key} className={`py-2 pr-3 text-slate-700 dark:text-slate-200 ${c.numeric ? 'text-right tabular-nums' : ''}`}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={columns.length} className="py-6 text-center text-slate-400">Sin datos en este periodo.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Barras horizontales ordenadas (una sola serie): nombre, barra y un único valor al final.
 * El detalle adicional vive en el tooltip y en la vista de tabla.
 */
export function RankedBars({ items, value, barClass = BAR_BRAND, label, sublabel, tooltip, formatValue = fmtInt, emptyText = 'Sin datos en este periodo.' }) {
  const { containerRef, bind, node } = useTooltip();
  const max = Math.max(1, ...items.map(value));
  if (items.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">{emptyText}</p>;

  return (
    <div ref={containerRef} className="relative">
      <ol className="space-y-2.5">
        {items.map((it, i) => {
          const v = value(it);
          const pct = Math.max((v / max) * 100, v > 0 ? 1.5 : 0);
          return (
            <li
              key={i}
              tabIndex={0}
              {...bind(tooltip(it))}
              className="group rounded-lg -mx-1.5 px-1.5 py-1 outline-none hover:bg-slate-50 dark:hover:bg-slate-800/60 focus-visible:ring-2 focus-visible:ring-[#6F2BCC]/40 cursor-default"
            >
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">
                  <span className="text-slate-400 mr-1.5 tabular-nums">{i + 1}.</span>{label(it)}
                </span>
                {sublabel && <span className="shrink-0 text-slate-500 dark:text-slate-400">{sublabel(it)}</span>}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-3">
                  <div
                    className={`h-3 rounded-r-[4px] ${barClass} transition-[filter] group-hover:brightness-110`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-xs font-bold text-slate-900 dark:text-white tabular-nums">{formatValue(v)}</span>
              </div>
            </li>
          );
        })}
      </ol>
      {node}
    </div>
  );
}

const PARTES_SOLICITUDES = [
  { label: 'Activas', value: (s) => s.total - s.canceladas, barClass: BAR_BRAND },
  { label: 'Canceladas', value: (s) => s.canceladas, barClass: BAR_CANCEL },
];

/**
 * Columnas apiladas por semana, una sola escala. `parts` va de abajo hacia arriba
 * (por defecto: activas en marca + canceladas en rojo).
 */
export function WeeklyColumns({
  semanas,
  parts = PARTES_SOLICITUDES,
  unit = 'solicitudes',
  emptyText = 'Sin solicitudes en este periodo.',
  formatLabel = fmtWeek,
  tipTitle = (k) => `Semana del ${fmtWeek(k)}`,
}) {
  const { containerRef, bind, node } = useTooltip();
  const isNarrow = useIsNarrow();
  const maxTotal = Math.max(0, ...semanas.map((s) => s.total));
  // Escala "redonda": 4 intervalos de un paso limpio (1, 2, 5, 10, 20, 25, 50…)
  const tickStep = (() => {
    const raw = Math.max(1, maxTotal / 4);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = [1, 2, 2.5, 5, 10].find((x) => x * mag >= raw) || 10;
    return Math.max(1, Math.round(f * mag));
  })();
  const niceMax = tickStep * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * tickStep);
  // En celular caben menos etiquetas en el eje X sin que se monten
  const labelEvery = Math.max(1, Math.ceil(semanas.length / (isNarrow ? 4 : 10)));
  const PLOT_H = 180;

  if (semanas.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">{emptyText}</p>;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative w-8 shrink-0" style={{ height: PLOT_H }}>
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums"
              style={{ top: PLOT_H - (t / niceMax) * PLOT_H }}
            >
              {fmtInt(t)}
            </span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          <div className="relative" style={{ height: PLOT_H }}>
            {ticks.map((t) => (
              <div
                key={t}
                className={`absolute inset-x-0 h-px ${t === 0 ? 'bg-slate-300 dark:bg-slate-600' : 'bg-slate-100 dark:bg-slate-800'}`}
                style={{ top: PLOT_H - (t / niceMax) * PLOT_H }}
              />
            ))}
            <div className={`absolute inset-0 flex items-end justify-around ${semanas.length > 30 ? 'gap-px' : 'gap-1'}`}>
              {semanas.map((s) => {
                const vals = parts.map((p) => ({ ...p, v: p.value(s) }));
                // De arriba hacia abajo para pintar; solo las partes con valor
                const visibles = vals.filter((p) => p.v > 0).reverse();
                return (
                  <div
                    key={s.semana}
                    tabIndex={0}
                    aria-label={`${tipTitle(s.semana)}: ${s.total} ${unit}, ${vals.map((p) => `${p.v} ${p.label.toLowerCase()}`).join(', ')}`}
                    {...bind(
                      <>
                        <div className="font-bold text-slate-900 dark:text-white mb-1">{tipTitle(s.semana)}</div>
                        <TipRow label="Total" value={fmtInt(s.total)} />
                        {vals.slice().reverse().map((p) => (
                          <TipRow key={p.label} swatch={p.barClass} label={p.label} value={fmtInt(p.v)} />
                        ))}
                      </>
                    )}
                    className="group relative h-full flex-1 flex flex-col justify-end items-center outline-none focus-visible:bg-[#6F2BCC]/5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="w-full max-w-[24px] flex flex-col items-stretch group-hover:brightness-110">
                      {visibles.map((p, i) => (
                        <React.Fragment key={p.label}>
                          {i > 0 && <div className="h-[2px] bg-white dark:bg-slate-900" />}
                          <div
                            className={`${p.barClass} ${i === 0 ? 'rounded-t-[4px]' : ''}`}
                            style={{ height: Math.max((p.v / niceMax) * PLOT_H, 2) }}
                          />
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Eje X */}
          <div className="flex justify-around gap-1 mt-1.5">
            {semanas.map((s, i) => (
              <span key={s.semana} className="flex-1 text-center text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap overflow-visible">
                {i % labelEvery === 0 ? formatLabel(s.semana) : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      {/* Leyenda */}
      <div className="flex items-center gap-4 mt-3 text-xs text-slate-600 dark:text-slate-300">
        {parts.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${p.barClass}`} aria-hidden="true" />{p.label}</span>
        ))}
      </div>
      {node}
    </div>
  );
}

/** Reparto de un total en pocas partes (meter list): nombre, barra fina y cifra. */
export function ShareList({ items, total }) {
  if (!items.length) return <p className="text-sm text-slate-400 py-2">Sin datos.</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((it) => {
        const pct = total ? it.total / total : 0;
        return (
          <li key={it.nombre}>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{it.nombre}</span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">{fmtInt(it.total)} · {fmtPct(pct)}</span>
            </div>
            <div className="h-2 rounded-full bg-[#6F2BCC]/10 dark:bg-[#9a79f2]/15 overflow-hidden">
              <div className={`h-full rounded-full ${BAR_BRAND}`} style={{ width: `${pct * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------ principal */

export default function AnaliticaSolicitudes({ onNavigate }) {
  const [dias, setDias] = useState(30);
  const { data, loading, error, reload } = useAdminData(() => adminApi.getAnalytics(dias), [dias]);

  const rango = useMemo(() => {
    if (!data) return '';
    return `${fmtLongDate(data.desde)} – ${fmtLongDate(data.hasta)}`;
  }, [data]);

  return (
    <section aria-labelledby="analitica-titulo" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="analitica-titulo" className="text-lg font-black text-slate-900 dark:text-white">Analítica de solicitudes</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{rango || 'Cargando periodo…'}</p>
        </div>
        {/* Filtro de periodo: una sola fila que aplica a todo el bloque */}
        <div role="group" aria-label="Periodo" className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70">
          {PERIODOS.map((p) => (
            <button
              key={String(p.id)}
              type="button"
              onClick={() => setDias(p.id)}
              aria-pressed={dias === p.id}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                dias === p.id
                  ? 'bg-white dark:bg-slate-900 text-[#6F2BCC] dark:text-[#b9a3f7] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => reload()} />}
      {loading && !data && <LoadingState />}

      {data && (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* Indicadores */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <KpiTile
              label="Solicitudes"
              value={fmtInt(data.kpis.total)}
              hint={`${fmtInt(data.kpis.enCurso)} en curso · ${fmtInt(data.kpis.finalizadas)} con resultado`}
            />
            <KpiTile
              label="Tasa de cancelación"
              value={fmtPct(data.kpis.tasaCancelacion)}
              hint={`${fmtInt(data.kpis.canceladas)} canceladas`}
            />
            <KpiTile
              label="Valor de solicitudes activas"
              value={fmtCompactMoney(data.kpis.valorTotal)}
              hint="Sin contar canceladas"
            />
            <KpiTile
              label="Ticket promedio"
              value={fmtCompactMoney(data.kpis.ticketPromedio)}
              hint="Por solicitud con valor"
            />
            <KpiTile
              label="Clientes con solicitudes"
              value={fmtInt(data.kpis.clientesActivos)}
              hint="Veterinarias y médicos"
            />
          </div>

          {/* Tendencia */}
          <ChartCard
            title="Solicitudes por semana"
            subtitle="Activas y canceladas, por semana de creación"
            table={
              <SimpleTable
                columns={[
                  { key: 'semana', label: 'Semana del', render: (r) => fmtWeek(r.semana) },
                  { key: 'total', label: 'Total', numeric: true },
                  { key: 'activas', label: 'Activas', numeric: true, render: (r) => fmtInt(r.total - r.canceladas) },
                  { key: 'canceladas', label: 'Canceladas', numeric: true },
                ]}
                rows={data.semanas}
              />
            }
          >
            <WeeklyColumns semanas={data.semanas} />
          </ChartCard>

          <div className="grid lg:grid-cols-2 gap-4">
            <ChartCard
              title="Veterinarias que más solicitan"
              subtitle="Número de solicitudes por cliente"
              table={
                <SimpleTable
                  columns={[
                    { key: 'nombre', label: 'Cliente' },
                    { key: 'total', label: 'Solicitudes', numeric: true },
                    { key: 'canceladas', label: 'Canceladas', numeric: true },
                    { key: 'valor', label: 'Valor activas', numeric: true, render: (r) => formatMoney(r.valor) },
                  ]}
                  rows={data.topVeterinarias}
                />
              }
            >
              <RankedBars
                items={data.topVeterinarias}
                value={(r) => r.total}
                label={(r) => r.nombre}
                tooltip={(r) => (
                  <>
                    <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                    <TipRow label="Solicitudes" value={fmtInt(r.total)} />
                    <TipRow label="Canceladas" value={`${fmtInt(r.canceladas)} (${fmtPct(r.tasaCancelacion)})`} />
                    <TipRow label="Valor activas" value={formatMoney(r.valor)} />
                    {r.nit && <TipRow label="NIT" value={r.nit} />}
                  </>
                )}
              />
            </ChartCard>

            <ChartCard
              title="Perfiles más solicitados"
              subtitle="Veces que se pidió cada perfil"
              footnote={data.kpis.sinPerfil > 0 ? `${fmtInt(data.kpis.sinPerfil)} solicitudes no registran perfil. Los códigos PKE vienen del formulario de Kea y no están en el catálogo de perfiles.` : null}
              table={
                <SimpleTable
                  columns={[
                    { key: 'nombre', label: 'Perfil' },
                    { key: 'codigo', label: 'Código' },
                    { key: 'total', label: 'Solicitudes', numeric: true },
                    { key: 'canceladas', label: 'Canceladas', numeric: true },
                  ]}
                  rows={data.topPerfiles}
                />
              }
            >
              <RankedBars
                items={data.topPerfiles}
                value={(r) => r.total}
                label={(r) => r.nombre}
                sublabel={(r) => (r.enCatalogo && r.codigo !== r.nombre ? r.codigo : null)}
                tooltip={(r) => (
                  <>
                    <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                    <TipRow label="Código" value={r.codigo} />
                    <TipRow label="Solicitudes" value={fmtInt(r.total)} />
                    <TipRow label="Canceladas" value={fmtInt(r.canceladas)} />
                    {!r.enCatalogo && <div className="mt-1 text-[11px] text-slate-500">Código del formulario de Kea (no está en el catálogo).</div>}
                  </>
                )}
              />
            </ChartCard>

            <ChartCard
              title="Clientes que más cancelan"
              subtitle="Solicitudes canceladas por cliente"
              table={
                <SimpleTable
                  columns={[
                    { key: 'nombre', label: 'Cliente' },
                    { key: 'canceladas', label: 'Canceladas', numeric: true },
                    { key: 'total', label: 'Solicitudes', numeric: true },
                    { key: 'tasa', label: 'Tasa', numeric: true, render: (r) => fmtPct(r.tasaCancelacion) },
                  ]}
                  rows={data.topCancelaciones}
                />
              }
            >
              <RankedBars
                items={data.topCancelaciones}
                value={(r) => r.canceladas}
                barClass={BAR_CANCEL}
                label={(r) => r.nombre}
                sublabel={(r) => `de ${fmtInt(r.total)} · ${fmtPct(r.tasaCancelacion)}`}
                emptyText="Ninguna solicitud cancelada en este periodo."
                tooltip={(r) => (
                  <>
                    <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                    <TipRow swatch={BAR_CANCEL} label="Canceladas" value={fmtInt(r.canceladas)} />
                    <TipRow label="Solicitudes" value={fmtInt(r.total)} />
                    <TipRow label="Tasa de cancelación" value={fmtPct(r.tasaCancelacion)} />
                  </>
                )}
              />
            </ChartCard>

            <ChartCard
              title="Médicos que más solicitan"
              subtitle="Por médico veterinario solicitante"
              table={
                <SimpleTable
                  columns={[
                    { key: 'nombre', label: 'Médico' },
                    { key: 'tarjetaProfesional', label: 'Tarjeta profesional' },
                    { key: 'clinicNombre', label: 'Cliente' },
                    { key: 'total', label: 'Solicitudes', numeric: true },
                  ]}
                  rows={data.topMedicos}
                />
              }
            >
              <RankedBars
                items={data.topMedicos}
                value={(r) => r.total}
                label={(r) => r.nombre}
                tooltip={(r) => (
                  <>
                    <div className="font-bold text-slate-900 dark:text-white mb-1">{r.nombre}</div>
                    <TipRow label="Tarjeta profesional" value={r.tarjetaProfesional} />
                    <TipRow label="Cliente" value={r.clinicNombre} />
                    <TipRow label="Solicitudes" value={fmtInt(r.total)} />
                    <TipRow label="Canceladas" value={fmtInt(r.canceladas)} />
                  </>
                )}
              />
            </ChartCard>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <ChartCard title="Solicitudes por estado" subtitle="Estado actual en Kea">
              <ShareList items={data.porEstado} total={data.kpis.total} />
            </ChartCard>
            <ChartCard title="Ciudades" subtitle="Ciudad de recolección">
              <ShareList items={data.porCiudad} total={data.kpis.total} />
            </ChartCard>
            <ChartCard title="Origen y tipo" subtitle="Canal de creación y tipo de solicitud">
              <div className="space-y-5">
                <ShareList items={data.porOrigen} total={data.kpis.total} />
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                  <ShareList items={data.porTipo} total={data.kpis.total} />
                </div>
              </div>
            </ChartCard>
          </div>

          {onNavigate && (
            <div className="text-right">
              <button
                type="button"
                onClick={() => onNavigate('solicitudes')}
                className="text-xs font-bold text-[#6F2BCC] dark:text-[#b9a3f7] hover:underline cursor-pointer"
              >
                Ver todas las solicitudes →
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
