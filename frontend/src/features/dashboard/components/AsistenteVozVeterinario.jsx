import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { voiceApi } from '../services/voiceApi.js';
import { useIsDesktop } from '../hooks/useMediaQuery.js';

const MAX_RECORDING_SECONDS = 10 * 60;
const MIC_STORAGE_KEY = 'vetlab_voice_mic_id';
const AUTO_APPLY_STORAGE_KEY = 'vetlab_voice_auto_apply';
const GUIDE_STORAGE_KEY = 'vetlab_voice_guide_open';

// Detección de voz (RMS 0..1). El umbral se adapta al ruido de fondo del consultorio.
const SPEECH_RMS_MIN = 0.02;
const SPEECH_RMS_MAX = 0.08;
const SPEECH_MIN_MS = 500; // voz mínima para enviar un fragmento
const FINAL_SPEECH_MIN_MS = 250; // el último fragmento (al detener) puede ser más corto
const PAUSE_MS = 900; // una pausa así cierra el fragmento y se procesa mientras se sigue hablando
const LONG_SEGMENT_MS = 25000; // fragmento largo: se corta en la siguiente pausa corta
const SHORT_PAUSE_MS = 400;
const HARD_SEGMENT_MS = 45000; // corte obligatorio
const IDLE_SEGMENT_MS = 20000; // fragmento sin voz: se descarta y se empieza otro
// Con una pregunta abierta la respuesta es corta ("sí", "no" duran ~0,3 s): se envía con menos voz
// y tras una pausa más corta, para no quedar esperando a que se diga algo más.
const ANSWER_SPEECH_MIN_MS = 120;
const ANSWER_PAUSE_MS = 700;

// Frases que los modelos de transcripción "inventan" con ruido de fondo
const NOISE_TRANSCRIPT = /amara\.org|subt[ií]tulos|gracias por ver|suscr[ií]bete/i;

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

/* ------------------------- preguntas habladas (sí / no) ------------------------- */

const normalizeAnswer = (text) => String(text || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[¿?¡!.,;:"'«»()]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

/**
 * Interpreta una respuesta corta de sí / no. Devuelve 'si', 'no' o null (no es una respuesta:
 * se trata como dictado normal). Frases largas no cuentan, para no confundir un dictado que
 * empiece con "si el paciente…".
 */
export const parseYesNo = (text) => {
  const t = normalizeAnswer(text);
  if (!t || t.split(' ').length > 8) return null;
  if (/^(no|nop|nope|negativo|nada|ninguno)\b/.test(t)
    || /\bno$/.test(t)
    || /\bno (deseo|quiero|voy|gracias|por ahora|todavia|tengo|hace falta|es necesario)\b/.test(t)
    || /\bsin adjuntar\b/.test(t)) return 'no';
  if (/^(si|sip|claro|dale|ok|okay|de acuerdo|afirmativo|bueno|listo|correcto|por supuesto|vale|perfecto|adelante|por favor|hazlo)\b/.test(t)
    || /\b(voy a|quiero|deseo|vamos a|necesito) (adjuntar|subir|cargar|escuchar|oir)/.test(t)
    || /^(dime|dimelos|dimelo|leelos|leelo|lee|leemelos|cuentame|escuchar|escucharlos)\b/.test(t)) return 'si';
  if (/\b(continuar|continua|seguir|sigue|siguiente|pasa a (los )?perfiles|pasar a (los )?perfiles|ir a (los )?perfiles)\b/.test(t)) return 'no';
  return null;
};

const pickSpanishVoice = (voices) => {
  const es = (voices || []).filter((v) => /^es/i.test(v.lang));
  const prefer = ['es-CO', 'es-MX', 'es-US', 'es-419', 'es-ES'];
  for (const lang of prefer) {
    const found = es.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
    if (found) return found;
  }
  return es[0] || null;
};

/**
 * Asistente de voz veterinario.
 *
 * Dictado continuo: el audio se corta en cada pausa natural y cada fragmento se transcribe y
 * organiza mientras el veterinario sigue hablando.
 *  - "Llenar mientras hablo" activo: los datos se escriben en el formulario a medida que llegan.
 *  - Inactivo: los cambios se acumulan para revisarlos y aplicarlos al final.
 *
 * Props:
 *  - contextSection: sección visible del formulario (pista para la IA)
 *  - mapChanges(data): convierte la respuesta de la IA en [{ field, label, section, value, display }]
 *  - currentValues: valores actuales del formulario (para no repetir lo que ya está)
 *  - onApply(partial): recibe { campo: valor } con los cambios a escribir
 *  - onActivityChange(active): true mientras se graba o quedan fragmentos por procesar
 *  - guide: guion de dictado del paso visible { title, items: [{ topic, say, required, done, note }], tip }
 *    para que el veterinario sepa qué decir sin abrir nada aparte
 *  - question: pregunta hablada { id, text, onAnswer(answer: 'si'|'no') → frase de confirmación opcional }.
 *    El asistente la lee en voz alta (voz del navegador), escucha la respuesta con el mismo dictado
 *    (si el micrófono estaba apagado lo abre y lo cierra al responder) y descarta lo que se graba
 *    mientras habla para no oírse a sí mismo.
 */
export default function AsistenteVozVeterinario({
  contextSection,
  contextLabel,
  scope, // esquema reducido de la IA para este formulario (ej. 'qpcr'): respuestas más rápidas
  mapChanges,
  currentValues = {},
  onApply,
  onActivityChange,
  guide = null,
  question = null,
  questionOnly = false, // solo la pregunta hablada: sin panel de dictado ni barra lateral
  // { patientId, context }: guarda el audio completo de cada dictado en el paciente (y su enlace en Kea)
  audioArchive = null,
  onRecordingSaved,
}) {
  const [status, setStatus] = useState(null);
  const [recording, setRecording] = useState(false);
  const [queued, setQueued] = useState(0); // fragmentos en proceso
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [pending, setPending] = useState([]); // cambios por revisar (modo revisión)
  const [selected, setSelected] = useState({});
  const [applied, setApplied] = useState([]); // cambios ya escritos (modo en vivo)
  const [level, setLevel] = useState(0);
  const [mics, setMics] = useState([]);
  const [micId, setMicId] = useState(() => {
    try { return localStorage.getItem(MIC_STORAGE_KEY) || ''; } catch (_) { return ''; }
  });
  const [micLabel, setMicLabel] = useState('');
  const [autoApply, setAutoApply] = useState(() => {
    try { return localStorage.getItem(AUTO_APPLY_STORAGE_KEY) !== 'false'; } catch (_) { return true; }
  });
  const [guideOpen, setGuideOpen] = useState(() => {
    try { return localStorage.getItem(GUIDE_STORAGE_KEY) !== 'false'; } catch (_) { return true; }
  });
  const toggleGuide = () => {
    setGuideOpen((open) => {
      try { localStorage.setItem(GUIDE_STORAGE_KEY, String(!open)); } catch (_) { /* nada */ }
      return !open;
    });
  };

  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const audioCtxRef = useRef(null);
  const meterRafRef = useRef(null);
  const segRef = useRef(null); // fragmento que se está grabando
  const vadRef = useRef({ ok: true, noiseFloor: 0.01, lastTick: 0 });
  const queueRef = useRef(Promise.resolve());
  const sentAnyRef = useRef(false); // la sesión envió al menos un fragmento con voz
  const transcriptRef = useRef('');
  const panelRef = useRef(null);
  const dockRef = useRef(null);
  const [dockLeft, setDockLeft] = useState(null);

  // La barra lateral se pega al borde izquierdo del formulario (el modal que contiene al asistente).
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const anchor = panel.closest('[data-voice-anchor]') || panel;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.width === 0) return; // aún no está visible
      const dockWidth = dockRef.current?.offsetWidth || 60;
      const left = rect.left - dockWidth - 12;
      setDockLeft(Math.max(8, Math.round(left)));
    };
    place();
    // El formulario puede moverse sin cambiar de tamaño (animaciones, menú lateral, barra de scroll):
    // se revisa la posición cada poco, es un cálculo barato.
    const settle = setInterval(place, 400);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(anchor);
    window.addEventListener('resize', place);
    return () => {
      clearInterval(settle);
      ro?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, []);
  const sessionRef = useRef(0); // identifica la captura vigente; descarta respuestas atrasadas
  const mimeTypeRef = useRef('');

  // Grabación completa del dictado (en paralelo a los fragmentos) para guardarla en el paciente
  const fullRecRef = useRef(null);
  const archiveRef = useRef(audioArchive);
  archiveRef.current = audioArchive;
  const onRecordingSavedRef = useRef(onRecordingSaved);
  onRecordingSavedRef.current = onRecordingSaved;
  const [archiveState, setArchiveState] = useState(null); // { state: 'saving'|'saved'|'error', message }
  useEffect(() => {
    if (archiveState?.state !== 'saved') return undefined;
    const t = setTimeout(() => setArchiveState(null), 6000);
    return () => clearTimeout(t);
  }, [archiveState]);

  const contextRef = useRef(contextSection);
  contextRef.current = contextSection;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const valuesRef = useRef(currentValues);
  valuesRef.current = currentValues;
  const mapChangesRef = useRef(mapChanges);
  mapChangesRef.current = mapChanges;
  const onApplyRef = useRef(onApply);
  onApplyRef.current = onApply;
  // Celular / tablet (< 1024 px): el dictado es solo el botón fijo, sin el panel dentro del
  // formulario; por eso lo dictado se escribe directo en el formulario (no queda nada por revisar).
  const isCompact = !useIsDesktop();
  const autoApplyRef = useRef(autoApply);
  autoApplyRef.current = isCompact || autoApply;
  const questionRef = useRef(question);
  questionRef.current = question;
  const questionOnlyRef = useRef(questionOnly);
  questionOnlyRef.current = questionOnly;
  // Hay una pregunta hablada esperando su "sí" o "no"
  const awaitingAnswer = () => Boolean(questionRef.current?.id) && answeredRef.current !== questionRef.current.id;
  const notConfiguredRef = useRef(false);
  notConfiguredRef.current = Boolean(status && !status.configured);

  // Voz del asistente: mientras habla, lo que capta el micrófono es su propia voz y se descarta
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState(''); // última respuesta que no se entendió como sí / no
  const repromptsRef = useRef(0);
  const speakingRef = useRef(false);
  const speakTokenRef = useRef(0);
  const speakKindRef = useRef(null); // 'question' | 'ack'
  const autoStartedRef = useRef(false); // el micrófono se abrió solo para escuchar la respuesta
  const answeredRef = useRef(null); // id de la última pregunta respondida
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const active = recording || queued > 0;
  useEffect(() => { onActivityChange?.(active); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al desaparecer el asistente ya no hay dictado activo
  const onActivityRef = useRef(onActivityChange);
  onActivityRef.current = onActivityChange;
  useEffect(() => () => onActivityRef.current?.(false), []);

  const refreshMics = async () => {
    try {
      const devices = await navigator.mediaDevices?.enumerateDevices?.();
      const inputs = (devices || []).filter((d) => d.kind === 'audioinput' && d.deviceId);
      setMics(inputs.filter((d) => d.label));
    } catch (_) { /* sin lista: se usa el micrófono predeterminado */ }
  };

  const stopMeter = () => {
    cancelAnimationFrame(meterRafRef.current);
    meterRafRef.current = null;
    audioCtxRef.current?.close?.().catch(() => {});
    audioCtxRef.current = null;
    setLevel(0);
  };

  const stopTracks = () => {
    clearInterval(timerRef.current);
    stopMeter();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    voiceApi.getStatus().then(setStatus);
    refreshMics();
    return () => {
      // Se cerró el formulario en pleno dictado: ese audio no se guarda (como al cancelar)
      const rec = fullRecRef.current;
      fullRecRef.current = null;
      if (rec) {
        rec.discard = true;
        if (rec.recorder.state !== 'inactive') rec.recorder.stop();
      }
      sessionRef.current += 1;
      const seg = segRef.current;
      segRef.current = null;
      if (seg?.recorder.state === 'recording') seg.recorder.stop();
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(meterRafRef.current);
      audioCtxRef.current?.close?.().catch(() => {});
    };
  }, []);

  /* ---------------------------- procesamiento ---------------------------- */

  /** Transcribe y organiza un fragmento. Corre en paralelo con los demás fragmentos. */
  const analyzeSegment = async (blob, session, short = false) => {
    const text = await voiceApi.transcribe(blob, transcriptRef.current.slice(-400));
    if (session !== sessionRef.current || !text || NOISE_TRANSCRIPT.test(text)) return { text: '' };
    // Con una pregunta abierta, un "sí" o "no" corto es la respuesta (no se manda a organizar)
    const q = questionRef.current;
    if (q && answeredRef.current !== q.id) {
      const answer = parseYesNo(text);
      if (answer) return { text, answer, questionId: q.id };
    }
    // Solo pregunta: si no se entendió un sí / no, se avisa y se vuelve a pedir
    if (questionOnlyRef.current) {
      return q && answeredRef.current !== q.id ? { text, unrecognized: true, questionId: q.id } : { text: '' };
    }
    // Fragmento demasiado corto para ser dictado: si no es un sí / no, se ignora
    if (short) return { text: '' };
    const data = await voiceApi.extract(text, contextRef.current, scopeRef.current);
    return { text, data };
  };

  /** Escribe el resultado de un fragmento. Se ejecuta en el orden del dictado (las correcciones ganan). */
  const applySegment = ({ text, data, answer, questionId, unrecognized }, session) => {
    if (session !== sessionRef.current || !text) return;
    if (unrecognized) {
      const q = questionRef.current;
      if (q?.id === questionId && answeredRef.current !== q.id) {
        setHeard(text);
        // Se repite por voz hasta dos veces (un ruido no debe volverse un bucle de "no te entendí")
        if (repromptsRef.current < 2) {
          repromptsRef.current += 1;
          speak('No te entendí. Responde sí o no.', { kind: 'question' });
        }
      }
      return;
    }
    setHeard('');
    transcriptRef.current = transcriptRef.current ? `${transcriptRef.current} ${text}` : text;
    setTranscript(transcriptRef.current);

    if (answer) {
      if (questionRef.current?.id === questionId) answerQuestion(answer);
      return;
    }

    const changes = mapChangesRef.current(data).filter(
      (c) => formatValue(c.value) !== formatValue(valuesRef.current[c.field])
    );
    if (changes.length === 0) return;

    if (autoApplyRef.current) {
      onApplyRef.current(Object.fromEntries(changes.map((c) => [c.field, c.value])));
      const stamp = Date.now();
      setApplied((prev) => {
        const fresh = changes.map((c) => ({ ...c, key: `${stamp}-${c.field}` }));
        // Una línea por campo: la corrección más reciente reemplaza a la anterior
        return [...fresh, ...prev.filter((p) => !changes.some((c) => c.field === p.field))].slice(0, 30);
      });
    } else {
      setPending((prev) => {
        const byField = new Map(prev.map((c) => [c.field, c]));
        changes.forEach((c) => byField.set(c.field, c));
        return [...byField.values()];
      });
      setSelected((prev) => ({ ...prev, ...Object.fromEntries(changes.map((c) => [c.field, true])) }));
    }
  };

  const enqueue = (blob, session, short = false) => {
    setQueued((q) => q + 1);
    // El análisis arranca de inmediato; la cola solo ordena la escritura en el formulario
    const work = analyzeSegment(blob, session, short);
    work.catch(() => {}); // el error se reporta al llegar su turno en la cola
    queueRef.current = queueRef.current.then(async () => {
      try {
        applySegment(await work, session);
      } catch (err) {
        if (session === sessionRef.current) setError(err.message || 'Error procesando el dictado.');
      } finally {
        if (session === sessionRef.current) setQueued((q) => Math.max(0, q - 1));
      }
    });
  };

  /* ------------------------------ grabación ------------------------------ */

  const finishSegment = (seg) => {
    if (seg.final) stopTracks();
    if (seg.session !== sessionRef.current) return;

    const minSpeech = awaitingAnswer() ? ANSWER_SPEECH_MIN_MS : seg.final ? FINAL_SPEECH_MIN_MS : SPEECH_MIN_MS;
    // Sin medidor de volumen no se puede saber si hubo voz: se envía
    const hasSpeech = !vadRef.current.ok || seg.speechMs >= minSpeech;
    const blob = new Blob(seg.chunks, { type: (seg.recorder.mimeType || 'audio/webm').split(';')[0] });
    if (!seg.discard && !seg.muted && hasSpeech && blob.size >= 1000) {
      sentAnyRef.current = true;
      spokenSessionsRef.current.add(seg.session);
      const short = vadRef.current.ok && seg.speechMs < (seg.final ? FINAL_SPEECH_MIN_MS : SPEECH_MIN_MS);
      enqueue(blob, seg.session, short);
    }

    if (seg.final && !sentAnyRef.current) {
      setError(`No se captó voz desde "${seg.micLabel || 'el micrófono predeterminado'}". Elige otro micrófono en la lista o revisa que no esté silenciado en Windows.`);
    }
  };

  const startSegment = (stream, session) => {
    const mimeType = mimeTypeRef.current;
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const seg = {
      recorder,
      session,
      chunks: [],
      startedAt: performance.now(),
      lastSpeechAt: 0,
      speechMs: 0,
      micLabel: stream.getAudioTracks()[0]?.label || '',
      muted: speakingRef.current, // grabado mientras habla el asistente: se descarta
    };
    recorder.ondataavailable = (e) => { if (e.data.size > 0) seg.chunks.push(e.data); };
    recorder.onstop = () => finishSegment(seg);
    recorder.start();
    segRef.current = seg;
  };

  /* ------------------- audio completo del dictado (archivo) ------------------- */

  const spokenSessionsRef = useRef(new Set()); // sesiones de dictado en las que se captó voz

  /** Graba el dictado completo en paralelo a los fragmentos (solo si hay paciente al que guardarlo). */
  const startFullRecording = (stream, session) => {
    const archive = archiveRef.current;
    // Las respuestas sí / no a una pregunta hablada no son un dictado: no se guardan
    if (!archive?.patientId || questionOnlyRef.current || autoStartedRef.current) return;
    try {
      const mimeType = mimeTypeRef.current;
      // 32 kbps: voz clara y ~2,4 MB para el máximo de 10 minutos
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000, ...(mimeType ? { mimeType } : {}) });
      const rec = {
        recorder,
        session,
        chunks: [],
        startedAt: Date.now(),
        transcriptStart: transcriptRef.current.length,
        patientId: archive.patientId,
        context: archive.context || contextLabel || '',
        discard: false,
      };
      recorder.ondataavailable = (e) => { if (e.data.size > 0) rec.chunks.push(e.data); };
      recorder.onstop = () => saveFullRecording(rec);
      recorder.start(1000);
      fullRecRef.current = rec;
    } catch (_) {
      fullRecRef.current = null; // sin archivo de audio; el dictado sigue funcionando
    }
  };

  /** Termina la grabación completa: se guarda, o se descarta si el dictado se canceló. */
  const endFullRecording = ({ discard = false } = {}) => {
    const rec = fullRecRef.current;
    fullRecRef.current = null;
    if (!rec) return;
    rec.discard = discard;
    rec.durationSec = (Date.now() - rec.startedAt) / 1000;
    if (rec.recorder.state !== 'inactive') rec.recorder.stop();
    else saveFullRecording(rec);
  };

  const saveFullRecording = async (rec) => {
    if (rec.discard || rec.saved) return;
    rec.saved = true;
    const blob = new Blob(rec.chunks, { type: (rec.recorder.mimeType || 'audio/webm').split(';')[0] });
    if (blob.size < 2000) return;
    // Espera a que se transcriban todos los fragmentos de este dictado (el último se cierra al detener)
    await new Promise((resolve) => setTimeout(resolve, 400));
    for (let i = 0; i < 40; i++) {
      const pendingQueue = queueRef.current;
      await pendingQueue.catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 60));
      if (pendingQueue === queueRef.current) break;
    }
    if (!spokenSessionsRef.current.has(rec.session)) return; // no se captó voz
    const full = transcriptRef.current;
    const transcript = full.slice(Math.min(rec.transcriptStart, full.length)).trim();
    setArchiveState({ state: 'saving' });
    try {
      const saved = await voiceApi.saveRecording({
        patientId: rec.patientId,
        blob,
        transcript,
        durationSec: rec.durationSec,
        context: rec.context,
      });
      setArchiveState({ state: 'saved' });
      onRecordingSavedRef.current?.(saved);
    } catch (err) {
      setArchiveState({ state: 'error', message: err.message || 'No se pudo guardar el audio del dictado.' });
    }
  };

  /** Cierra el fragmento actual y sigue grabando en uno nuevo (sin cortar el micrófono). */
  const rotateSegment = ({ discard = false } = {}) => {
    const seg = segRef.current;
    if (!seg || seg.recorder.state !== 'recording') return;
    seg.discard = discard;
    segRef.current = null;
    seg.recorder.stop();
    if (streamRef.current) startSegment(streamRef.current, seg.session);
  };

  /** Medidor de volumen + detección de pausas para cortar los fragmentos. */
  const startMeter = (stream) => {
    vadRef.current = { ok: true, noiseFloor: 0.01, lastTick: 0 };
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { vadRef.current.ok = false; return; }
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      ctx.resume?.().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      // Si el navegador deja el analizador pausado no hay detección de pausas: se envía todo al detener
      setTimeout(() => { if (audioCtxRef.current === ctx && ctx.state !== 'running') vadRef.current.ok = false; }, 1500);

      const tick = () => {
        meterRafRef.current = requestAnimationFrame(tick);
        if (ctx.state !== 'running') return;
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        setLevel(Math.min(1, rms * 6));

        const vad = vadRef.current;
        const now = performance.now();
        const dt = vad.lastTick ? Math.min(250, now - vad.lastTick) : 0;
        vad.lastTick = now;
        const threshold = Math.min(SPEECH_RMS_MAX, Math.max(SPEECH_RMS_MIN, vad.noiseFloor * 3));
        const seg = segRef.current;
        if (seg?.muted) return; // el asistente está hablando
        if (rms > threshold) {
          if (seg) { seg.speechMs += dt; seg.lastSpeechAt = now; }
        } else {
          vad.noiseFloor = vad.noiseFloor * 0.98 + rms * 0.02;
        }
        if (!seg) return;

        const age = now - seg.startedAt;
        const sinceSpeech = now - (seg.lastSpeechAt || seg.startedAt);
        const answering = awaitingAnswer();
        if (seg.speechMs >= (answering ? ANSWER_SPEECH_MIN_MS : SPEECH_MIN_MS)) {
          if (sinceSpeech >= (answering ? ANSWER_PAUSE_MS : PAUSE_MS)
            || (age >= LONG_SEGMENT_MS && sinceSpeech >= SHORT_PAUSE_MS)
            || age >= HARD_SEGMENT_MS) {
            rotateSegment();
          }
        } else if (age >= IDLE_SEGMENT_MS) {
          rotateSegment({ discard: true });
        }
      };
      tick();
    } catch (_) {
      vadRef.current.ok = false;
    }
  };

  const handleMicChange = (id) => {
    setMicId(id);
    try { id ? localStorage.setItem(MIC_STORAGE_KEY, id) : localStorage.removeItem(MIC_STORAGE_KEY); } catch (_) { /* nada */ }
  };

  const handleAutoApplyChange = (value) => {
    setAutoApply(value);
    try { localStorage.setItem(AUTO_APPLY_STORAGE_KEY, String(value)); } catch (_) { /* nada */ }
  };

  const stopRecording = () => {
    autoStartedRef.current = false;
    clearInterval(timerRef.current);
    setRecording(false);
    endFullRecording();
    const seg = segRef.current;
    segRef.current = null;
    if (seg?.recorder.state === 'recording') {
      seg.final = true;
      seg.recorder.stop(); // finishSegment libera el micrófono
    } else {
      stopTracks();
    }
  };

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador no permite grabar audio. Usa Chrome, Edge o Firefox actualizados.');
      return;
    }
    try {
      const audioConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: micId ? { ...audioConstraints, deviceId: { exact: micId } } : audioConstraints,
        });
      } catch (err) {
        // El micrófono guardado ya no existe (desconectado): se usa el predeterminado
        if (micId && (err?.name === 'OverconstrainedError' || err?.name === 'NotFoundError')) {
          handleMicChange('');
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        } else {
          throw err;
        }
      }
      streamRef.current = stream;
      setMicLabel(stream.getAudioTracks()[0]?.label || '');
      refreshMics();
      mimeTypeRef.current = pickMimeType();
      sentAnyRef.current = false;
      const session = ++sessionRef.current;
      startMeter(stream);
      startSegment(stream, session);
      startFullRecording(stream, session);

      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopTracks();
      setError(err?.name === 'NotAllowedError'
        ? 'Permiso de micrófono denegado. Habilítalo en el navegador para usar el dictado.'
        : 'No fue posible acceder al micrófono.');
    }
  };

  // Límite de duración de una sesión de dictado
  useEffect(() => {
    if (recording && seconds >= MAX_RECORDING_SECONDS) stopRecording();
  }, [recording, seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelRecording = () => {
    endFullRecording({ discard: true });
    sessionRef.current += 1; // descarta lo que esté en camino (lo ya llenado se conserva)
    const seg = segRef.current;
    segRef.current = null;
    if (seg?.recorder.state === 'recording') seg.recorder.stop();
    stopTracks();
    setRecording(false);
    setQueued(0);
    autoStartedRef.current = false;
  };

  /* --------------------------- voz del asistente --------------------------- */

  const endSpeaking = (token, onDone) => {
    // Un respiro tras terminar para que el eco de la última palabra no entre como respuesta
    setTimeout(() => {
      if (token !== speakTokenRef.current) return;
      speakingRef.current = false;
      speakKindRef.current = null;
      setSpeaking(false);
      rotateSegment({ discard: true });
      onDone?.();
    }, 350);
  };

  /** Lee un texto en voz alta con una voz en español del navegador. */
  const speak = (text, { kind = 'ack', onDone } = {}) => {
    const synth = canSpeak ? window.speechSynthesis : null;
    const token = ++speakTokenRef.current;
    if (!synth || !text) {
      if (speakingRef.current) { speakingRef.current = false; setSpeaking(false); }
      onDone?.();
      return;
    }
    let started = false;
    const run = () => {
      if (started || token !== speakTokenRef.current) return;
      started = true;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voice = pickSpanishVoice(synth.getVoices());
      u.lang = voice?.lang || 'es-CO';
      if (voice) u.voice = voice;
      u.rate = 1.03;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(safety);
        endSpeaking(token, onDone);
      };
      // Algunos navegadores no avisan al terminar: tope según la longitud del texto
      const safety = setTimeout(finish, 3000 + text.length * 90);
      u.onend = finish;
      u.onerror = finish;
      speakingRef.current = true;
      speakKindRef.current = kind;
      setSpeaking(true);
      rotateSegment({ discard: true }); // lo que se grabe desde aquí es la voz del asistente
      synth.speak(u);
      synth.resume?.();
    };
    if (synth.getVoices().length > 0) {
      run();
    } else {
      // Las voces cargan de forma asíncrona la primera vez
      synth.addEventListener?.('voiceschanged', run, { once: true });
      setTimeout(run, 700);
    }
  };

  const stopSpeaking = () => {
    speakTokenRef.current += 1;
    if (canSpeak) window.speechSynthesis.cancel();
    if (speakingRef.current) {
      speakingRef.current = false;
      speakKindRef.current = null;
      setSpeaking(false);
      rotateSegment({ discard: true });
    }
  };

  /** Registra la respuesta (voz o botón), dice la confirmación y cierra el micrófono si se abrió solo. */
  const answerQuestion = (answer) => {
    const q = questionRef.current;
    if (!q || answeredRef.current === q.id) return;
    answeredRef.current = q.id;
    if (speakKindRef.current === 'question') stopSpeaking();
    const ack = q.onAnswer?.(answer);
    if (ack) speak(ack, { kind: 'ack' });
    if (autoStartedRef.current) {
      autoStartedRef.current = false;
      stopRecording();
    }
  };

  /** Lee la pregunta y deja el micrófono escuchando la respuesta. */
  const askQuestion = () => {
    const q = questionRef.current;
    if (!q?.text || notConfiguredRef.current) return;
    speak(q.text, {
      kind: 'question',
      onDone: () => {
        const current = questionRef.current;
        if (!current || current.id !== q.id || answeredRef.current === q.id) return;
        if (!streamRef.current) {
          autoStartedRef.current = true;
          startRecording();
        }
      },
    });
  };

  const questionId = question?.id || null;
  useEffect(() => {
    if (!questionId) return undefined;
    answeredRef.current = null;
    repromptsRef.current = 0;
    setHeard('');
    askQuestion();
    return () => {
      // La pregunta se cerró (respondida con un clic o al cambiar de paso)
      if (speakKindRef.current === 'question') stopSpeaking();
      if (autoStartedRef.current && answeredRef.current !== questionId) {
        autoStartedRef.current = false;
        cancelRecording();
      }
    };
  }, [questionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyChanges = () => {
    const approved = pending.filter((c) => selected[c.field]);
    if (approved.length > 0) {
      onApplyRef.current(Object.fromEntries(approved.map((c) => [c.field, c.value])));
    }
    setPending([]);
    setSelected({});
  };

  const discardChanges = () => {
    setPending([]);
    setSelected({});
  };

  const clearHistory = () => {
    setApplied([]);
    setTranscript('');
    transcriptRef.current = '';
    setError('');
  };

  const notConfigured = status && !status.configured;
  const selectedCount = pending.filter((c) => selected[c.field]).length;
  const processingLabel = queued > 0 ? `Organizando ${queued} fragmento${queued === 1 ? '' : 's'}…` : '';
  const levelPct = Math.round(level * 100);

  // Pregunta hablada en curso (sí / no)
  const questionBanner = !notConfigured && question?.text ? (
    <div className={`${questionOnly ? '' : 'mt-2.5 '}p-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-[#6F2BCC]/40 flex flex-wrap items-center gap-3 text-xs`} role="status" aria-live="polite">
      <span className={`text-lg ${speaking ? 'animate-pulse' : ''}`} aria-hidden="true">{speaking ? '🔊' : '🎙️'}</span>
      <div className="flex-1 min-w-[180px]">
        <div className="font-bold text-[#2B017C] dark:text-purple-200">{question.text}</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          {speaking
            ? 'Preguntando…'
            : recording
            ? <>Te escucho: responde <b>«sí»</b> o <b>«no»</b>.</>
            : questionOnly
            ? 'Responde con los botones o pulsa «Repetir» para contestar por voz.'
            : 'Responde con los botones del formulario o pulsa «Repetir» para contestar por voz.'}
        </div>
        {heard && !speaking && (
          <div className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            Escuché «{heard}» y no lo entendí como sí o no. Inténtalo de nuevo.
          </div>
        )}
        {questionOnly && error && (
          <div className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-300">{error}</div>
        )}
        {queued > 0 && !speaking && (
          <div className="mt-1 text-[11px] font-bold text-[#6F2BCC]">Entendiendo tu respuesta…</div>
        )}
      </div>
      <div className="flex items-center gap-2">
        {questionOnly && (
          <>
            <button
              type="button"
              onClick={() => answerQuestion('si')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#6F2BCC] hover:bg-[#5b20a8] text-white cursor-pointer"
            >
              Sí
            </button>
            <button
              type="button"
              onClick={() => answerQuestion('no')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-white/20 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
            >
              No
            </button>
          </>
        )}
        {canSpeak && (
          <button
            type="button"
            onClick={askQuestion}
            disabled={speaking}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#6F2BCC] border border-[#6F2BCC]/40 hover:bg-[#6F2BCC]/[0.06] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            🔊 Repetir
          </button>
        )}
      </div>
    </div>
  ) : null;

  if (questionOnly) {
    return questionBanner ? <div ref={panelRef}>{questionBanner}</div> : null;
  }

  // Barra lateral fija: grabar/detener siempre a la mano, sin importar el scroll del formulario.
  const dock = !notConfigured && typeof document !== 'undefined' && createPortal(
    <div
      ref={dockRef}
      style={isCompact ? undefined : { left: dockLeft ?? 8 }}
      className={isCompact
        // Celular / tablet: botón flotante abajo a la derecha, por encima de la barra de navegación del formulario
        ? 'fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[70] flex flex-row items-center gap-2 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-[#6F2BCC]/30 shadow-xl text-[10px]'
        : 'fixed top-1/2 -translate-y-1/2 z-[70] flex flex-col items-center gap-2 px-1.5 py-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-[#6F2BCC]/30 shadow-xl text-[10px]'}
      role="toolbar"
      aria-label="Dictado por voz"
    >
      <div className={`${isCompact ? 'hidden' : 'flex'} w-8 h-8 rounded-xl items-center justify-center ${recording ? 'bg-red-500 text-white animate-pulse' : 'bg-[#6F2BCC]/10 text-[#6F2BCC]'}`} title="Asistente de voz">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
        </svg>
      </div>

      {recording && (
        <>
          <span className="font-bold text-red-600 tabular-nums">{formatTime(seconds)}</span>
          <div
            className={`w-1.5 ${isCompact ? 'h-9' : 'h-14'} rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden flex flex-col justify-end`}
            role="meter"
            aria-label="Volumen del micrófono"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={levelPct}
          >
            <div className={`w-full rounded-full transition-[height] duration-75 ${level > 0.08 ? 'bg-emerald-500' : 'bg-slate-400'}`} style={{ height: `${levelPct}%` }} />
          </div>
        </>
      )}

      {queued > 0 && (
        <span className="flex flex-col items-center text-[#6F2BCC] font-bold" title={processingLabel}>
          <span className="w-3.5 h-3.5 rounded-full border-2 border-[#6F2BCC]/30 border-t-[#6F2BCC] animate-spin" aria-hidden="true" />
          <span className="mt-0.5">{queued}</span>
          <span className="sr-only">{processingLabel}</span>
        </span>
      )}

      {recording ? (
        <>
          <button
            type="button"
            onClick={stopRecording}
            title="Detener dictado"
            className={`${isCompact ? 'order-last w-14 h-14 rounded-2xl' : 'w-11 h-11 rounded-xl'} bg-red-600 hover:bg-red-700 text-white cursor-pointer flex flex-col items-center justify-center gap-0.5 font-bold`}
          >
            <span className="w-3 h-3 rounded-sm bg-white" aria-hidden="true" />
            <span className="text-[9px]">Detener</span>
          </button>
          <button
            type="button"
            onClick={cancelRecording}
            title="Cancelar dictado (descarta lo que falta procesar)"
            className="w-11 py-1 rounded-lg text-[9px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
          >
            Cancelar
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={startRecording}
          disabled={!status}
          title="Grabar dictado"
          aria-label="Grabar dictado por voz"
          className={`${isCompact ? 'w-14 h-14 rounded-2xl shadow-lg shadow-[#6F2BCC]/30' : 'w-11 h-11 rounded-xl'} bg-[#6F2BCC] hover:bg-[#5b20a8] text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-0.5 font-bold`}
        >
          <span className="w-3 h-3 rounded-full bg-red-400" aria-hidden="true" />
          <span className="text-[9px]">Grabar</span>
        </button>
      )}
    </div>,
    document.body,
  );

  // En celular / tablet el panel solo aparece si hay algo que atender (pregunta, error o cambios por revisar)
  const compactShowsPanel = Boolean(questionBanner) || Boolean(error) || pending.length > 0 || archiveState?.state === 'error';

  return (
    <>
    {dock}
    <div ref={panelRef} className={`${isCompact && !compactShowsPanel ? 'hidden' : ''} rounded-2xl border border-[#6F2BCC]/25 bg-gradient-to-r from-[#6F2BCC]/[0.06] to-[#01FADA]/[0.08] dark:from-[#6F2BCC]/15 dark:to-[#01FADA]/5 p-3.5 text-xs`}>
      {!isCompact && (
      <div className="flex flex-wrap items-center gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${recording ? 'bg-red-500 text-white animate-pulse' : 'bg-[#6F2BCC] text-white'}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5" aria-hidden="true">
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
          </svg>
        </div>

        <div className="flex-1 min-w-[180px]">
          <div className="font-extrabold text-slate-800 dark:text-white text-[13px]">Asistente de voz</div>
          <div className="text-slate-500 dark:text-slate-400" aria-live="polite">
            {recording && (
              <div className="space-y-1">
                <span className="text-red-600 font-bold">Escuchando… {formatTime(seconds)}</span>
                {processingLabel && <span className="ml-2 text-[#6F2BCC] font-bold">{processingLabel}</span>}
                <div className="flex items-center gap-2">
                  <div
                    className="h-1.5 w-32 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden"
                    role="meter"
                    aria-label="Volumen del micrófono"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(level * 100)}
                  >
                    <div className={`h-full rounded-full transition-[width] duration-75 ${level > 0.08 ? 'bg-emerald-500' : 'bg-slate-400'}`} style={{ width: `${Math.round(level * 100)}%` }} />
                  </div>
                  <span className="text-[10px] text-slate-400 truncate max-w-[220px]" title={micLabel}>
                    {level > 0.08 ? 'Se escucha bien' : 'Habla para ver el nivel'}{micLabel ? ` · ${micLabel}` : ''}
                  </span>
                </div>
              </div>
            )}
            {!recording && processingLabel && <span className="text-[#6F2BCC] font-bold">{processingLabel}</span>}
            {!recording && !processingLabel && (notConfigured
              ? 'No disponible todavía.'
              : <>
                  {autoApply
                    ? 'Dicta con pausas naturales: los datos se llenan mientras hablas'
                    : 'Dicta los datos y revísalos antes de llenarlos'}
                  {contextLabel ? <> · Sección: <b>{contextLabel}</b></> : null}.
                </>)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {recording ? (
            <>
              <button type="button" onClick={cancelRecording} className="px-3 py-2 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10 cursor-pointer">
                Cancelar
              </button>
              <button type="button" onClick={stopRecording} className="px-3.5 py-2 rounded-xl font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-white" /> Detener
              </button>
            </>
          ) : (
            <>
              {mics.length > 1 && (
                <select
                  value={micId}
                  onChange={(e) => handleMicChange(e.target.value)}
                  className="max-w-[190px] px-2 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200 truncate"
                  aria-label="Micrófono"
                  title="Micrófono para el dictado"
                >
                  <option value="">Micrófono predeterminado</option>
                  {mics.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}
                </select>
              )}
              <button
                type="button"
                onClick={startRecording}
                disabled={!status || notConfigured}
                title={notConfigured ? (status?.message || 'Configura el asistente en el backend') : 'Iniciar dictado'}
                className="px-3.5 py-2 rounded-xl font-bold bg-[#6F2BCC] hover:bg-[#5b20a8] text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-red-400" /> Grabar dictado
              </button>
            </>
          )}
        </div>
      </div>

      )}

      {!isCompact && !notConfigured && (
        <label className="mt-2 inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoApply}
            onChange={(e) => handleAutoApplyChange(e.target.checked)}
            className="accent-[#6F2BCC]"
          />
          Llenar el formulario mientras hablo
        </label>
      )}

      {!questionOnly && questionBanner}

      {!isCompact && !notConfigured && guide?.items?.length > 0 && (() => {
        const required = guide.items.filter((i) => i.required);
        const pendingRequired = required.filter((i) => !i.done).length;
        return (
          <div className="mt-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-[#6F2BCC]/20 overflow-hidden">
            <button
              type="button"
              onClick={toggleGuide}
              aria-expanded={guideOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#6F2BCC]/[0.04]"
            >
              <span className="font-bold text-slate-700 dark:text-slate-200">
                🗣️ Qué decir · {guide.title}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {required.length > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${pendingRequired ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>
                    {pendingRequired ? `Faltan ${pendingRequired} obligatorio${pendingRequired === 1 ? '' : 's'}` : 'Obligatorios completos'}
                  </span>
                )}
                <span className="text-slate-400 text-[10px]">{guideOpen ? 'Ocultar' : 'Ver guion'}</span>
              </span>
            </button>
            {guideOpen && (
              <div className="px-3 pb-2.5">
                <ol className="space-y-1.5">
                  {guide.items.map((item, i) => (
                    <li key={item.topic} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 w-4 h-4 rounded-full shrink-0 flex items-center justify-center text-[9px] font-black ${
                          item.required && item.done
                            ? 'bg-emerald-500 text-white'
                            : item.required
                            ? 'bg-amber-400 text-white'
                            : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-300'
                        }`}
                        aria-hidden="true"
                      >
                        {item.required && item.done ? '✓' : i + 1}
                      </span>
                      <div className="min-w-0 flex-1 leading-snug">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{item.topic}</span>
                        {item.required && !item.done && <span className="ml-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">(falta)</span>}
                        {!item.required && <span className="ml-1 text-[10px] text-slate-400">(opcional)</span>}
                        <div className="text-[#2B017C] dark:text-purple-200 italic">{item.say}</div>
                        {item.note && <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.note}</div>}
                      </div>
                    </li>
                  ))}
                </ol>
                {guide.tip && (
                  <p className="mt-2 pt-2 border-t border-slate-100 dark:border-white/10 text-[10px] text-slate-500 dark:text-slate-400">{guide.tip}</p>
                )}
              </div>
            )}
          </div>
        );
      })()}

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
          <button type="button" onClick={() => setError('')} className="cursor-pointer" aria-label="Cerrar aviso">✕</button>
        </div>
      )}

      {archiveState && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-2.5 p-2.5 rounded-xl border font-semibold flex justify-between gap-2 ${archiveState.state === 'error'
            ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
            : 'bg-white/70 dark:bg-slate-900/60 border-[#6F2BCC]/20 text-slate-600 dark:text-slate-300'}`}
        >
          <span>
            {archiveState.state === 'saving' && '💾 Guardando el audio del dictado en la ficha del paciente…'}
            {archiveState.state === 'saved' && '✅ Audio del dictado guardado en la ficha del paciente.'}
            {archiveState.state === 'error' && `No se pudo guardar el audio del dictado: ${archiveState.message}`}
          </span>
          {archiveState.state !== 'saving' && (
            <button type="button" onClick={() => setArchiveState(null)} className="cursor-pointer" aria-label="Cerrar aviso">✕</button>
          )}
        </div>
      )}

      {(pending.length > 0 || (!isCompact && (applied.length > 0 || transcript))) && (
        <div className="mt-3 space-y-3">
          {!isCompact && transcript && (
            <details className="rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10">
              <summary className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300 cursor-pointer">Transcripción</summary>
              <p className="px-3 pb-3 text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">{transcript}</p>
            </details>
          )}

          {!isCompact && applied.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-500/30 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-white/10 font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                <span>Llenado en el formulario · puedes corregir cualquier campo a mano</span>
                {!active && (
                  <button type="button" onClick={clearHistory} className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer">
                    Limpiar
                  </button>
                )}
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-white/5 max-h-48 overflow-y-auto">
                {applied.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 px-3 py-1.5">
                    <span className="mt-0.5 text-emerald-600 font-black" aria-hidden="true">✓</span>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.section} · {c.label}: </span>
                      <span className="text-slate-900 dark:text-white font-semibold break-words">{c.display}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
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
    </>
  );
}
