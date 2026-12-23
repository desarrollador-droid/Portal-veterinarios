import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { EXAM_DRAFT_CATEGORY_LABELS, formatDraftDate } from '../utils/examDrafts.js';

const CATEGORY_ICONS = { clinicas: '🏥', qpcr: '🧬', microbiota: '🦠' };

/** Ventana genérica con el detalle de una solicitud (borrador u orden enviada), por secciones. */
export function ModalDetalleSolicitud({ title, subtitle, progressLabel, sections = [], pendingFiles = [], emptyText, onClose, footer = null }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-4" onClick={onClose}>
      <div
        className="modal-paciente bg-white dark:bg-[#150f28] rounded-3xl max-w-2xl w-full min-w-0 shadow-2xl border border-slate-100 dark:border-[#2f2257] overflow-hidden flex flex-col max-h-[90vh] max-sm:max-h-[calc(100dvh-1rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#2B017C] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex flex-nowrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-extrabold text-base truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-purple-100/90 truncate">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="shrink-0 text-white/70 hover:text-white font-bold text-xl cursor-pointer">
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-4 text-xs">
          {progressLabel && (
            <div className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 text-[#2B017C] dark:text-[#c4b5fd] font-bold">
              Ibas en: {progressLabel}
            </div>
          )}
          {sections.length === 0 ? (
            <p className="text-slate-500">{emptyText || 'No hay datos para mostrar.'}</p>
          ) : (
            sections.map((section, si) => (
              <div key={`${section.title}-${si}`} className="rounded-2xl border border-slate-200 dark:border-[#2f2257] overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-[#1b143c] font-extrabold text-[#2B017C] dark:text-[#c4b5fd] text-[11px] uppercase tracking-wider">
                  {section.title}
                </div>
                <dl className="divide-y divide-slate-100 dark:divide-[#2f2257]">
                  {section.items.map((item, ii) => (
                    <div key={`${item.label}-${ii}`} className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[38%_1fr] gap-0.5 sm:gap-3">
                      <dt className="font-semibold text-slate-500 dark:text-slate-400">{item.label}</dt>
                      <dd className="text-slate-800 dark:text-slate-100 font-medium break-words">
                        {Array.isArray(item.value) ? (
                          <ul className="space-y-0.5">
                            {item.value.map((v, i) => <li key={`${v}-${i}`}>• {v}</li>)}
                          </ul>
                        ) : (
                          item.value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))
          )}
          {pendingFiles?.length > 0 && (
            <p className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
              ⚠️ Vuelve a adjuntar: {pendingFiles.join(', ')} (el archivo no alcanzó a subirse antes de salir).
            </p>
          )}
        </div>

        {footer && (
          <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-[#120c24] border-t border-slate-200 dark:border-[#2f2257] flex flex-wrap items-center justify-end gap-2 shrink-0 max-sm:[&>button]:flex-1">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** Ventana con todo lo que el médico escogió en la solicitud guardada como borrador. */
export function ModalDetalleBorrador({ draft, onClose, onContinue, onDelete }) {
  if (!draft) return null;
  const footer = (onDelete || onContinue) ? (
    <>
      {onDelete && (
        <button
          type="button"
          onClick={() => onDelete(draft)}
          className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-xs cursor-pointer"
        >
          Eliminar borrador
        </button>
      )}
      {onContinue && (
        <button
          type="button"
          onClick={() => onContinue(draft)}
          className="px-5 py-2 rounded-xl bg-[#6F2BCC] hover:bg-[#581ea3] text-white font-bold text-xs shadow-xs cursor-pointer"
        >
          Continuar solicitud →
        </button>
      )}
    </>
  ) : null;
  return createPortal(
    <ModalDetalleSolicitud
      title={`📝 Borrador · ${EXAM_DRAFT_CATEGORY_LABELS[draft.category] || 'Solicitud de examen'}`}
      subtitle={`${draft.patientName || 'Paciente'} · guardado ${formatDraftDate(draft.updatedAt)}${draft.savedBy ? ` por ${draft.savedBy}` : ''}`}
      progressLabel={draft.progressLabel}
      sections={Array.isArray(draft.summary) ? draft.summary : []}
      pendingFiles={draft.pendingFiles}
      emptyText="Este borrador todavía no tiene datos seleccionados."
      onClose={onClose}
      footer={footer}
    />,
    document.body
  );
}

/** Lista de borradores de un paciente con "Continuar", "Ver detalle" y "Eliminar". */
export default function PanelBorradoresExamen({ drafts = [], onContinue, onDelete, showPatient = false, title = 'Solicitudes guardadas en borradores', className = '' }) {
  const [detailDraft, setDetailDraft] = useState(null);
  if (!drafts.length) return null;

  const confirmDelete = (draft) => {
    if (window.confirm('¿Eliminar este borrador? Se perderá lo que llevabas llenado en esa solicitud.')) {
      onDelete?.(draft);
      setDetailDraft(null);
    }
  };

  return (
    <div className={`rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 p-3 sm:p-4 space-y-2 ${className}`}>
      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
        <span>📝</span> {title}
      </div>
      {drafts.map((draft) => (
        <div
          key={`${draft.patientId}-${draft.category}`}
          className="flex max-sm:flex-col max-sm:items-stretch items-center justify-between gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-xl bg-white dark:bg-[#1b143c] border border-amber-100 dark:border-[#2f2257]"
        >
          <div className="min-w-0 text-xs">
            <div className="font-bold text-slate-900 dark:text-white truncate">
              {CATEGORY_ICONS[draft.category] || '🔬'} {showPatient && draft.patientName ? `${draft.patientName} · ` : ''}
              {EXAM_DRAFT_CATEGORY_LABELS[draft.category] || 'Solicitud de examen'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {draft.progressLabel ? `${draft.progressLabel} · ` : ''}guardado {formatDraftDate(draft.updatedAt)}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 max-sm:[&>button]:flex-1">
            <button
              type="button"
              onClick={() => setDetailDraft(draft)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#3d2b6b] bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
            >
              Ver detalle
            </button>
            {onContinue && (
              <button
                type="button"
                onClick={() => onContinue(draft)}
                className="px-3 py-1.5 rounded-xl bg-[#6F2BCC] hover:bg-[#581ea3] text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Continuar
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => confirmDelete(draft)}
                aria-label="Eliminar borrador"
                title="Eliminar borrador"
                className="max-sm:flex-none! px-2.5 py-1.5 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-bold text-xs cursor-pointer"
              >
                🗑
              </button>
            )}
          </div>
        </div>
      ))}

      <ModalDetalleBorrador
        draft={detailDraft}
        onClose={() => setDetailDraft(null)}
        onContinue={onContinue ? (d) => { setDetailDraft(null); onContinue(d); } : undefined}
        onDelete={onDelete ? confirmDelete : undefined}
      />
    </div>
  );
}
