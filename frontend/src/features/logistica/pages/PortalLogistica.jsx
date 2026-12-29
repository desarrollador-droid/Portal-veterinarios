import React, { useCallback, useEffect, useMemo, useState } from 'react';
import SelectorTema from '../../dashboard/components/SelectorTema.jsx';
import VistaLogisticaAdmin, { PESTANAS as SECCIONES_SUPERVISION } from '../../admin/components/VistaLogisticaAdmin.jsx';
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

const DESKTOP_QUERY = '(min-width: 1024px)';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => typeof window === 'undefined' || window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

/**
 * Portal de logística: supervisores y mensajeros, pensado también para el celular.
 * Barra lateral como la del panel de admin. Para el supervisor, "Resumen" es el tablero y
 * cada sección (por mensajero, rutas, historial…) se muestra en la página al elegirla.
 * Cada persona entra con su usuario y PIN; lo que hace queda a su nombre.
 */
export default function PortalLogistica({ currentUser, onLogout }) {
  const roles = currentUser?.roles || [];
  const esSupervisor = roles.includes('supervisor');
  const esMensajero = roles.includes('mensajero');

  // Abierto desde un aviso de nueva recogida (/?t=SOL): directo a las recogidas
  const [vista, setVista] = useState(() => (
    esMensajero && (!esSupervisor || new URLSearchParams(window.location.search).get('t')) ? 'recogidas' : esSupervisor ? 'supervision' : ''
  ));
  const [seccion, setSeccion] = useState(null); // sección de supervisión en pantalla (null = Resumen)
  const [toast, setToast] = useState(null);
  const [collapsedPref, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const collapsed = isDesktop && collapsedPref;

  // Comprueba la sesión al entrar: si venció, el portal vuelve al ingreso
  useEffect(() => { logisticaApi.me().catch(() => {}); }, []);

  useEffect(() => { if (isDesktop) setMenuOpen(false); }, [isDesktop]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const notify = useCallback((text, type = 'success') => setToast({ text, type, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.type === 'warning' ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const api = useMemo(() => ({
    logistica: (accion, data) => logisticaApi.logistica(accion, data),
    logisticaFoto: (id) => logisticaApi.logisticaFoto(id),
    coherencia: (force) => logisticaApi.coherencia(force),
  }), []);

  // Opciones de la barra lateral según los roles de la persona
  const items = [
    ...(esSupervisor ? [
      { id: 'resumen', label: 'Resumen', icon: '📊', grupo: 'Supervisión' },
      ...SECCIONES_SUPERVISION.map((s) => ({ id: s.id, label: s.label, icon: s.icon, grupo: 'Supervisión' })),
    ] : []),
    ...(esMensajero ? [{ id: 'recogidas', label: 'Mis recogidas', icon: '🛵', grupo: 'Mensajero' }] : []),
  ];
  const activo = vista === 'recogidas' ? 'recogidas' : (seccion || 'resumen');
  const activoItem = items.find((i) => i.id === activo);

  const elegir = (id) => {
    setMenuOpen(false);
    if (id === 'recogidas') {
      setSeccion(null);
      setVista('recogidas');
    } else {
      setVista('supervision');
      setSeccion(id === 'resumen' ? null : id);
    }
    window.scrollTo({ top: 0 });
  };

  const rolTexto = esSupervisor ? 'Supervisor de logística' : 'Mensajero';

  // Los envíos sin enviar se conservan en el celular, pero conviene avisar antes de salir
  const salir = async () => {
    if (esMensajero) {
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

  let grupoPrevio = '';

  return (
    <div className="min-h-[100dvh] lg:flex bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* Barra superior (celular / tablet) */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center gap-3 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-[#1a0150] text-white shadow-md">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-white/10 cursor-pointer"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-base shrink-0" aria-hidden>🚚</div>
        <div className="min-w-0">
          <div className="text-[10px] font-black tracking-widest text-[#01FADA] leading-none">VETLAB LOGÍSTICA</div>
          <div className="font-extrabold text-sm truncate mt-0.5">{activoItem ? `${activoItem.icon} ${activoItem.label}` : rolTexto}</div>
        </div>
      </header>

      {/* Fondo del menú deslizable */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMenuOpen(false)} aria-hidden />
      )}

      {/* Barra lateral */}
      <aside
        className={`fixed inset-y-0 left-0 lg:sticky lg:top-0 h-[100dvh] lg:h-screen flex flex-col justify-between shrink-0 bg-[#1a0150] text-white transition-all duration-300 z-50 lg:z-40 overflow-y-auto
          w-72 max-w-[85vw] ${menuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'} lg:translate-x-0 lg:shadow-none ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}
        inert={!isDesktop && !menuOpen}
      >
        <div>
          <div className="flex items-center justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] border-b border-white/10">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-xl shrink-0" aria-hidden>🚚</div>
              {!collapsed && (
                <div>
                  <div className="font-extrabold text-lg leading-none">VetLab</div>
                  <div className="text-[10px] font-black tracking-widest text-[#01FADA] mt-1">LOGÍSTICA</div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expandir' : 'Colapsar'}
              className="hidden lg:block p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <span className={`inline-block transition-transform ${collapsed ? 'rotate-180' : ''}`}>«</span>
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Cerrar menú"
              className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 text-2xl leading-none cursor-pointer"
            >
              ×
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {items.map((m) => {
              const active = activo === m.id;
              // Título de grupo solo si la persona tiene los dos roles
              const titulo = esSupervisor && esMensajero && m.grupo !== grupoPrevio && !collapsed ? m.grupo : '';
              grupoPrevio = m.grupo;
              return (
                <React.Fragment key={m.id}>
                  {titulo && <div className="px-3 pt-3 pb-1 text-[10px] font-black tracking-widest text-white/40 uppercase">{titulo}</div>}
                  <button
                    type="button"
                    onClick={() => elegir(m.id)}
                    title={collapsed ? m.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-left transition-colors cursor-pointer ${
                      active ? 'bg-white text-[#2B017C] shadow' : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="w-6 text-center text-base shrink-0" aria-hidden>{m.icon}</span>
                    {!collapsed && <span>{m.label}</span>}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 space-y-3">
          {!collapsed ? <SelectorTema variant="sidebar" /> : <div className="flex justify-center"><SelectorTema variant="compact" /></div>}
          {!collapsed && (
            <div className="px-1">
              <div className="text-xs font-bold truncate">{currentUser?.nombre || currentUser?.usuario}</div>
              <div className="text-[11px] text-white/60 truncate">{rolTexto} · {currentUser?.usuario}</div>
            </div>
          )}
          <button
            type="button"
            onClick={salir}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-white/80 hover:text-white hover:bg-red-500/30 border border-white/15 cursor-pointer"
          >
            <span aria-hidden>🚪</span>
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <main className="flex-1 min-w-0 px-3 py-4 sm:p-6 lg:p-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {vista === 'supervision' && (
          <LogisticaApiContext.Provider value={api}>
            <VistaLogisticaAdmin onNotify={notify} seccion={seccion} onSeccion={(id) => { setSeccion(id); window.scrollTo({ top: 0 }); }} />
          </LogisticaApiContext.Provider>
        )}
        {vista === 'recogidas' && <VistaMensajero usuario={currentUser.usuario} onNotify={notify} />}
        {!items.length && (
          <p className="py-16 text-center text-sm text-slate-500">Tu usuario no tiene secciones de logística asignadas.</p>
        )}
      </main>

      {toast && (
        <div role="status" className={`fixed ${vista === 'recogidas' ? 'bottom-20' : 'bottom-4'} left-4 right-4 sm:left-auto sm:bottom-24 sm:right-6 z-[80] sm:max-w-md px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
