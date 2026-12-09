import React, { useEffect, useRef, useState } from 'react';
import { voiceApi } from '../services/voiceApi.js';

const MAX_RECORDING_SECONDS = 5 * 60;

const pickMimeType = () => {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
};

const formatValue = (v) => {
  if (v === true) return 'Sí';
  if (v === false) return 'No';
  if (v === null || v === undefined || v === '') return '';
  return String(v);
};

const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Asistente de voz veterinario (dictado manual).
 *
 * Flujo: Grabar → Detener → Transcribir → Extraer → Revisar cambios → Aplicar.
 * Los datos nunca se escriben en el formulario sin la aprobación del veterinario.
 *
 * Props:
 *  - contextSection: sección visible del formulario (pista para la IA)
 *  - mapChanges(data): convierte la respuesta de la IA en [{ field, label, section, value, display }]
 *  - currentValues: valores actuales del formulario (para mostrar anterior → nuevo)
 *  - onApply(partial): recibe { campo: valor } con los cambios aprobados
 */
export default function AsistenteVozVeterinario({ contextSection, contextLabel, mapChanges, currentValues = {}, onApply }) {
  const [status, setStatus] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | recording | processing
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [pending, setPending] = useState([]); // cambios por revisar
  const [selected, setSelected] = useState({});
  const [expanded, setExpanded] = useState(false);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const sessionRef = useRef(0); // identifica la captura vigente; descarta respuestas atrasadas
  const contextRef = useRef(contextSection);
  contextRef.current = contextSection;
  const valuesRef = useRef(currentValues);
  valuesRef.current = currentValues;

  useEffect(() => {
    voiceApi.getStatus().then(setStatus);
    return () => {
      sessionRef.current += 1;
      clearInterval(timerRef.current);
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopTracks = () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const processAudio = async (blob, session) => {
    setPhase('processing');
    try {
      const text = await voiceApi.transcribe(blob);
      if (session !== sessionRef.current) return;
      if (!text) {
        setError('No se detectó voz en la grabación. Intenta de nuevo, más cerca del micrófono.');
        return;
      }
      setTranscript((prev) => (prev ? `${prev}\n\n${text}` : text));

      const data = await voiceApi.extract(text, contextRef.current);
      if (session !== sessionRef.current) return;

      const changes = mapChanges(data).filter(
        (c) => formatValue(c.value) !== formatValue(valuesRef.current[c.field])
      );
      if (changes.length === 0) {
        setError('No se identificaron datos nuevos para este formulario en el dictado.');
        return;
      }
      // Los cambios nuevos reemplazan a los pendientes del mismo campo (correcciones)
      setPending((prev) => {
        const byField = new Map(prev.map((c) => [c.field, c]));
        changes.forEach((c) => byField.set(c.field, c));
        return [...byField.values()];
      });
      setSelected((prev) => ({ ...prev, ...Object.fromEntries(changes.map((c) => [c.field, true])) }));
      setExpanded(true);
    } catch (err) {
      if (session === sessionRef.current) setError(err.message || 'Error procesando la grabación.');
    } finally {
      if (session === sessionRef.current) setPhase('idle');
    }
  };

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador no permite grabar audio. Usa Chrome, Edge o Firefox actualizados.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks = [];
      const session = ++sessionRef.current;

      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        stopTracks();
        if (session !== sessionRef.current) return;
        const blob = new Blob(chunks, { type: (recorder.mimeType || 'audio/webm').split(';')[0] });
        if (blob.size < 1000) {
          setPhase('idle');
          setError('La grabación es demasiado corta.');
          return;
        }
        processAudio(blob, session);
      };

      recorder.start();
      recorderRef.current = recorder;
      setSeconds(0);
      setPhase('recording');
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_RECORDING_SECONDS && recorderRef.current?.state === 'recording') {
            recorderRef.current.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      stopTracks();
      setError(err?.name === 'NotAllowedError'
        ? 'Permiso de micrófono denegado. Habilítalo en el navegador para usar el dictado.'
        : 'No fue posible acceder al micrófono.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const cancelRecording = () => {
    sessionRef.current += 1; // invalida la captura en curso
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    stopTracks();
    setPhase('idle');
  };

  const applyChanges = () => {
    const approved = pending.filter((c) => selected[c.field]);
    if (approved.length > 0) {
      onApply(Object.fromEntries(approved.map((c) => [c.field, c.value])));
    }
    setPending([]);
    setSelected({});
  };

  const discardChanges = () => {
    sessionRef.current += 1;
    setPending([]);
    setSelected({});
    setTranscript('');
    setError('');
    setPhase('idle');
  };

  const notConfigured = status && !status.configured;
  const selectedCount = pending.filter((c) => selected[c.field]).length;

  return (
    <div className="rounded-2xl border border-[#6F2BCC]/25 bg-gradient-to-r from-[#6F2BCC]/[0.06] to-[#01FADA]/[0.08] dark:from-[#6F2BCC]/15 dark:to-[#01FADA]/5 p-3.5 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${phase === 'recording' ? 'bg-red-500 text-white animate-pulse' : 'bg-[#6F2BCC] text-white'}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5" aria-hidden="true">
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
          </svg>
        </div>

        <div className="flex-1 min-w-[180px]">
          <div className="font-extrabold text-slate-800 dark:text-white text-[13px]">Asistente de voz</div>
          <div className="text-slate-500 dark:text-slate-400">
            {phase === 'recording' && <span className="text-red-600 font-bold">Grabando… {formatTime(seconds)}</span>}
            {phase === 'processing' && <span className="text-[#6F2BCC] font-bold">Transcribiendo y organizando la información…</span>}
            {phase === 'idle' && (notConfigured
              ? 'No disponible todavía.'
              : <>Dicta los datos y revísalos antes de llenarlos{contextLabel ? <> · Sección: <b>{contextLabel}</b></> : null}.</>)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {phase === 'recording' ? (
            <>
              <button type="button" onClick={cancelRecording} className="px-3 py-2 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer">
                Cancelar
              </button>
              <button type="button" onClick={stopRecording} className="px-3.5 py-2 rounded-xl font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-white" /> Detener
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={phase === 'processing' || !status || notConfigured}
              title={notConfigured ? (status?.message || 'Configura el asistente en el backend') : 'Iniciar dictado'}
              className="px-3.5 py-2 rounded-xl font-bold bg-[#6F2BCC] hover:bg-[#5b20a8] text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" /> Grabar dictado
            </button>
          )}
        </div>
      </div>

      {notConfigured && (
        <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-300">
          {status.unavailable
            ? 'El asistente de voz requiere el backend de VetLab en ejecución.'
            : 'Falta configurar OPENAI_API_KEY, OPENAI_TRANSCRIBE_MODEL y OPENAI_TEXT_MODEL en backend/.env.'}
        </p>
      )}

      {error && (
        <div className="mt-2.5 p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 font-semibold flex justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer">✕</button>
        </div>
      )}

      {(pending.length > 0 || transcript) && (
        <div className="mt-3 space-y-3">
          {transcript && (
            <details open={expanded && pending.length === 0} className="rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10">
              <summary className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300 cursor-pointer">Transcripción</summary>
              <p className="px-3 pb-3 text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">{transcript}</p>
            </details>
          )}

          {pending.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#6F2BCC]/30 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-white/10 font-bold text-slate-700 dark:text-slate-200">
                Información identificada · revisa antes de aplicar
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-white/5 max-h-64 overflow-y-auto">
                {pending.map((c) => {
                  const before = formatValue(currentValues[c.field]);
                  return (
                    <li key={c.field}>
                      <label className="flex items-start gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5">
                        <input
                          type="checkbox"
                          checked={Boolean(selected[c.field])}
                          onChange={(e) => setSelected((s) => ({ ...s, [c.field]: e.target.checked }))}
                          className="mt-0.5 accent-[#6F2BCC]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.section} · {c.label}</div>
                          {before && (
                            <div className="text-slate-400 line-through break-words">{before}</div>
                          )}
                          <div className="text-slate-900 dark:text-white font-semibold break-words">{c.display}</div>
                          {before && <div className="text-[10px] font-bold text-amber-600">Reemplaza el valor actual</div>}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="px-3 py-2.5 border-t border-slate-100 dark:border-white/10 flex justify-end gap-2">
                <button type="button" onClick={discardChanges} className="px-3 py-1.5 rounded-lg font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={applyChanges}
                  disabled={selectedCount === 0}
                  className="px-3.5 py-1.5 rounded-lg font-bold bg-[#6F2BCC] hover:bg-[#5b20a8] text-white cursor-pointer disabled:opacity-50"
                >
                  Aplicar {selectedCount} cambio{selectedCount === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
