import React, { useState, useEffect, useRef } from 'react';
import SelectorTema from '../../dashboard/components/SelectorTema.jsx';
import FormularioRegistroCliente from '../components/FormularioRegistroCliente.jsx';
import FormularioRegistroVeterinario from '../components/FormularioRegistroVeterinario.jsx';
import { authService } from '../services/authService.js';
import { passwordResetApi } from '../services/passwordResetApi.js';
import { adminApi } from '../../admin/services/adminApi.js';

const LOGIN_INPUT_CLASS =
  'w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-base sm:text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#6F2BCC] focus:ring-4 focus:ring-[#6F2BCC]/15 focus:bg-white dark:focus:bg-slate-950 outline-none transition-all';

const svgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const IconKey = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><circle cx="7.5" cy="15.5" r="4.5" /><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3" /></svg>
);
const IconStethoscope = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><path d="M5 3v5a5 5 0 0 0 10 0V3" /><path d="M10 13v2a5 5 0 0 0 10 0v-2" /><circle cx="20" cy="10" r="2" /></svg>
);
const IconBuilding = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></svg>
);
const IconLock = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
);
const IconId = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="8" cy="12" r="2" /><path d="M14 10h4M14 14h4" /></svg>
);
const IconMail = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>
);
const IconShield = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
);
const IconAlert = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
);
const IconEye = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
);
const IconEyeOff = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.16 3.19M6.6 6.6A17.4 17.4 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24M2 2l20 20" /></svg>
);

const IconCheck = ({ className = 'w-4 h-4' }) => (
  <svg {...svgProps} className={className}><path d="M20 6 9 17l-5-5" /></svg>
);

/** Campo de contraseña con el botón de ver/ocultar (ojito) dentro del input */
function PasswordInput({ id, value, onChange, show, onToggle, autoComplete = 'current-password' }) {
  return (
    <div className="relative">
      <IconLock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="••••••••"
        autoComplete={autoComplete}
        className={`${LOGIN_INPUT_CLASS} pr-11`}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        title={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-[#6F2BCC] dark:hover:text-[#01FADA] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
      >
        {show ? <IconEyeOff /> : <IconEye />}
      </button>
    </div>
  );
}

function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300 animate-in fade-in duration-150">
      <IconAlert className="w-4 h-4 shrink-0 mt-px" />
      <div className="flex-1 font-semibold leading-relaxed">{message}</div>
    </div>
  );
}

const PRIMARY_BUTTON = (busy) =>
  `w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
    busy ? 'bg-slate-400 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-[#2B017C] to-[#6F2BCC] hover:brightness-110 shadow-[#6F2BCC]/30'
  }`;

const RESEND_SECONDS = 60;

const ADMIN_BUTTON = (busy) =>
  `w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all shadow-lg cursor-pointer ${
    busy ? 'bg-slate-400 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-slate-900 to-[#2B017C] hover:brightness-125'
  }`;

/**
 * Recuperación de la contraseña del administrador de plataforma:
 * 1) correo de administrador → se envía un código por correo/SMS;
 * 2) código + contraseña nueva (se guarda en Kea; la anterior deja de servir).
 */
function RecuperarContrasenaAdmin({ initialEmail = '', onBack, onDone }) {
  const [step, setStep] = useState('email'); // 'email' | 'code'
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [minLength, setMinLength] = useState(12);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    adminApi.getPasswordResetStatus()
      .then((s) => { if (s?.minPasswordLength) setMinLength(s.minPasswordLength); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = async (e) => {
    if (e) e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Ingresa el correo de administrador.');
      return;
    }
    setBusy(true);
    try {
      const res = await adminApi.requestPasswordReset(email.trim());
      setInfo(res?.message || 'Si el correo corresponde al administrador, enviamos un código de verificación.');
      setStep('code');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e) => {
    if (e) e.preventDefault();
    setError('');
    if (code.length !== 6) {
      setError('Ingresa el código de 6 dígitos.');
      return;
    }
    if (newPassword.length < minLength) {
      setError(`La contraseña debe tener al menos ${minLength} caracteres.`);
      return;
    }
    if (!/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('La contraseña debe combinar letras y números.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await adminApi.confirmPasswordReset(email.trim(), code, newPassword);
      onDone(email.trim());
    } catch (err) {
      setError(err.message);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
      <div className="bg-white dark:bg-slate-900/80 rounded-3xl p-5 sm:p-9 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-300/40 dark:shadow-black/40 space-y-7">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-slate-900 to-[#2B017C] flex items-center justify-center text-[#01FADA] shadow-lg">
            <IconKey className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">Restablecer contraseña</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {step === 'email'
              ? 'Te enviaremos un código a los canales registrados del administrador.'
              : 'Ingresa el código que recibiste y crea una contraseña nueva.'}
          </p>
        </div>

        <ErrorBox message={error} />

        {step === 'email' ? (
          <form onSubmit={sendCode} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="admin-reset-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Correo de administrador</label>
              <div className="relative">
                <IconMail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="admin-reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  className={LOGIN_INPUT_CLASS}
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className={ADMIN_BUTTON(busy)}>
              {busy ? 'Enviando...' : 'Enviar código'}
            </button>
          </form>
        ) : (
          <form onSubmit={confirm} className="space-y-5">
            {info && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {info}
              </div>
            )}
            <div className="space-y-2">
              <label htmlFor="admin-reset-code" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Código de verificación</label>
              <input
                id="admin-reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
                placeholder="000000"
                className="w-full py-3.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950/60 text-center text-2xl font-mono tracking-[0.5em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6F2BCC]"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="admin-reset-new" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Contraseña nueva</label>
              <PasswordInput
                id="admin-reset-new"
                value={newPassword}
                onChange={setNewPassword}
                show={showPassword}
                onToggle={() => setShowPassword((s) => !s)}
                autoComplete="new-password"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Mínimo {minLength} caracteres, con letras y números.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="admin-reset-confirm" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Confirma la contraseña</label>
              <PasswordInput
                id="admin-reset-confirm"
                value={confirmPassword}
                onChange={setConfirmPassword}
                show={showPassword}
                onToggle={() => setShowPassword((s) => !s)}
                autoComplete="new-password"
              />
            </div>
            <button type="submit" disabled={busy || code.length !== 6} className={ADMIN_BUTTON(busy || code.length !== 6)}>
              {busy ? 'Guardando...' : 'Guardar contraseña nueva'}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={sendCode}
                disabled={busy || cooldown > 0}
                className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
              >
                {cooldown > 0 ? `Reenviar código (${cooldown} s)` : 'Reenviar código'}
              </button>
              <button
                type="button"
                onClick={() => { setStep('email'); setError(''); setCode(''); }}
                className="font-semibold text-slate-500 hover:underline cursor-pointer"
              >
                Cambiar correo
              </button>
            </div>
          </form>
        )}

        <div className="text-center pt-1">
          <button type="button" onClick={onBack} className="text-xs font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer">
            ← Volver al ingreso de administrador
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Recuperación de contraseña en dos pasos:
 * 1) identificar la cuenta y enviar el código al correo registrado;
 * 2) ingresar el código y la nueva contraseña.
 */
function RecuperarContrasena({ initialIdentifier = '', mode = 'reset', onBack, onDone }) {
  // mode 'create': la cuenta aún no tiene contraseña; el código se envía de una vez
  const isCreate = mode === 'create';
  const [step, setStep] = useState('identify'); // 'identify' | 'code'
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [expiresIn, setExpiresIn] = useState(15);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resentNotice, setResentNotice] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Crear contraseña: se envía el código apenas se abre (una sola vez, también en StrictMode)
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (!isCreate || autoSentRef.current || !initialIdentifier.trim()) return;
    autoSentRef.current = true;
    sendCode(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendCode = async (isResend = false) => {
    setError('');
    setResentNotice(false);
    if (!identifier.trim()) {
      setError('Ingresa tu NIT, cédula, tarjeta profesional o correo electrónico.');
      return;
    }
    setBusy(true);
    try {
      const data = await passwordResetApi.requestCode(identifier.trim(), isCreate ? 'create' : 'reset');
      setMaskedEmail(data?.maskedEmail || '');
      setExpiresIn(data?.expiresInMinutes || 15);
      setCooldown(RESEND_SECONDS);
      setStep('code');
      if (isResend) {
        setCode('');
        setResentNotice(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e) => {
    e.preventDefault();
    setError('');
    setResentNotice(false);
    if (code.replace(/\D/g, '').length !== 6) {
      setError('Ingresa el código de 6 dígitos que enviamos a tu correo.');
      return;
    }
    if (newPassword.trim().length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await passwordResetApi.confirm({ identifier: identifier.trim(), code, newPassword });
      await onDone(identifier.trim(), newPassword);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
      <div className="bg-white dark:bg-slate-900/80 rounded-3xl p-5 sm:p-9 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-300/40 dark:shadow-black/40 space-y-7">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-[#2B017C] to-[#6F2BCC] flex items-center justify-center text-white shadow-lg shadow-[#6F2BCC]/30">
            {step === 'identify' ? <IconKey className="w-6 h-6" /> : <IconMail className="w-6 h-6" />}
          </div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            {step === 'identify' ? (isCreate ? 'Crea tu contraseña' : 'Recuperar contraseña') : (isCreate ? 'Crea tu contraseña' : 'Revisa tu correo')}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {step === 'identify' ? (
              isCreate
                ? (busy ? 'Enviando un código de verificación a tu correo registrado...' : 'Tu cuenta todavía no tiene contraseña. Te enviaremos un código a tu correo registrado para que la crees.')
                : 'Ingresa el dato con el que inicias sesión y te enviaremos un código a tu correo registrado.'
            ) : (
              <>
                {isCreate ? 'Por seguridad, tu cuenta necesita una contraseña. ' : ''}Enviamos un código de 6 dígitos a{' '}
                <strong className="text-slate-800 dark:text-slate-200">{maskedEmail || 'tu correo registrado'}</strong>.
                {' '}Vence en {expiresIn} minutos.
              </>
            )}
          </p>
        </div>

        <ErrorBox message={error} />

        {resentNotice && !error && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <IconCheck className="w-4 h-4 shrink-0 mt-px" />
            <div className="flex-1 font-semibold">Te enviamos un código nuevo. El anterior ya no es válido.</div>
          </div>
        )}

        {step === 'identify' ? (
          <form onSubmit={(e) => { e.preventDefault(); sendCode(false); }} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="reset-identifier" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                NIT, cédula, tarjeta profesional o correo
              </label>
              <div className="relative">
                <IconId className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="reset-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ej. 900845129 o correo@clinica.com"
                  autoComplete="username"
                  autoFocus
                  className={LOGIN_INPUT_CLASS}
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className={PRIMARY_BUTTON(busy)}>
              {busy ? 'Enviando código...' : 'Enviar código'}
            </button>
          </form>
        ) : (
          <form onSubmit={confirm} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="reset-code" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Código de verificación
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                autoFocus
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/60 text-slate-900 dark:text-white text-2xl font-black tracking-[0.5em] text-center placeholder:text-slate-300 dark:placeholder:text-slate-600 focus:border-[#6F2BCC] focus:ring-4 focus:ring-[#6F2BCC]/15 focus:bg-white dark:focus:bg-slate-950 outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="reset-new-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Nueva contraseña
              </label>
              <PasswordInput
                id="reset-new-password"
                value={newPassword}
                onChange={setNewPassword}
                show={showPass}
                onToggle={() => setShowPass((s) => !s)}
                autoComplete="new-password"
              />
              <p className="text-[11px] text-slate-400 dark:text-slate-500">Mínimo 6 caracteres.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="reset-confirm-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Confirmar nueva contraseña
              </label>
              <PasswordInput
                id="reset-confirm-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                show={showPass}
                onToggle={() => setShowPass((s) => !s)}
                autoComplete="new-password"
              />
            </div>
            <button type="submit" disabled={busy} className={PRIMARY_BUTTON(busy)}>
              {busy ? 'Guardando...' : (isCreate ? 'Crear contraseña e ingresar' : 'Cambiar contraseña')}
            </button>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => { setStep('identify'); setCode(''); setError(''); setResentNotice(false); }}
                className="font-semibold text-slate-500 hover:text-[#6F2BCC] dark:hover:text-[#01FADA] cursor-pointer"
              >
                Usar otra cuenta
              </button>
              <button
                type="button"
                disabled={busy || cooldown > 0}
                onClick={() => sendCode(true)}
                className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
              >
                {cooldown > 0 ? `Reenviar código (${cooldown}s)` : 'Reenviar código'}
              </button>
            </div>
          </form>
        )}

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
          >
            ← Volver al inicio de sesión
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PaginaLogin({ onLoginSuccess, initialNotice = '' }) {
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginNotice, setLoginNotice] = useState(initialNotice);
  const [isLoading, setIsLoading] = useState(false);
  // Verificación en dos pasos del administrador: { challengeId, phoneHint }
  const [adminChallenge, setAdminChallenge] = useState(null);
  const [adminCode, setAdminCode] = useState('');

  // 'reset' = olvidé mi contraseña; 'create' = la cuenta aún no tiene contraseña
  const [recoveryMode, setRecoveryMode] = useState('reset');

  const openRecovery = () => {
    setLoginError('');
    setLoginNotice('');
    setRecoveryMode('reset');
    setActiveTab('recover');
  };

  // Con la contraseña nueva ya guardada se inicia la sesión directamente
  const handleRecoveryDone = async (recoveredIdentifier, newPassword) => {
    setIdentifier(recoveredIdentifier);
    setPassword('');
    setShowPassword(false);
    setLoginError('');
    setLoginNotice('');
    const res = await authService.login({ identifier: recoveredIdentifier, password: newPassword });
    if (res.success && res.session) {
      onLoginSuccess(res.session);
      return;
    }
    setLoginNotice('Tu contraseña quedó guardada. Ingresa con la nueva contraseña.');
    setActiveTab('login');
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();
    setLoginError('');
    setLoginNotice('');

    if (!identifier.trim()) {
      setLoginError('Por favor ingresa tu NIT, Cédula o correo electrónico para continuar.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.login({ identifier, password });
      if (res.success && res.needsPassword) {
        if (res.hasEmail) {
          setRecoveryMode('create');
          setActiveTab('recover');
        } else {
          setLoginError('Tu cuenta todavía no tiene contraseña y no tiene un correo registrado para enviarte el código. Comunícate con On Site Diagnostic para actualizar tu correo.');
        }
      } else if (res.success) {
        onLoginSuccess(res.session);
      } else {
        setLoginError(res.message || 'No se pudo iniciar sesión. Verifica la identificación ingresada.');
      }
    } catch (err) {
      setLoginError(err.message || 'Error de conexión. Intenta nuevamente.');
    } finally {
      setIsLoading(false);
    }
  };
  // Ingreso de logística: usuario + PIN de la app de mensajeros
  const [logUsuario, setLogUsuario] = useState('');
  const [logPin, setLogPin] = useState('');

  const handleLogisticaLogin = async (e) => {
    if (e) e.preventDefault();
    setLoginError('');
    setLoginNotice('');
    setIsLoading(true);
    try {
      const res = await authService.loginLogistica({ usuario: logUsuario, pin: logPin });
      if (res.success) onLoginSuccess(res.session);
      else {
        setLoginError(res.message);
        setLogPin('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const resetAdminChallenge = () => {
    setAdminChallenge(null);
    setAdminCode('');
    setLoginNotice('');
  };

  const handleAdminLogin = async (e) => {
    if (e) e.preventDefault();
    setLoginError('');
    setLoginNotice('');
    setIsLoading(true);
    try {
      const res = await authService.loginAdmin({ email: identifier, password });
      if (res.success && res.requires2fa) {
        setAdminChallenge({ challengeId: res.challengeId, channels: res.channels });
        setAdminCode('');
        setPassword('');
      } else if (res.success) {
        onLoginSuccess(res.session);
      } else {
        setLoginError(res.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminVerifyCode = async (e) => {
    if (e) e.preventDefault();
    if (!adminChallenge) return;
    setLoginError('');
    setLoginNotice('');
    setIsLoading(true);
    try {
      const res = await authService.verifyAdminCode({ challengeId: adminChallenge.challengeId, code: adminCode });
      if (res.success) {
        resetAdminChallenge();
        onLoginSuccess(res.session);
      } else {
        setLoginError(res.message);
        setAdminCode('');
        // Si el reto venció o se agotaron los intentos, volver a pedir correo y contraseña
        if (/venci|Inicia sesión de nuevo/i.test(res.message || '')) setAdminChallenge(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminResendCode = async () => {
    if (!adminChallenge) return;
    setLoginError('');
    setLoginNotice('');
    setIsLoading(true);
    try {
      const res = await authService.resendAdminCode(adminChallenge.challengeId);
      if (res.success) setLoginNotice('Te enviamos un código nuevo.');
      else setLoginError(res.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (formData) => {
    setIsLoading(true);
    try {
      const res = await authService.registerClient(formData);
      if (res.success) {
        onLoginSuccess(res.session);
      } else {
        setLoginError(res.message || 'Error al crear el nuevo cliente.');
      }
    } catch (err) {
      setLoginError(err.message || 'Error inesperado durante el registro.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-8 py-2.5 sm:py-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#2B017C] via-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-white font-black text-lg shadow-md shadow-[#6F2BCC]/25">
            🧬
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-base sm:text-lg tracking-tight text-[#2B017C] dark:text-white">
                OSD
              </span>
              <span className="hidden min-[380px]:inline whitespace-nowrap text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#6F2BCC]/10 text-[#6F2BCC] dark:bg-[#01FADA]/20 dark:text-[#01FADA] border border-[#6F2BCC]/20 dark:border-[#01FADA]/30">
                On Site Diagnostic
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium hidden sm:block">
              Portal Oficial de Diagnóstico Molecular qPCR y Pruebas Clínicas Veterinarias
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <SelectorTema variant="compact" />
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-12">
        {/* Selector de Pestañas: Iniciar Sesión / Registro de Nuevo Cliente */}
        <div className="flex justify-center mb-5 sm:mb-8">
          <div className="grid grid-cols-3 w-full max-w-md sm:w-auto sm:max-w-none sm:inline-flex p-1 rounded-2xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 backdrop-blur gap-1">
            {[
              { id: 'login', label: 'Iniciar sesión', short: 'Ingresar', icon: <IconKey /> },
              { id: 'register-vet', label: 'Veterinario asociado', short: 'Veterinario', icon: <IconStethoscope /> },
              { id: 'register', label: 'Registrar clínica', short: 'Clínica', icon: <IconBuilding /> },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab === tab.id || (tab.id === 'login' && ['admin', 'admin-recover', 'recover', 'logistica'].includes(activeTab))}
                onClick={() => {
                  setActiveTab(tab.id);
                  setLoginError('');
                }}
                className={`min-w-0 px-2 sm:px-5 py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-sm font-bold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 ${
                  activeTab === tab.id || (tab.id === 'login' && ['admin', 'admin-recover', 'recover', 'logistica'].includes(activeTab))
                    ? 'bg-[#6F2BCC] text-white shadow-md shadow-[#6F2BCC]/30'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#2B017C] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/5'
                }`}
              >
                {tab.icon}
                <span className="sm:hidden truncate max-w-full">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* PESTAÑA 1: INICIAR SESIÓN */}
        {activeTab === 'login' && (
          <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white dark:bg-slate-900/80 rounded-3xl p-5 sm:p-9 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-300/40 dark:shadow-black/40 space-y-7">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-[#2B017C] to-[#6F2BCC] flex items-center justify-center text-white shadow-lg shadow-[#6F2BCC]/30">
                  <IconLock className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  Ingreso al Portal OSD
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  Accede con el NIT de tu empresa o la cédula de tu consultorio para gestionar pacientes y exámenes.
                </p>
              </div>

              <ErrorBox message={loginError} />

              {loginNotice && !loginError && (
                <div role="status" className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 animate-in fade-in duration-150">
                  <IconCheck className="w-4 h-4 shrink-0 mt-px" />
                  <div className="flex-1 font-semibold leading-relaxed">{loginNotice}</div>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="login-identifier" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    NIT, cédula o correo electrónico
                  </label>
                  <div className="relative">
                    <IconId className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Ej. 900845129 o correo@clinica.com"
                      autoComplete="username"
                      autoFocus
                      className={LOGIN_INPUT_CLASS}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Sin puntos ni dígito de verificación.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Contraseña o PIN de acceso
                    </label>
                    <button
                      type="button"
                      onClick={openRecovery}
                      className="text-[11px] font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <PasswordInput
                    id="login-password"
                    value={password}
                    onChange={setPassword}
                    show={showPassword}
                    onToggle={() => setShowPassword((s) => !s)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className={`w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer ${
                    isLoading
                      ? 'bg-slate-400 cursor-not-allowed shadow-none'
                      : 'bg-gradient-to-r from-[#2B017C] to-[#6F2BCC] hover:brightness-110 shadow-[#6F2BCC]/30'
                  }`}
                >
                  <span>{isLoading ? 'Verificando credenciales...' : 'Ingresar al portal'}</span>
                  {!isLoading && <span aria-hidden="true">→</span>}
                </button>
              </form>

              {/* Enlaces a registros */}
              <div className="pt-6 border-t border-slate-100 dark:border-white/10 space-y-4 text-center text-xs">
                <p className="text-slate-500 dark:text-slate-400">
                  ¿Eres médico de una veterinaria?{' '}
                  <button
                    type="button"
                    onClick={() => { setActiveTab('register-vet'); setLoginError(''); }}
                    className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
                  >
                    Crear cuenta de veterinario
                  </button>
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  ¿Tu clínica es nueva en OSD?{' '}
                  <button
                    type="button"
                    onClick={() => { setActiveTab('register'); setLoginError(''); }}
                    className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
                  >
                    Registrar clínica
                  </button>
                </p>
                <button
                  type="button"
                  onClick={() => { setActiveTab('admin'); setLoginError(''); setPassword(''); setShowPassword(false); }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-[#6F2BCC] dark:hover:text-[#01FADA] cursor-pointer"
                >
                  <IconShield className="w-3.5 h-3.5" />
                  Acceso administrador OSD
                </button>
                <div>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('logistica'); setLoginError(''); setLoginNotice(''); setLogPin(''); }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-[#6F2BCC] dark:hover:text-[#01FADA] cursor-pointer"
                  >
                    <span aria-hidden>🚚</span>
                    Acceso mensajeros y logística
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA ADMIN: INGRESO DEL ADMINISTRADOR DE LA PLATAFORMA */}
        {activeTab === 'admin' && (
          <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white dark:bg-slate-900/80 rounded-3xl p-5 sm:p-9 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-300/40 dark:shadow-black/40 space-y-7">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-slate-900 to-[#2B017C] flex items-center justify-center text-[#01FADA] shadow-lg">
                  <IconShield className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">Administración</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Acceso exclusivo para el equipo de On Site Diagnostic.
                </p>
              </div>

              {loginError && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <IconAlert className="w-4 h-4 shrink-0 mt-px" />
                  <div className="flex-1 font-semibold leading-relaxed">{loginError}</div>
                </div>
              )}

              {adminChallenge ? (
                <form onSubmit={handleAdminVerifyCode} className="space-y-5">
                  {loginNotice && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      {loginNotice}
                    </div>
                  )}
                  <p className="text-sm text-slate-600 dark:text-slate-300 text-center leading-relaxed">
                    Enviamos un código de 6 dígitos{' '}
                    {(adminChallenge.channels || []).map((ch, i, arr) => (
                      <React.Fragment key={ch.type}>
                        {i > 0 && (i === arr.length - 1 ? ' y ' : ', ')}
                        {ch.type === 'sms' ? 'por SMS al ' : 'al correo '}
                        <strong className="font-mono">{ch.hint}</strong>
                      </React.Fragment>
                    ))}
                    .
                  </p>
                  <div className="space-y-2">
                    <label htmlFor="admin-otp" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Código de verificación</label>
                    <input
                      id="admin-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={adminCode}
                      onChange={(e) => setAdminCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      autoFocus
                      placeholder="000000"
                      className="w-full py-3.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950/60 text-center text-2xl font-mono tracking-[0.5em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6F2BCC]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading || adminCode.length !== 6}
                    className={`w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all shadow-lg cursor-pointer ${
                      isLoading || adminCode.length !== 6 ? 'bg-slate-400 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-slate-900 to-[#2B017C] hover:brightness-125'
                    }`}
                  >
                    {isLoading ? 'Verificando...' : 'Verificar e ingresar'}
                  </button>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={handleAdminResendCode}
                      disabled={isLoading}
                      className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Reenviar código
                    </button>
                    <button
                      type="button"
                      onClick={resetAdminChallenge}
                      className="font-semibold text-slate-500 hover:underline cursor-pointer"
                    >
                      Usar otra cuenta
                    </button>
                  </div>
                </form>
              ) : (
              <form onSubmit={handleAdminLogin} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="admin-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Correo de administrador</label>
                  <div className="relative">
                    <IconMail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="admin-email"
                      type="email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      autoComplete="username"
                      autoFocus
                      className={LOGIN_INPUT_CLASS}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Contraseña</label>
                  <PasswordInput
                    id="admin-password"
                    value={password}
                    onChange={setPassword}
                    show={showPassword}
                    onToggle={() => setShowPassword((s) => !s)}
                  />
                </div>
                {loginNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {loginNotice}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={isLoading}
                  className={`w-full py-3.5 rounded-xl text-sm font-bold text-white transition-all shadow-lg cursor-pointer ${
                    isLoading ? 'bg-slate-400 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-slate-900 to-[#2B017C] hover:brightness-125'
                  }`}
                >
                  {isLoading ? 'Verificando...' : 'Ingresar como administrador'}
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => { setLoginError(''); setLoginNotice(''); setPassword(''); setShowPassword(false); setActiveTab('admin-recover'); }}
                    className="text-xs font-semibold text-slate-500 hover:text-[#6F2BCC] dark:hover:text-[#01FADA] hover:underline cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              </form>
              )}

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => { resetAdminChallenge(); setActiveTab('login'); setLoginError(''); setPassword(''); setShowPassword(false); }}
                  className="text-xs font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
                >
                  ← Volver al ingreso de veterinarias
                </button>
              </div>
            </div>
          </div>
        )}

        {/* INGRESO DE LOGÍSTICA: SUPERVISORES Y MENSAJEROS (usuario + PIN de la app de mensajeros) */}
        {activeTab === 'logistica' && (
          <div className="max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white dark:bg-slate-900/80 rounded-3xl p-5 sm:p-9 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-300/40 dark:shadow-black/40 space-y-7">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-[#2B017C] to-[#01FADA] flex items-center justify-center text-2xl shadow-lg" aria-hidden>🚚</div>
                <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">Mensajeros y logística</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Ingresa con tu usuario y tu PIN de mensajeros.
                </p>
              </div>

              <ErrorBox message={loginError} />

              <form onSubmit={handleLogisticaLogin} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="log-usuario" className="block text-xs font-bold text-slate-700 dark:text-slate-200">Usuario</label>
                  <div className="relative">
                    <IconId className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="log-usuario"
                      type="text"
                      value={logUsuario}
                      onChange={(e) => setLogUsuario(e.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      placeholder="Ej. estefania.1"
                      className={LOGIN_INPUT_CLASS}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="log-pin" className="block text-xs font-bold text-slate-700 dark:text-slate-200">PIN</label>
                  <div className="relative">
                    <IconLock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="log-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="current-password"
                      maxLength={6}
                      value={logPin}
                      onChange={(e) => setLogPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="4 a 6 dígitos"
                      className={`${LOGIN_INPUT_CLASS} tracking-widest`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Tras 5 intentos fallidos el usuario se bloquea; si te pasa, avisa a Logística.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={isLoading || !logUsuario.trim() || logPin.length < 4}
                  className={PRIMARY_BUTTON(isLoading || !logUsuario.trim() || logPin.length < 4)}
                >
                  {isLoading ? 'Verificando...' : 'Ingresar'}
                </button>
              </form>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => { setActiveTab('login'); setLoginError(''); setLogPin(''); }}
                  className="text-xs font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer"
                >
                  ← Volver al ingreso de veterinarias
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RECUPERACIÓN DE LA CONTRASEÑA DE ADMINISTRADOR (código por correo/SMS) */}
        {activeTab === 'admin-recover' && (
          <RecuperarContrasenaAdmin
            initialEmail={identifier}
            onBack={() => { setLoginError(''); setActiveTab('admin'); }}
            onDone={(adminEmail) => {
              setIdentifier(adminEmail);
              setPassword('');
              setLoginError('');
              setLoginNotice('Tu contraseña de administrador quedó actualizada. Ingresa con la nueva contraseña.');
              setActiveTab('admin');
            }}
          />
        )}

        {/* RECUPERACIÓN DE CONTRASEÑA (código por correo) */}
        {activeTab === 'recover' && (
          <RecuperarContrasena
            key={recoveryMode}
            mode={recoveryMode}
            initialIdentifier={identifier}
            onBack={() => { setActiveTab('login'); setLoginError(''); setRecoveryMode('reset'); }}
            onDone={handleRecoveryDone}
          />
        )}

        {/* PESTAÑA 2: REGISTRO DE VETERINARIO ASOCIADO A CLÍNICA */}
        {activeTab === 'register-vet' && (
          <div className="animate-in fade-in duration-200">
            <FormularioRegistroVeterinario onBackToLogin={() => setActiveTab('login')} />
          </div>
        )}

        {/* PESTAÑA 3: FORMULARIO OFICIAL DE CREACIÓN DE CLIENTES (CLÍNICAS) */}
        {activeTab === 'register' && (
          <div className="animate-in fade-in duration-200">
            <FormularioRegistroCliente
              onRegisterSubmit={handleRegisterSubmit}
              onCancel={() => setActiveTab('login')}
              isSubmitting={isLoading}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto py-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center border-t border-slate-200 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
        On Site Diagnostic (OSD) · Plataforma Integral de Diagnóstico Molecular Veterinario
      </footer>
    </div>
  );
}
