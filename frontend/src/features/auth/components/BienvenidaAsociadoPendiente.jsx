import React, { useEffect, useState } from 'react';
import { authService } from '../services/authService.js';

/**
 * Lo único que ve un médico veterinario asociado recién registrado hasta que el administrador
 * de su veterinaria le asigne permisos. Comprueba periódicamente si ya tiene acceso.
 */
const RECHECK_MS = 60 * 1000;

export default function BienvenidaAsociadoPendiente({ currentUser, onAccessGranted, onLogout }) {
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');

  const check = async ({ silent = false } = {}) => {
    if (!silent) {
      setChecking(true);
      setNotice('');
    }
    try {
      const { session, pending, blocked } = await authService.refreshVetAccess(currentUser);
      if (!pending) {
        onAccessGranted(session);
        return;
      }
      if (!silent) {
        setNotice(blocked
          ? 'Tu cuenta está inactiva o bloqueada. Comunícate con el administrador de tu veterinaria.'
          : 'Todavía no tienes permisos asignados. Te avisaremos aquí en cuanto el administrador te dé acceso.');
      }
    } catch (_) {
      if (!silent) setNotice('No pudimos comprobar tu acceso en este momento. Intenta de nuevo en unos minutos.');
    } finally {
      if (!silent) setChecking(false);
    }
  };

  useEffect(() => {
    const t = setInterval(() => check({ silent: true }), RECHECK_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.vetId]);

  const nombre = currentUser?.vetNombre || 'doctor(a)';
  const clinica = currentUser?.nombre || 'tu veterinaria';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-6">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-[#2B017C] via-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-white text-4xl shadow-lg shadow-[#6F2BCC]/30">
          🩺
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl sm:text-3xl font-black text-[#2B017C] dark:text-white tracking-tight">
            ¡Bienvenido(a), {nombre}!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Tu cuenta como médico veterinario asociado a <strong className="text-slate-900 dark:text-white">{clinica}</strong> ya está creada.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            El administrador de tu veterinaria debe asignarte los permisos con los que trabajarás en el portal. Cuando lo haga, aquí mismo se habilitarán tus módulos.
          </p>
        </div>

        {notice && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200">
            {notice}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={() => check()}
            disabled={checking}
            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#2B017C] to-[#6F2BCC] text-white text-sm font-bold shadow-lg shadow-[#6F2BCC]/30 hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {checking ? 'Comprobando…' : 'Comprobar mi acceso'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="sm:w-auto px-6 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
