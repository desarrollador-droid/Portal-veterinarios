import React from 'react';

const NIVELES = [
  { id: '', label: 'Sin acceso' },
  { id: 'ver', label: 'Ver' },
  { id: 'editar', label: 'Editar' },
];

/** Selector de 3 estados: sin acceso / ver / editar */
export function SelectorNivel({ value, onChange, editable, etiqueta, disabled = false }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
      {NIVELES.filter((n) => editable || n.id !== 'editar').map((n) => {
        const activo = (value || '') === n.id;
        return (
          <button
            key={n.id || 'no'}
            type="button"
            role="radio"
            aria-checked={activo}
            disabled={disabled}
            onClick={() => onChange(n.id)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer disabled:cursor-not-allowed transition-colors ${
              activo
                ? n.id === 'editar' ? 'bg-[#6F2BCC] text-white shadow' : n.id === 'ver' ? 'bg-white dark:bg-slate-600 text-[#2B017C] dark:text-white shadow' : 'bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 shadow'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            {n.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Permisos de un usuario interno por módulo del panel: { modulo: 'ver' | 'editar' }.
 * Contraseñas de clientes, Logística, Mensajeros y Usuarios quedan siempre solo para el administrador principal.
 */
export default function EditorPermisos({ modules = [], value = {}, onChange, disabled = false }) {
  const cambiar = (modulo, nivel) => {
    const next = { ...value };
    if (nivel) next[modulo] = nivel; else delete next[modulo];
    onChange(next);
  };
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {modules.map((m) => (
          <li key={m.id} className="px-3.5 py-2 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 min-w-0 truncate">{m.label}</span>
            <SelectorNivel
              value={value[m.id]}
              editable={m.editable}
              etiqueta={`Permiso en ${m.label}`}
              disabled={disabled}
              onChange={(nivel) => cambiar(m.id, nivel)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
