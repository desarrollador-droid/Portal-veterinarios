import React, { useState } from 'react';
import { BotonGrande, CampoFoto, PantallaFormulario, Aviso } from './ui.jsx';

/** Entrega en el laboratorio de las muestras marcadas, con una sola foto */
export default function FormEntrega({ items, onEnviar, onCancelar }) {
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const enviar = async () => {
    if (!foto) { setError('Falta la foto de la entrega.'); return; }
    setGuardando(true);
    setError('');
    try {
      await onEnviar(foto);
    } catch (err) {
      setError(err.message || 'No se pudo guardar la entrega.');
      setGuardando(false);
    }
  };

  return (
    <PantallaFormulario
      titulo="Entregar en el laboratorio"
      subtitulo="Entrega"
      onCancelar={onCancelar}
      pie={(
        <BotonGrande className="flex-1" disabled={guardando} onClick={enviar}>
          {guardando ? 'Guardando…' : `Confirmar entrega (${items.length})`}
        </BotonGrande>
      )}
    >
      <ul className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-sm">
        {items.map((i) => <li key={i.instancia}>• <b>{i.veterinaria}</b> — {i.paciente}</li>)}
      </ul>
      <CampoFoto titulo="Foto de la entrega" foto={foto} onFoto={setFoto} />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </PantallaFormulario>
  );
}
