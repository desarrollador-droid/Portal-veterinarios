/**
 * Ventana de edición de solicitudes qPCR (la misma regla que aplica el backend):
 * durante los primeros 20 minutos el médico puede cambiar el perfil y los agentes o cancelar;
 * después, o si logística ya movió la solicitud, solo logística puede cancelarla.
 */
export const ORDER_EDIT_WINDOW_MS = 20 * 60 * 1000;

const rawPhone = String(import.meta.env?.VITE_LOGISTICA_TELEFONO || '3005143877').replace(/\D/g, '');
export const LOGISTICS_PHONE = rawPhone;
export const LOGISTICS_PHONE_DISPLAY = rawPhone.length === 10
  ? `${rawPhone.slice(0, 3)} ${rawPhone.slice(3, 6)} ${rawPhone.slice(6)}`
  : rawPhone;

const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function getOrderEditState(order, now = Date.now()) {
  const base = { canEdit: false, canCancel: false, remainingMs: 0, reason: '' };
  if (!order || order.requestCategory !== 'qpcr') return { ...base, reason: 'not_qpcr' };
  if (order.isCancelled) return { ...base, reason: 'cancelled' };
  const created = Date.parse(order.createdAtIso || '');
  if (!Number.isFinite(created)) return { ...base, reason: 'expired' };
  const remainingMs = created + ORDER_EDIT_WINDOW_MS - now;
  if (remainingMs <= 0) return { ...base, reason: 'expired' };
  if ((order.currentStep || 0) > 0 || (order.keaEstado && norm(order.keaEstado) !== 'orden creada')) {
    return { ...base, reason: 'in_logistics' };
  }
  return { canCancel: true, canEdit: order.examType !== 'control', remainingMs, reason: '' };
}

export function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
