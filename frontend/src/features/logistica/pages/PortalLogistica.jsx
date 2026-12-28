import React, { useCallback, useEffect, useMemo, useState } from 'react';
import SelectorTema from '../../dashboard/components/SelectorTema.jsx';
import VistaLogisticaAdmin from '../../admin/components/VistaLogisticaAdmin.jsx';
import { LogisticaApiContext } from '../../admin/components/logistica/apiContext.js';
import { logisticaApi } from '../services/logisticaApi.js';
import VistaMensajero from '../components/mensajero/VistaMensajero.jsx';
import { cargarEnvios } from '../utils/colaEnvios.js';
import { cancelarAvisos } from '../utils/avisosPush.js';
import { showAestheticConfirm } from '../../dashboard/components/ModalEstetico.jsx';

const TOAST_STYLES = {
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  error: 'bg-red-600',
  info: 'bg-slate-800',
};

const SECCIONES = [
  { id: 'supervision', rol: 'supervisor', label: 'Supervisión', icon: '🚚' },
  { id: 'recogidas', rol: 'mensajero', label: 'Mis recogidas', icon: '🛵' },
];

/**
 * Portal de logística: supervisores y mensajeros, pensado para usarse desde el celular.
 * Cada persona entra con su usuario y PIN; lo que hace queda a su nombre.
 */
export default function PortalLogistica({ currentUser, onLogout }) {
  const roles = currentUser?.roles || [];
  const secciones = SECCIONES.filter((s) => roles.includes(s.rol));
  // Abierto desde un aviso de nueva recogida (/?t=SOL): directo a las recogidas
  const [seccion, setSeccion] = useState(() => (
    roles.includes('mensajero') && new URLSearchParams(window.location.search).get('t') ? 'recogidas' : secciones[0]?.id || ''
  ));
  const [toast, setToast] = useState(null);

  // Comprueba la sesión al entrar: si venció, el portal vuelve al ingreso
  useEffect(() => { logisticaApi.me().catch(() => {}); }, []);

  const notify = useCallback((text, type = 'success') => setToast({ text, type, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.type === 'warning' ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const api = useMemo(() => ({
    logistica: (accion, data) => logisticaApi.logistica(accion, data),
    logisticaFoto: (id) => logisticaApi.logisticaFoto(id),
  }), []);

  const rolTexto = roles.includes('supervisor') ? 'Supervisor de logística' : 'Mensajero';

  // Los envíos sin enviar se conservan en el celular, pero conviene avisar antes de salir
  const salir = async () => {
    if (roles.includes('mensajero')) {
      const pendientes = await cargarEnvios(currentUser.usuario).catch(() => []);
      if (pendientes.some((i) => i.estado !== 'enviado') && !(await showAestheticConfirm({
        title: 'Hay envíos sin enviar',
        message: 'Se conservan en este celular y saldrán cuando vuelvas a entrar. ¿Quieres cerrar sesión de todos modos?',
        confirmText: 'Cerrar sesión',
      }))) return;
      // Las direcciones y teléfonos del día no quedan en el celular tras cerrar sesión
      try { localStorage.removeItem(`vetlab_men_lista_${currentUser.usuario}`); } catch (_) { /* sin acceso */ }
      // Este celular deja de recibir los avisos de este mensajero (máximo 5 s esperando la red)
      await Promise.race([cancelarAvisos(), new Promise((r) => { setTimeout(r, 5000); })]);
    }
    onLogout();
  };

  return (
    <div className="min-h-[100dvh] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <header className="sticky top-0 z-30 bg-[#1a0150] text-white shadow-md pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1600px] mx-auto flex items-center gap-3 px-3 sm:px-6 py-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-lg shrink-0" aria-hidden>🚚</div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black tracking-widest text-[#01FADA] leading-none">VETLAB LOGÍSTICA</div>
            <div className="font-extrabold text-sm truncate mt-0.5">{currentUser?.nombre || currentUser?.usuario}</div>
            <div className="text-[11px] text-white/60 truncate">{rolTexto} · {currentUser?.usuario}</div>
          </div>
          <SelectorTema variant="compact" />
          <button
            type="button"
            onClick={salir}
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white/85 hover:text-white hover:bg-red-500/30 border border-white/15 cursor-pointer"
          >
            <span aria-hidden>🚪</span>
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
        {secciones.length > 1 && (
          <nav className="max-w-[1600px] mx-auto flex gap-1 px-3 sm:px-6 pb-2">
            {secciones.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeccion(s.id)}
                aria-pressed={seccion === s.id}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${seccion === s.id ? 'bg-white text-[#2B017C]' : 'text-white/80 hover:bg-white/10'}`}
              >
                <span aria-hidden>{s.icon}</span> {s.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="max-w-[1600px] mx-auto px-3 py-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {seccion === 'supervision' && (
          <LogisticaApiContext.Provider value={api}>
            <VistaLogisticaAdmin onNotify={notify} />
          </LogisticaApiContext.Provider>
        )}
        {seccion === 'recogidas' && <VistaMensajero usuario={currentUser.usuario} onNotify={notify} />}
        {!secciones.length && (
          <p className="py-16 text-center text-sm text-slate-500">Tu usuario no tiene secciones de logística asignadas.</p>
        )}
      </main>

      {toast && (
        <div role="status" className={`fixed ${seccion === 'recogidas' ? 'bottom-20' : 'bottom-4'} left-4 right-4 sm:left-auto sm:bottom-24 sm:right-6 z-[80] sm:max-w-md px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
