export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const COLORES_RUTA = ['#d32f2f', '#1976d2', '#2e7d32', '#7b1fa2', '#ef6c00', '#00838f', '#c2185b', '#5d4037'];

export const labelTipoFoto = (tipo) => (tipo === 'entregar' ? 'Entrega' : 'Recogida');

export const esMensajeroPrueba = (m) => norm(m.ciudad) === 'pruebas' || /^prueba\b/.test(norm(m.nombre));

const diaBogota = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(ms));

export function horaBogota(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
}

/** Cuánto lleva esperando una tarea desde que ingresó. */
export function antiguedad(iso, fechaTarea, cfg = {}) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return { min: 0, texto: '', color: null };
  const min = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  const hoy = diaBogota(Date.now());
  const dia = diaBogota(ms);
  const otroDia = dia < hoy || Boolean(fechaTarea && fechaTarea < hoy);

  let texto = 'ahora';
  if (otroDia) {
    const dias = Math.round((Date.parse(`${hoy}T00:00:00-05:00`) - Date.parse(`${dia || fechaTarea}T00:00:00-05:00`)) / 86400000);
    texto = dias === 1 ? 'ayer' : `hace ${dias} días`;
  } else if (min >= 60) texto = `hace ${Math.floor(min / 60)} h`;
  else if (min >= 1) texto = `hace ${min} min`;

  let color = null;
  if (!otroDia && min < Number(cfg.nueva ?? 30)) color = 'mint';
  else if (otroDia || min >= Number(cfg.rojo ?? 240)) color = 'red';
  else if (min >= Number(cfg.ambar ?? 120)) color = 'amber';
  return { min, texto, color };
}

export function duracion(min) {
  if (!Number.isFinite(min) || min < 1) return '0 min';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const resto = Math.round(min % 60);
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

export function haceCuanto(fecha) {
  const m = String(fecha || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/);
  const ts = m ? Date.parse(`${m[1]}T${m[2]}:${m[3] || '00'}-05:00`) : Date.parse(fecha);
  if (!Number.isFinite(ts)) return String(fecha || '');
  const min = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (min < 1) return 'hace segundos';
  if (min < 1440) return `hace ${duracion(min)}`;
  const d = Math.floor(min / 1440);
  return `hace ${d} día${d === 1 ? '' : 's'}`;
}
