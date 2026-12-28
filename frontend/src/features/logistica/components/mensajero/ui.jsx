import React, { useEffect, useRef, useState } from 'react';
import { comprimirFoto } from '../../utils/colaEnvios.js';

export const money = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;

const TUBOS = [
  [/edta|lila/i, 'bg-purple-500'],
  [/suero|roja|amarilla/i, 'bg-red-500'],
  [/orina/i, 'bg-yellow-400'],
  [/fecal/i, 'bg-amber-800'],
  [/hisopado/i, 'bg-sky-500'],
  [/raspado/i, 'bg-orange-400'],
  [/biopsia|tejido/i, 'bg-pink-600'],
];

/** Muestra a recoger: color del tubo + nombre (nunca solo el color) */
export function ChipTubo({ nombre }) {
  const color = (TUBOS.find(([re]) => re.test(nombre)) || [null, 'bg-slate-400'])[1];
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
      <i className={`w-2.5 h-2.5 rounded-full ${color}`} aria-hidden />
      {nombre}
    </span>
  );
}

export function Tubos({ matrices = [] }) {
  return <div className="flex flex-wrap gap-1.5">{matrices.map((m) => <ChipTubo key={m} nombre={m} />)}</div>;
}

const BOTON = {
  primario: 'bg-[#6F2BCC] hover:bg-[#5b20a8] text-white shadow-sm',
  secundario: 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800',
  exito: 'bg-emerald-600 hover:bg-emerald-700 text-white',
};

/** Botón cómodo para el dedo (mínimo 48 px de alto) */
export function BotonGrande({ variante = 'primario', className = '', children, ...props }) {
  return (
    <button
      type="button"
      className={`min-h-12 px-4 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${BOTON[variante]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function EnlaceGrande({ className = '', children, ...props }) {
  return (
    <a
      className={`min-h-11 px-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 ${className}`}
      {...props}
    >
      {children}
    </a>
  );
}

export const coordsDe = (it) => {
  if (it?.lat == null || it?.lon == null) return null;
  const lat = Number(it.lat);
  const lon = Number(it.lon);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
};

export const puntoMaps = (it) => {
  const c = coordsDe(it);
  return c ? `${c.lat},${c.lon}` : [it.direccion, it.ciudad, 'Colombia'].filter(Boolean).join(', ');
};

export const urlComoLlegar = (it) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(puntoMaps(it))}`;

export const telefonoDe = (it) => String(it.telefono || '').replace(/\D/g, '');
export const whatsappDe = (tel) => `https://wa.me/${tel.length === 10 ? `57${tel}` : tel}`;

/** Toma la foto con la cámara, la comprime y muestra la vista previa */
export function CampoFoto({ titulo, opcional = false, foto, onFoto }) {
  const input = useRef(null);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState('');
  const [vista, setVista] = useState('');

  useEffect(() => {
    if (!foto) { setVista(''); return undefined; }
    const url = URL.createObjectURL(foto);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  const elegir = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setLeyendo(true);
    setError('');
    try {
      onFoto(await comprimirFoto(f));
    } catch (err) {
      setError(err.message || 'No se pudo leer la foto.');
    } finally {
      setLeyendo(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-bold">{titulo} <span className="font-normal text-slate-500">({opcional ? 'opcional' : 'obligatoria'})</span></p>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
      <BotonGrande variante="secundario" className="w-full min-h-16 text-base" disabled={leyendo} onClick={() => input.current?.click()}>
        📷 {leyendo ? 'Procesando foto…' : foto ? 'Cambiar foto' : 'Tomar foto'}
      </BotonGrande>
      {vista && (
        <figure className="space-y-1">
          <img src={vista} alt="Vista previa de la foto" className="w-full max-h-80 object-contain rounded-2xl bg-slate-100 dark:bg-slate-800" />
          <figcaption className="text-xs text-slate-500">{Math.round(foto.size / 1024)} KB</figcaption>
        </figure>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}

/** Pantalla completa para un formulario (recolección, entrega, comprobante) */
export function PantallaFormulario({ titulo, subtitulo, onCancelar, progreso, children, pie }) {
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);
  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onCancelar} className="min-h-11 px-2 text-sm font-bold text-slate-600 dark:text-slate-300 cursor-pointer">✕ Cancelar</button>
        {subtitulo && <span className="text-xs font-semibold text-slate-500">{subtitulo}</span>}
      </div>
      {progreso != null && (
        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" aria-hidden>
          <i className="block h-full bg-[#6F2BCC] transition-all" style={{ width: `${progreso}%` }} />
        </div>
      )}
      <h2 className="text-xl font-black">{titulo}</h2>
      <div className="space-y-4">{children}</div>
      {pie && <div className="sticky bottom-0 -mx-3 px-3 py-3 bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur flex gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{pie}</div>}
    </div>
  );
}

export function Aviso({ tipo = 'info', children }) {
  const estilos = {
    info: 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-200',
    error: 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-200',
    alerta: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200',
  };
  return <div role={tipo === 'error' ? 'alert' : 'status'} className={`p-3 rounded-2xl border text-sm font-semibold ${estilos[tipo]}`}>{children}</div>;
}

export const CAMPO = 'w-full min-h-12 px-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base outline-none focus:ring-2 focus:ring-[#6F2BCC]';
