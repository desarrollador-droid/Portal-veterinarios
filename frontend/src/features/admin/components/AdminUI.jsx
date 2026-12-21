import React, { useEffect } from 'react';

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value).split('T')[0];
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatMoney = (value) => {
  const n = Number(value);
  if (!value && value !== 0) return '—';
  if (isNaN(n)) return String(value);
  return `$${n.toLocaleString('es-CO')}`;
};

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2B017C] dark:text-white tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, accent = 'purple', onClick }) {
  const accents = {
    purple: 'from-[#6F2BCC]/10 to-transparent border-[#6F2BCC]/20 text-[#6F2BCC]',
    mint: 'from-[#01FADA]/20 to-transparent border-[#01FADA]/40 text-[#007a6a]',
    amber: 'from-amber-400/15 to-transparent border-amber-400/30 text-amber-700',
    red: 'from-red-400/15 to-transparent border-red-400/30 text-red-700',
    slate: 'from-slate-400/10 to-transparent border-slate-300 text-slate-700',
  };
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border bg-gradient-to-br bg-white dark:bg-slate-900 p-4 ${accents[accent]} ${onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}`}
    >
      <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">{label}</div>
      <div className="text-3xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{value ?? '—'}</div>
      {hint && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

const BADGE_STYLES = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  red: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
  amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  purple: 'bg-[#6F2BCC]/10 text-[#6F2BCC] border-[#6F2BCC]/25 dark:text-[#c9a8ff]',
  mint: 'bg-[#01FADA]/15 text-[#007a6a] border-[#01FADA]/50 dark:text-[#01FADA]',
  slate: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  blue: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
};

export function Badge({ color = 'slate', children, title }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${BADGE_STYLES[color] || BADGE_STYLES.slate}`}>
      {children}
    </span>
  );
}

export function EstadoBadge({ estado }) {
  const e = String(estado || 'activo').toLowerCase();
  if (e === 'activo') return <Badge color="green">● Activo</Badge>;
  if (e === 'inactivo') return <Badge color="red">● Inactivo</Badge>;
  if (e === 'bloqueado') return <Badge color="amber">● Bloqueado</Badge>;
  return <Badge color="slate">{estado}</Badge>;
}

export function SolicitudEstadoBadge({ solicitud }) {
  if (solicitud.cancelada) return <Badge color="red">{solicitud.estadoKea}</Badge>;
  if (solicitud.paso >= 3) return <Badge color="green">{solicitud.estadoKea}</Badge>;
  if (solicitud.paso === 2) return <Badge color="purple">{solicitud.estadoKea}</Badge>;
  if (solicitud.paso === 1) return <Badge color="blue">{solicitud.estadoKea}</Badge>;
  return <Badge color="amber">{solicitud.estadoKea}</Badge>;
}

/**
 * Barra de filtros horizontal: en celular el buscador ocupa toda la fila
 * y los selects se reparten de a dos por fila.
 */
export const FILTER_BAR = 'flex flex-wrap gap-3 p-3 sm:p-4 border-b border-slate-100 dark:border-slate-800 max-sm:[&>select]:flex-1 max-sm:[&>select]:basis-[calc(50%-0.375rem)] max-sm:[&>select]:max-w-none';

export function SearchInput({ value, onChange, placeholder = 'Buscar...' }) {
  return (
    <div className="relative flex-1 basis-full sm:basis-auto min-w-0 sm:min-w-[220px]">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] outline-none"
      />
    </div>
  );
}

export function Select({ value, onChange, options, className = '' }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] outline-none cursor-pointer ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Button({ variant = 'primary', size = 'md', className = '', children, ...props }) {
  const variants = {
    primary: 'bg-[#6F2BCC] hover:bg-[#5b20a8] text-white shadow-sm shadow-[#6F2BCC]/20',
    secondary: 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800',
    danger: 'bg-red-600 hover:bg-red-700 text-white',
    success: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    ghost: 'text-[#6F2BCC] dark:text-[#01FADA] hover:bg-[#6F2BCC]/10',
  };
  const sizes = { sm: 'px-2.5 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm' };
  return (
    <button
      type="button"
      className={`rounded-xl font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '' }) {
  return (
    <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs ${className}`}>
      {children}
    </div>
  );
}

/**
 * Tabla en escritorio; en celular (< md) cada fila se muestra como tarjeta:
 * la primera columna hace de encabezado y el resto como pares etiqueta/valor.
 */
export function DataTable({ columns, rows, rowKey, onRowClick, emptyText = 'No hay registros.' }) {
  const [headCol, ...restCols] = columns;
  return (
    <>
    <div className="md:hidden">
      {rows.length === 0 && <div className="px-4 py-12 text-center text-sm text-slate-400">{emptyText}</div>}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200 ${onRowClick ? 'cursor-pointer active:bg-[#6F2BCC]/5 dark:active:bg-slate-800/60' : ''}`}
          >
            {headCol && (
              <div className="flex items-start justify-between gap-3 min-w-0">
                <div className="min-w-0 flex-1">{headCol.render ? headCol.render(row) : row[headCol.key]}</div>
                {onRowClick && <span className="text-slate-300 dark:text-slate-600 text-lg leading-none mt-0.5" aria-hidden>›</span>}
              </div>
            )}
            {restCols.length > 0 && (
              <dl className="mt-2.5 space-y-1.5">
                {restCols.map((c) => (
                  c.label ? (
                    <div key={c.key} className="flex items-start justify-between gap-3 min-w-0">
                      <dt className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-0.5">{c.label}</dt>
                      <dd className="min-w-0 text-right [&_.truncate]:max-w-[55vw]">{c.render ? c.render(row) : row[c.key]}</dd>
                    </div>
                  ) : (
                    <div key={c.key} className="pt-1">{c.render ? c.render(row) : row[c.key]}</div>
                  )
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </div>
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            {columns.map((c) => (
              <th key={c.key} className={`px-4 py-3 font-bold whitespace-nowrap ${c.className || ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-slate-400">{emptyText}</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-b border-slate-100 dark:border-slate-800/70 last:border-0 ${onRowClick ? 'cursor-pointer hover:bg-[#6F2BCC]/5 dark:hover:bg-slate-800/60' : ''}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-4 py-3 text-slate-700 dark:text-slate-200 align-middle ${c.className || ''}`}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/**
 * Paginación simple en cliente
 */
export function usePaged(rows, pageSize = 25) {
  const [page, setPage] = React.useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  return { page, setPage, totalPages, pageRows };
}

export function Pagination({ page, totalPages, setPage, total }) {
  if (totalPages <= 1) return <div className="px-4 py-3 text-xs text-slate-500">{total} registro(s)</div>;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
      <span>{total} registro(s)</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>←<span className="hidden sm:inline"> Anterior</span></Button>
        <span className="font-bold tabular-nums">{page} / {totalPages}</span>
        <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><span className="hidden sm:inline">Siguiente </span>→</Button>
      </div>
    </div>
  );
}

export function Modal({ open, title, subtitle, onClose, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' };
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        className={`w-full ${widths[size]} max-h-[92dvh] sm:max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-[#2B017C] dark:text-white break-words">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="shrink-0 -mr-1 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white text-2xl leading-none cursor-pointer">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">{children}</div>
        {footer && <div className="px-4 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

export function TextInput(props) {
  return (
    <input
      {...props}
      className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] focus:bg-white outline-none ${props.className || ''}`}
    />
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div>
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{label}</div>
        {description && <div className="text-xs text-slate-500 dark:text-slate-400">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-11 h-6 rounded-full transition-colors cursor-pointer ${checked ? 'bg-[#6F2BCC]' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

export function LoadingState({ text = 'Cargando información...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
      <div className="w-8 h-8 border-4 border-[#6F2BCC]/20 border-t-[#6F2BCC] rounded-full animate-spin" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="p-6 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4">
      <span>⚠️ {message}</span>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Reintentar</Button>}
    </div>
  );
}

/**
 * Hook genérico para cargar datos del panel admin
 */
export function useAdminData(loader, deps = []) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async (...args) => {
    setLoading(true);
    setError('');
    try {
      setData(await loader(...args));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { load(); }, [load]);

  return { data, setData, loading, error, reload: load };
}

/** Debounce de valores (para búsquedas) */
export function useDebounced(value, delay = 300) {
  const [v, setV] = React.useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
