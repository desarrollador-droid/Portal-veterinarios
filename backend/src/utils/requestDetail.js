/**
 * Resumen legible de una solicitud de examen ("Ver detalle"): secciones con lo que el médico escogió.
 * Llega del portal, así que se limpia y se acota antes de guardarlo (en borradores y en órdenes).
 *   { progressLabel?: string, summary: [{ title, items: [{ label, value: string | string[] }] }] }
 */
const MAX_SECTIONS = 15;
const MAX_ITEMS = 40;
const MAX_LIST = 80;
const MAX_TEXT = 600;

const cleanText = (v, max = MAX_TEXT) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function sanitizeRequestSummary(summary) {
  if (!Array.isArray(summary)) return [];
  return summary
    .slice(0, MAX_SECTIONS)
    .map((section) => {
      const title = cleanText(section?.title, 120);
      const items = (Array.isArray(section?.items) ? section.items : [])
        .slice(0, MAX_ITEMS)
        .map((item) => {
          const label = cleanText(item?.label, 120);
          const value = Array.isArray(item?.value)
            ? item.value.map((v) => cleanText(v)).filter(Boolean).slice(0, MAX_LIST)
            : cleanText(item?.value);
          return label && (Array.isArray(value) ? value.length : value) ? { label, value } : null;
        })
        .filter(Boolean);
      return title && items.length ? { title, items } : null;
    })
    .filter(Boolean);
}

export function sanitizeRequestDetail(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const summary = sanitizeRequestSummary(detail.summary);
  if (!summary.length) return null;
  const progressLabel = cleanText(detail.progressLabel, 120);
  return { ...(progressLabel ? { progressLabel } : {}), summary };
}
