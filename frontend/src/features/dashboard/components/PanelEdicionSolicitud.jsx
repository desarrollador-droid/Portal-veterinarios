import React, { useEffect, useState } from 'react';
import { patientApi } from '../services/patientApi.js';
import { getOrderEditState, formatRemaining, LOGISTICS_PHONE, LOGISTICS_PHONE_DISPLAY } from '../utils/orderEditWindow.js';
import ModalEditarPerfilSolicitud from './ModalEditarPerfilSolicitud.jsx';
import { can, EXAM_PERMISSIONS } from '../utils/permissions.js';

/**
 * Bajo el seguimiento de la solicitud qPCR activa: durante los primeros 20 minutos permite cambiar
 * el perfil y los agentes o cancelar; después muestra el contacto de logística para cancelar.
 */
export default function PanelEdicionSolicitud({ patient, order, currentUser, onChanged }) {
  const [now, setNow] = useState(Date.now());
  const [showEdit, setShowEdit] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const state = getOrderEditState(order, now);
  const open = state.canEdit || state.canCancel;

  // Contador cada segundo mientras la ventana esté abierta
  useEffect(() => {
    if (!open) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  if (!order || order.requestCategory !== 'qpcr' || order.isCancelled) return null;
  // Solo quien puede solicitar exámenes puede editar o cancelar la solicitud
  if (!can(currentUser, ...EXAM_PERMISSIONS)) return null;

  const requestedBy = currentUser?.isVeterinarioAsociado ? currentUser.vetNombre : (currentUser?.director || currentUser?.nombre || '');

  const handleCancel = async () => {
    if (reason.trim().length < 3) { setError('Escribe el motivo de la cancelación.'); return; }
    setBusy(true);
    setError('');
    try {
      const result = await patientApi.cancelExamOrder(patient.id, { orderId: order.id, reason: reason.trim(), requestedBy });
      setShowCancel(false);
      setReason('');
      onChanged?.(result?.patient, 'Solicitud cancelada.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <span aria-hidden="true">🔒</span>
        <p className="leading-relaxed">
          Esta solicitud ya no se puede modificar. Si necesitas cancelarla, comunícate con logística al{' '}
          <a href={`tel:+57${LOGISTICS_PHONE}`} className="font-bold text-[#6F2BCC] dark:text-[#a78bfa] underline whitespace-nowrap">{LOGISTICS_PHONE_DISPLAY}</a>.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mt-3 p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
          Puedes {state.canEdit ? 'cambiar el perfil y los agentes o cancelar' : 'cancelar'} esta solicitud durante{' '}
          <strong className="tabular-nums text-[#6F2BCC] dark:text-[#a78bfa]">{formatRemaining(state.remainingMs)}</strong> más.
          Después solo logística podrá cancelarla.
        </p>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
          {state.canEdit && (
            <button type="button" onClick={() => setShowEdit(true)} className="px-3.5 py-2 rounded-xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white font-bold cursor-pointer">
              Editar solicitud
            </button>
          )}
          <button type="button" onClick={() => { setError(''); setShowCancel(true); }} className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 dark:text-rose-400 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer">
            Cancelar solicitud
          </button>
        </div>
      </div>

      {showEdit && (
        <ModalEditarPerfilSolicitud
          patient={patient}
          order={order}
          currentUser={currentUser}
          onClose={() => setShowEdit(false)}
          onSaved={(result) => { setShowEdit(false); onChanged?.(result?.patient, 'Solicitud actualizada.'); }}
        />
      )}

      {showCancel && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" onClick={() => !busy && setShowCancel(false)}>
          <div className="modal-paciente bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full min-w-0 shadow-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Cancelar solicitud</h3>
              <p className="text-xs text-slate-500 mt-1">
                {order.testName} · {order.examCode || order.id}. Quedará cancelada para el laboratorio y logística. Esta acción no se puede deshacer.
              </p>
            </div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Motivo de la cancelación
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                maxLength={300}
                placeholder="Ej. El tutor decidió no realizar el examen"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-normal focus:outline-none focus:ring-2 focus:ring-rose-300 dark:bg-slate-800"
              />
            </label>
            <p className="text-[11px] text-slate-500 tabular-nums">Tiempo restante para cancelar: {formatRemaining(state.remainingMs)}</p>
            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}
            <div className="flex justify-end gap-2 max-sm:[&>button]:flex-1">
              <button type="button" onClick={() => setShowCancel(false)} disabled={busy} className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">Volver</button>
              <button type="button" onClick={handleCancel} disabled={busy || !state.canCancel} className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {busy ? 'Cancelando…' : <>Sí, cancelar<span className="max-sm:hidden"> solicitud</span></>}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
