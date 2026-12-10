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

const MODULES = [
  { id: 'resumen', label: 'Resumen', icon: '📊' },
  { id: 'veterinarias', label: 'Veterinarias', icon: '🏥' },
  { id: 'veterinarios', label: 'Veterinarios', icon: '🩺' },
  { id: 'pacientes', label: 'Pacientes', icon: '🐾' },
  { id: 'solicitudes', label: 'Solicitudes', icon: '🧪' },
  { id: 'resultados', label: 'Resultados', icon: '📋' },
  { id: 'perfiles', label: 'Perfiles qPCR', icon: '🧬' },
];

const TOAST_STYLES = {
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  error: 'bg-red-600',
  info: 'bg-slate-800',
};

export default function PortalAdmin({ currentUser, onLogout }) {
  const [activeModule, setActiveModule] = useState('resumen');
  const [collapsed, setCollapsed] = useState(false);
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
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* Barra lateral */}
      <aside className={`h-screen sticky top-0 flex flex-col justify-between shrink-0 bg-[#1a0150] text-white transition-all duration-300 z-40 ${collapsed ? 'w-20' : 'w-64'}`}>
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
              className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <span className={`inline-block transition-transform ${collapsed ? 'rotate-180' : ''}`}>«</span>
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
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        {activeModule === 'resumen' && <VistaResumenAdmin onNavigate={setActiveModule} />}
        {activeModule === 'veterinarias' && <VistaVeterinariasAdmin catalog={catalog} onNotify={notify} />}
        {activeModule === 'veterinarios' && (
          <VistaVeterinariosAdmin catalog={catalog} onNotify={notify} onOpenClinics={() => setActiveModule('veterinarias')} />
        )}
        {activeModule === 'pacientes' && <VistaPacientesAdmin />}
        {activeModule === 'solicitudes' && <VistaSolicitudesAdmin onNotify={notify} />}
        {activeModule === 'resultados' && <VistaResultadosAdmin />}
        {activeModule === 'perfiles' && <VistaPerfilesQpcrAdmin />}
      </main>

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[80] max-w-md px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
