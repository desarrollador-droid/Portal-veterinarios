import React, { useEffect, useState } from 'react';
import { Badge, Button, Modal } from '../AdminUI.jsx';
import { useLogisticaApi } from './apiContext.js';
import { labelTipoFoto } from './utils.js';

// Las fotos exigen token, así que no sirven como <img src> directo: se bajan una vez como blob.
const cache = new Map();

export function limpiarCacheFotos() {
  cache.forEach((promesa) => promesa.then((url) => url && URL.revokeObjectURL(url)));
  cache.clear();
}

const urlFoto = (api, id) => {
  if (!cache.has(id)) {
    cache.set(id, api.logisticaFoto(id)
      .then((blob) => URL.createObjectURL(blob))
      .catch(() => { cache.delete(id); return ''; }));
  }
  return cache.get(id);
};

function useFotoUrl(id) {
  const api = useLogisticaApi();
  const [url, setUrl] = useState('');
  useEffect(() => {
    let vigente = true;
    setUrl('');
    if (id) urlFoto(api, id).then((u) => vigente && setUrl(u));
    return () => { vigente = false; };
  }, [api, id]);
  return url;
}

export function FotoImg({ id, alt, className, style }) {
  const url = useFotoUrl(id);
  if (!url) return <span className={`block bg-slate-200 dark:bg-slate-800 animate-pulse ${className}`} aria-label={alt} />;
  return <img src={url} alt={alt} className={className} style={style} />;
}

export function ValidacionBadge({ valor }) {
  if (valor === 'aprobada') return <Badge color="green">Aprobada</Badge>;
  if (valor === 'rechazada') return <Badge color="red">Rechazada</Badge>;
  return <Badge color="amber">Por validar</Badge>;
}

export function GaleriaFotos({ fotos, onVer, onAprobar, ocupado }) {
  if (!fotos.length) return <p className="py-12 text-center text-sm text-slate-400">No hay fotos pendientes por validar.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {fotos.map((f) => (
        <article key={f.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-sm">
          <button type="button" onClick={() => onVer(f)} className="block w-full cursor-zoom-in">
            <FotoImg id={f.id} alt={`Foto de ${labelTipoFoto(f.tipo)}`} className="w-full h-44 rounded-xl object-cover" />
          </button>
          <div className="flex flex-wrap gap-1">
            {f.es_hoy && <Badge color="purple">Hoy</Badge>}
            <Badge>{labelTipoFoto(f.tipo)}</Badge>
            <ValidacionBadge valor={f.validada} />
          </div>
          <div className="font-extrabold">{f.veterinaria || `Registro ${f.registro_bd77}`}</div>
          <div>👤 {f.mensajero || 'Sin mensajero'} · <span className="text-xs text-slate-500">{f.fecha}</span></div>
          {(f.paciente || f.sol) && <div>🐾 {f.paciente} <span className="text-xs text-slate-500">{f.sol}</span></div>}
          <div className="flex gap-2">
            <Button size="sm" variant="success" disabled={ocupado} onClick={() => onAprobar(f)}>Aprobar</Button>
            <Button size="sm" variant="danger" onClick={() => onVer(f)}>Rechazar</Button>
          </div>
        </article>
      ))}
    </div>
  );
}

export function VisorFoto({ foto, tarea, ocupado, error, onClose, onValidar }) {
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(0);
  const [obs, setObs] = useState('');
  const url = useFotoUrl(foto?.id);

  useEffect(() => {
    setZoom(1);
    setGiro(0);
    setObs(foto?.observacion || '');
  }, [foto?.id, foto?.observacion]);

  if (!foto) return null;
  const veterinaria = tarea?.veterinaria || foto.veterinaria || `Registro ${foto.registro_bd77}`;

  return (
    <Modal
      open
      size="lg"
      title={`Foto de ${labelTipoFoto(foto.tipo)} · ${veterinaria}`}
      subtitle={[tarea?.paciente || foto.paciente, tarea?.sol || foto.sol, `Mensajero: ${foto.mensajero || 'N/D'}`, foto.fecha].filter(Boolean).join(' · ')}
      onClose={onClose}
      footer={(
        <>
          <Button variant="success" disabled={ocupado} onClick={() => onValidar(foto, 'aprobada', obs.trim())}>Aprobar</Button>
          <Button variant="danger" disabled={ocupado || obs.trim().length < 3} onClick={() => onValidar(foto, 'rechazada', obs.trim())}>Rechazar</Button>
        </>
      )}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>−</Button>
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.min(5, z + 0.5))}>+</Button>
          <Button size="sm" variant="secondary" onClick={() => setGiro((g) => (g + 90) % 360)}>Girar 90°</Button>
          {url && <a className="text-xs font-bold text-[#6F2BCC] dark:text-[#01FADA]" href={url} target="_blank" rel="noopener noreferrer">Abrir en pestaña nueva</a>}
          <ValidacionBadge valor={foto.validada} />
          {foto.validado_por && <span className="text-xs text-slate-500">por {foto.validado_por} ({foto.fecha_validacion})</span>}
        </div>
        {/* Con zoom la imagen crece dentro del contenedor y se recorre con el scroll */}
        <div className="h-[50dvh] overflow-auto rounded-xl bg-slate-950">
          <div style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} className="flex items-center justify-center">
            <FotoImg id={foto.id} alt={`Foto de ${veterinaria}`} className="max-w-full max-h-full w-full h-full object-contain" style={{ transform: `rotate(${giro}deg)` }} />
          </div>
        </div>
        <textarea
          rows={2}
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          placeholder="Observación (obligatoria para rechazar)…"
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-[#6F2BCC]"
        />
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
