import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { intakeApi, buildIntakeUrl } from '../../intake/services/intakeApi.js';
import { showAestheticConfirm, showAestheticAlert } from './ModalEstetico.jsx';

const clinicDisplayName = (clinic) =>
  (clinic?.type === 'independiente' ? clinic?.nombreMedico : clinic?.nombreVeterinaria) ||
  clinic?.nombreMedico || 'Tu veterinaria';

// Mensaje para WhatsApp: el enlace va solo en su línea y sin puntuación pegada, para que WhatsApp lo detecte
// como enlace y el tutor llegue con un toque directo al formulario.
const buildWhatsappMessage = (clinicName, url) => [
  '¡Hola!',
  '',
  `En *${clinicName}* queremos que tu visita sea más ágil.`,
  '',
  'Antes de la cita, registra tus datos y los de tu mascota en este enlace (toma unos 2 minutos):',
  '',
  url,
  '',
  'Al llegar ya tendremos tu registro listo. ¡Te esperamos!',
].join('\n');

// WhatsApp solo vuelve clicables los enlaces con dominio; una IP local (desarrollo) suele quedar como texto.
const isLinkifiableUrl = (url) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) && hostname !== 'localhost';
  } catch (_) {
    return false;
  }
};

const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * QR de pre-registro de tutores de la veterinaria activa: el tutor lo escanea, llena sus datos y los
 * de su mascota sin iniciar sesión, y el paciente aparece como "Pendiente por atención".
 */
export default function ModalQrPreRegistro({ activeClinic, onClose }) {
  const [code, setCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageCopied, setMessageCopied] = useState(false);

  const clinicName = clinicDisplayName(activeClinic);
  const url = code ? buildIntakeUrl(code) : '';

  // Al cambiar el enlace (código nuevo) se rehace el mensaje para que nunca lleve un enlace viejo.
  useEffect(() => {
    setMessage(url ? buildWhatsappMessage(clinicName, url) : '');
  }, [url, clinicName]);

  useEffect(() => {
    if (!activeClinic?.id) {
      setError('No hay una veterinaria activa.');
      return;
    }
    intakeApi.getCode(activeClinic.id).then((d) => setCode(d.code)).catch((err) => setError(err.message));
  }, [activeClinic?.id]);

  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#2B017C', light: '#FFFFFF' } })
      .then(setQrDataUrl)
      .catch(() => setError('No se pudo generar la imagen del QR.'));
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      window.prompt('Copia el enlace:', url);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setMessageCopied(true);
      setTimeout(() => setMessageCopied(false), 2000);
    } catch (_) {
      window.prompt('Copia el mensaje:', message);
    }
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR-preregistro-${clinicName.replace(/[^\p{L}\p{N}]+/gu, '-')}.png`;
    a.click();
  };

  const handlePrint = () => {
    const w = window.open('', '_blank', 'width=700,height=900');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>QR de pre-registro</title>
      <style>
        body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;color:#1e1b4b;padding:40px}
        h1{font-size:28px;margin:0 0 6px;color:#2B017C}
        p{font-size:16px;color:#475569;margin:6px 0}
        img{width:340px;height:340px;margin:24px auto;display:block}
        .steps{font-size:15px;color:#334155;max-width:420px;margin:0 auto;text-align:left;line-height:1.7}
        .url{font-size:11px;color:#94a3b8;margin-top:24px;word-break:break-all}
      </style></head><body>
      <h1>${escapeHtml(clinicName)}</h1>
      <p>Registra a tu mascota antes de la cita</p>
      <img src="${qrDataUrl}" alt="Código QR de pre-registro" />
      <div class="steps">1. Escanea el código con la cámara de tu celular.<br/>2. Llena tus datos y los de tu mascota.<br/>3. Llega a la cita: ya tendremos tu registro.</div>
      <div class="url">${escapeHtml(url)}</div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`);
    w.document.close();
  };

  const handleRegenerate = async () => {
    const ok = await showAestheticConfirm({
      title: 'Generar un código nuevo',
      message: 'El QR y el enlace actuales dejarán de funcionar. Tendrás que reemplazar los QR impresos y los enlaces que ya compartiste. Úsalo si el código se filtró o recibes registros que no son de tus pacientes.',
      type: 'warning',
      confirmText: 'Sí, generar uno nuevo',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const d = await intakeApi.regenerateCode(activeClinic.id);
      setQrDataUrl('');
      setCode(d.code);
    } catch (err) {
      showAestheticAlert({ title: 'No se pudo generar el código', message: err.message, type: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const whatsappHref = url && message.trim() ? `https://wa.me/?text=${encodeURIComponent(message)}` : '';
  const linkWarning = url && !isLinkifiableUrl(url);
  const messageMissingUrl = url && message && !message.includes(url);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto" onClick={onClose}>
      <div className="modal-paciente bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full min-w-0 shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden my-4" onClick={(e) => e.stopPropagation()}>
        <div className="bg-[#2B017C] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex flex-nowrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold">QR de pre-registro<span className="max-sm:hidden"> de pacientes</span></h3>
            <p className="text-xs text-purple-200 mt-0.5">{clinicName}</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 text-white/70 hover:text-white text-2xl font-bold cursor-pointer" aria-label="Cerrar">×</button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Comparte este QR o el enlace con los tutores. Ellos llenan sus datos y los de su mascota sin iniciar sesión,
            y el paciente aparece en tu lista como <strong className="text-amber-700">Pendiente por atención</strong>.
          </p>

          {error ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">{error}</div>
          ) : (
            <>
              <div className="flex justify-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Código QR de pre-registro" className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl border border-slate-200" />
                ) : (
                  <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-400">Generando…</div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input readOnly value={url} className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300" onFocus={(e) => e.target.select()} />
                <button type="button" onClick={handleCopy} disabled={!url} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0">
                  {copied ? '✓ Copiado' : 'Copiar enlace'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handlePrint} disabled={!qrDataUrl} className="py-2.5 rounded-xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                  🖨️ Imprimir
                </button>
                <button type="button" onClick={handleDownload} disabled={!qrDataUrl} className="py-2.5 rounded-xl border-2 border-[#6F2BCC] text-[#6F2BCC] text-xs font-bold cursor-pointer disabled:opacity-50">
                  ⬇️ Descargar PNG
                </button>
              </div>

              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">Mensaje para WhatsApp</p>
                  <button
                    type="button"
                    onClick={() => setMessage(buildWhatsappMessage(clinicName, url))}
                    disabled={!url}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Restablecer
                  </button>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={Math.max(10, message.split('\n').length + 2)}
                  className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 leading-relaxed resize-y max-sm:max-h-72 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  aria-label="Mensaje para enviar por WhatsApp"
                />
                {messageMissingUrl && (
                  <p className="text-[11px] font-semibold text-rose-600">El mensaje ya no incluye el enlace del formulario. Pulsa «Restablecer» o pégalo de nuevo.</p>
                )}
                {linkWarning && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                    Este enlace es de pruebas (dirección local). WhatsApp puede mostrarlo como texto sin enlace.
                    En el portal publicado, con dominio <strong>https://</strong>, el tutor lo toca y entra directo al formulario.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleCopyMessage} disabled={!message} className="py-2.5 rounded-xl border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold cursor-pointer disabled:opacity-50">
                    {messageCopied ? '✓ Mensaje copiado' : 'Copiar mensaje'}
                  </button>
                  <a
                    href={whatsappHref || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center ${whatsappHref ? 'cursor-pointer' : 'opacity-50 pointer-events-none'}`}
                  >
                    Enviar por WhatsApp
                  </a>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex max-sm:flex-col items-start justify-between gap-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  ¿Recibes registros que no son de tus pacientes? Genera un código nuevo: el actual deja de funcionar.
                </p>
                <button type="button" onClick={handleRegenerate} disabled={busy || !code} className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold cursor-pointer disabled:opacity-50 shrink-0">
                  {busy ? 'Generando…' : 'Generar código nuevo'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
