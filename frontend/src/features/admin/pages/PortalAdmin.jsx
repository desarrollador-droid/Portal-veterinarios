import React, { useCallback, useEffect, useRef, useState } from 'react';
import SelectorTema from '../../dashboard/components/SelectorTema.jsx';
import { adminApi } from '../services/adminApi.js';
import VistaResumenAdmin from '../components/VistaResumenAdmin.jsx';
import VistaVeterinariasAdmin from '../components/VistaVeterinariasAdmin.jsx';
import VistaVeterinariosAdmin from '../components/VistaVeterinariosAdmin.jsx';
import VistaPacientesAdmin from '../components/VistaPacientesAdmin.jsx';
import VistaSolicitudesAdmin from '../components/VistaSolicitudesAdmin.jsx';
import VistaPerfilesQpcrAdmin from '../components/VistaPerfilesQpcrAdmin.jsx';
import VistaResultadosAdmin from '../components/VistaResultadosAdmin.jsx';
import LogisticaAdmin from '../components/LogisticaAdmin.jsx';
import VistaMensajerosAdmin from '../components/VistaMensajerosAdmin.jsx';

const MODULES = [
  { id: 'resumen', label: 'Resumen', icon: '📊' },
  { id: 'veterinarias', label: 'Veterinarias', icon: '🏥' },
  { id: 'veterinarios', label: 'Veterinarios', icon: '🩺' },
  { id: 'pacientes', label: 'Pacientes', icon: '🐾' },
  { id: 'solicitudes', label: 'Solicitudes', icon: '🧪' },
  { id: 'resultados', label: 'Resultados', icon: '📋' },
  { id: 'perfiles', label: 'Perfiles qPCR', icon: '🧬' },
  { id: 'logistica', label: 'Logística', icon: '🚚' },
  { id: 'mensajeros', label: 'Mensajeros', icon: '🛵' },
];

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

export default function PortalAdmin({ currentUser, onLogout }) {
  const [activeModule, setActiveModuleState] = useState('resumen');
  const [collapsedPref, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isDesktop = useIsDesktop();
  // En celular/tablet el menú es un panel deslizable: nunca se muestra colapsado
  const collapsed = isDesktop && collapsedPref;

  const setActiveModule = useCallback((id) => {
    setActiveModuleState(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (isDesktop) setMenuOpen(false);
  }, [isDesktop]);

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

  const activeLabel = MODULES.find((m) => m.id === activeModule);
  const [catalog, setCatalog] = useState(null);
  const [toast, setToast] = useState(null);

  const logoutRef = useRef(onLogout);
  logoutRef.current = onLogout;

  // Cerrar sesión automáticamente si el token expira o es rechazado
  useEffect(() => {
    adminApi.setUnauthorizedHandler(() => logoutRef.current());
    if (currentUser?.adminTokenExpiresAt && currentUser.adminTokenExpiresAt < Date.now()) {
      logoutRef.current();
      return undefined;
    }
    adminApi.getCatalog().then(setCatalog).catch(() => {});
    return () => adminApi.setUnauthorizedHandler(null);
  }, [currentUser?.adminTokenExpiresAt]);

  const notify = useCallback((text, type = 'success') => {
    setToast({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.type === 'warning' ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="min-h-screen lg:flex bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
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
        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-base shrink-0">🛡️</div>
        <div className="min-w-0">
          <div className="text-[10px] font-black tracking-widest text-[#01FADA] leading-none">VETLAB ADMIN</div>
          <div className="font-extrabold text-sm truncate mt-0.5">{activeLabel?.icon} {activeLabel?.label}</div>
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
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] flex items-center justify-center text-xl shrink-0">🛡️</div>
              {!collapsed && (
                <div>
                  <div className="font-extrabold text-lg leading-none">VetLab</div>
                  <div className="text-[10px] font-black tracking-widest text-[#01FADA] mt-1">ADMIN PLATAFORMA</div>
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
            {MODULES.map((m) => {
              const active = activeModule === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveModule(m.id)}
                  title={collapsed ? m.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    active ? 'bg-white text-[#2B017C] shadow' : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="w-6 text-center text-base">{m.icon}</span>
                  {!collapsed && <span>{m.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-white/10 space-y-3">
          {!collapsed ? <SelectorTema variant="sidebar" /> : <div className="flex justify-center"><SelectorTema variant="compact" /></div>}
          {!collapsed && (
            <div className="px-1">
              <div className="text-xs font-bold truncate">{currentUser?.nombre || 'Administrador'}</div>
              <div className="text-[11px] text-white/60 truncate">{currentUser?.email}</div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-white/80 hover:text-white hover:bg-red-500/30 border border-white/15 cursor-pointer"
          >
            <span>🚪</span>
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <main className="flex-1 min-w-0 px-3 py-4 sm:p-6 lg:p-8">
        {activeModule === 'resumen' && <VistaResumenAdmin onNavigate={setActiveModule} />}
        {activeModule === 'veterinarias' && <VistaVeterinariasAdmin catalog={catalog} onNotify={notify} />}
        {activeModule === 'veterinarios' && (
          <VistaVeterinariosAdmin catalog={catalog} onNotify={notify} onOpenClinics={() => setActiveModule('veterinarias')} />
        )}
        {activeModule === 'pacientes' && <VistaPacientesAdmin />}
        {activeModule === 'solicitudes' && <VistaSolicitudesAdmin onNotify={notify} />}
        {activeModule === 'resultados' && <VistaResultadosAdmin />}
        {activeModule === 'perfiles' && <VistaPerfilesQpcrAdmin />}
        {activeModule === 'logistica' && <LogisticaAdmin onNotify={notify} onOpenMensajeros={() => setActiveModule('mensajeros')} />}
        {activeModule === 'mensajeros' && <VistaMensajerosAdmin onNotify={notify} />}
      </main>

      {toast && (
        <div role="status" className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 z-[80] sm:max-w-md px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
