import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BotonGrande, EnlaceGrande, coordsDe, puntoMaps, urlComoLlegar } from './ui.jsx';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX_PARADAS_GMAPS = 10;
const pin = (texto, fondo) => L.divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:50%;background:${fondo};color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${esc(texto)}</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

/** Google Maps acepta pocas paradas por enlace: la ruta se parte en tramos */
function enlacesGoogleMaps(base, paradas) {
  const out = [];
  for (let i = 0; i < paradas.length; i += MAX_PARADAS_GMAPS) {
    const tramo = paradas.slice(i, i + MAX_PARADAS_GMAPS);
    const params = new URLSearchParams({ api: '1', travelmode: 'driving', destination: puntoMaps(tramo[tramo.length - 1]) });
    const origen = i === 0 ? (coordsDe(base) ? `${base.lat},${base.lon}` : '') : puntoMaps(paradas[i - 1]);
    if (origen) params.set('origin', origen);
    const intermedias = tramo.slice(0, -1);
    if (intermedias.length) params.set('waypoints', intermedias.map(puntoMaps).join('|'));
    out.push({
      titulo: paradas.length <= MAX_PARADAS_GMAPS ? 'Abrir toda la ruta en Google Maps' : `Tramo ${i / MAX_PARADAS_GMAPS + 1} (${i + 1}–${i + tramo.length})`,
      url: `https://www.google.com/maps/dir/?${params}`,
    });
  }
  return out;
}

export default function MiRuta({ base, pendientes, recogidas, enLinea, onCompletar, onCerrar }) {
  const nodo = useRef(null);
  const mapa = useRef(null);
  const marcadores = useRef({});
  const [hojaMin, setHojaMin] = useState(false);
  const conCoords = pendientes.filter(coordsDe);
  const hayMapa = Boolean(coordsDe(base) || conCoords.length || recogidas.some(coordsDe));

  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = anterior; window.removeEventListener('keydown', onKey); };
  }, [onCerrar]);

  useEffect(() => {
    if (!hayMapa || !nodo.current) return undefined;
    const b = coordsDe(base);
    const centro = b ? [b.lat, b.lon] : (() => { const c = coordsDe(conCoords[0] || recogidas.find(coordsDe)); return [c.lat, c.lon]; })();
    const m = L.map(nodo.current).setView(centro, 12);
    mapa.current = m;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);

    const limites = [];
    const linea = [];
    if (b) {
      limites.push([b.lat, b.lon]);
      linea.push([b.lat, b.lon]);
      L.marker([b.lat, b.lon], { icon: pin('B', '#111827') }).bindPopup(`<b>${esc(base.nombre || 'Base')}</b>`).addTo(m);
    }
    recogidas.forEach((r) => {
      const c = coordsDe(r);
      if (!c) return;
      limites.push([c.lat, c.lon]);
      L.marker([c.lat, c.lon], { icon: pin('✓', '#059669') })
        .bindPopup(`<b>${esc(r.veterinaria)}</b> (ya recogida)<br>🐾 ${esc(r.paciente)}`)
        .addTo(m);
    });
    marcadores.current = {};
    pendientes.forEach((p, idx) => {
      const c = coordsDe(p);
      if (!c) return;
      const n = p.ordenParada || idx + 1;
      limites.push([c.lat, c.lon]);
      linea.push([c.lat, c.lon]);
      marcadores.current[p.instancia] = L.marker([c.lat, c.lon], { icon: pin(n, '#6F2BCC') })
        .bindPopup(`<b>#${esc(n)} · ${esc(p.veterinaria)}</b><br>🐾 ${esc(p.paciente)}<br>🧪 ${esc((p.matrices || []).join(', '))}`)
        .addTo(m);
    });
    if (b && linea.length > 1) linea.push([b.lat, b.lon]);
    if (linea.length > 1) L.polyline(linea, { color: '#6F2BCC', weight: 4, opacity: 0.85 }).addTo(m);
    if (limites.length > 1) m.fitBounds(limites, { padding: [24, 24] });
    const t = setTimeout(() => m.invalidateSize(), 150);
    return () => { clearTimeout(t); m.remove(); mapa.current = null; };
  }, [base, pendientes, recogidas, hayMapa]); // eslint-disable-line react-hooks/exhaustive-deps

  const enfocar = (p) => {
    const mk = marcadores.current[p.instancia];
    if (mk && mapa.current) { mapa.current.setView(mk.getLatLng(), 16); mk.openPopup(); setHojaMin(true); }
  };

  const enlaces = enlacesGoogleMaps(base, pendientes);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-100 dark:bg-slate-950" role="dialog" aria-modal="true" aria-label="Mi ruta de hoy">
      <div className="flex items-center gap-3 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] bg-[#1a0150] text-white">
        <button type="button" onClick={onCerrar} className="min-h-11 px-3 rounded-xl font-bold hover:bg-white/10 cursor-pointer">← Volver</button>
        <b>Mi ruta de hoy</b>
      </div>
      {!enLinea && <p className="px-3 py-2 text-xs bg-sky-50 text-sky-800">Sin conexión: se muestran las últimas ubicaciones guardadas. El mapa necesita datos para cargar las calles.</p>}

      <div className="relative flex-1 min-h-0">
        {hayMapa
          ? <div ref={nodo} className="absolute inset-0 z-0 isolate" />
          : <p className="p-6 text-center text-sm text-slate-500">Aún no hay ubicaciones para tu ruta. Usa «Llegar» en cada parada.</p>}
      </div>

      <section className={`bg-white dark:bg-slate-900 rounded-t-3xl shadow-[0_-4px_16px_rgba(0,0,0,.12)] flex flex-col ${hojaMin ? 'max-h-24' : 'max-h-[55dvh]'} transition-[max-height]`}>
        <button type="button" onClick={() => setHojaMin((x) => !x)} className="py-2 flex flex-col items-center gap-1 cursor-pointer" aria-expanded={!hojaMin}>
          <span className="w-10 h-1.5 rounded-full bg-slate-300" aria-hidden />
          <small className="text-xs font-bold text-slate-500">{pendientes.length} parada{pendientes.length === 1 ? '' : 's'} pendiente{pendientes.length === 1 ? '' : 's'}</small>
        </button>
        <div className="overflow-y-auto px-3 pb-2 space-y-2">
          {pendientes.length === 0 && <p className="py-4 text-center text-sm text-slate-500">No tienes paradas pendientes.</p>}
          {pendientes.map((p, idx) => (
            <div key={p.instancia} className="flex items-center gap-3 p-2 rounded-2xl border border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => enfocar(p)} className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer">
                <span className="w-8 h-8 shrink-0 rounded-full bg-[#6F2BCC] text-white font-black text-sm flex items-center justify-center">{p.ordenParada || idx + 1}</span>
                <span className="min-w-0">
                  <b className="block text-sm truncate">{p.veterinaria}</b>
                  <small className="block text-xs text-slate-500 truncate">{p.direccion}</small>
                  {!coordsDe(p) && <small className="text-[11px] font-bold text-amber-600">sin ubicación</small>}
                </span>
              </button>
              <EnlaceGrande className="shrink-0" target="_blank" rel="noopener noreferrer" href={urlComoLlegar(p)}>🧭</EnlaceGrande>
              <BotonGrande className="shrink-0" onClick={() => onCompletar(p)}>Completar</BotonGrande>
            </div>
          ))}
          {recogidas.length > 0 && (
            <>
              <p className="pt-2 text-xs font-black uppercase tracking-wide text-slate-500">Ya recogidas ({recogidas.length})</p>
              {recogidas.map((r) => (
                <p key={`${r.tipo}-${r.instancia}`} className="text-sm text-slate-500">✓ {r.veterinaria}</p>
              ))}
            </>
          )}
        </div>
        <div className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] grid gap-2">
          {enlaces.map((e) => (
            <a key={e.url} target="_blank" rel="noopener noreferrer" href={e.url} className="min-h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center">
              {e.titulo}
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
