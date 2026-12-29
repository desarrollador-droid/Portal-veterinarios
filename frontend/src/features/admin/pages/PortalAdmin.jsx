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
import VistaUsuariosAdmin from '../components/VistaUsuariosAdmin.jsx';
import { Modal, Field, TextInput, Button } from '../components/AdminUI.jsx';
import { authService } from '../../auth/services/authService.js';

const MODULES = [
  { id: 'resumen', label: 'Resumen', icon: '📊' },
  { id: 'veterinarias', label: 'Veterinarias', icon: '🏥' },
  { id: 'veterinarios', label: 'Veterinarios', icon: '🩺' },
  { id: 'pacientes', label: 'Pacientes', icon: '🐾' },
  { id: 'solicitudes', label: 'Solicitudes', icon: '🧪' },
  { id: 'resultados', label: 'Resultados', icon: '📋' },
  { id: 'perfiles', label: 'Perfiles qPCR', icon: '🧬' },
  { id: 'logistica', label: 'Logística', icon: '🚚', soloAdmin: true },
  { id: 'mensajeros', label: 'Mensajeros', icon: '🛵', soloAdmin: true },
  { id: 'usuarios', label: 'Usuarios', icon: '👥', soloAdmin: true },
];

const CARGOS = {
  gerencia: 'Gerencia', comercial: 'Comercial', laboratorio: 'Laboratorio', validacion: 'Validación',
  facturacion: 'Facturación', cartera: 'Cartera', contabilidad: 'Contabilidad', otro: 'Personal OSD',
};

/** El personal interno cambia su propia contraseña */
function ModalMiContrasena({ onClose, onNotify }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const valida = nueva.length >= 8 && /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(nueva) && /\d/.test(nueva);
  const save = async () => {
    if (nueva !== confirmar) { setError('La confirmación no coincide con la contraseña nueva.'); return; }
    setSaving(true);
    setError('');
    try {
      const { token, expiresAt } = await adminApi.changeOwnPassword(actual, nueva);
      // La sesión actual sigue con un token nuevo; las demás sesiones se cierran
      const session = authService.getCurrentUser();
      if (session) authService.saveSession({ ...session, adminToken: token, adminTokenExpiresAt: expiresAt });
      onNotify('Tu contraseña se actualizó.');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      size="sm"
      title="Cambiar mi contraseña"
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving || !actual || !valida || !confirmar}>{saving ? 'Guardando…' : 'Guardar'}</Button>
        </>
      )}
    >
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!saving && actual && valida && confirmar) save(); }}>
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <Field label="Contraseña actual"><TextInput type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres, con letras y números."><TextInput type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></Field>
        <Field label="Confirmar contraseña nueva"><TextInput type="password" autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} /></Field>
      </form>
    </Modal>
  );
}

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
  const esPersonal = Boolean(currentUser?.staff);
  // Personal interno: módulos de su rol ({ modulo: 'ver'|'editar' }); se refrescan al entrar
  const [modulosPersonal, setModulosPersonal] = useState(() => currentUser?.modulos || {});
  const modulos = esPersonal ? MODULES.filter((m) => !m.soloAdmin && modulosPersonal[m.id]) : MODULES;
  const puedeEditar = (id) => !esPersonal || modulosPersonal[id] === 'editar';

  const [activeModuleRaw, setActiveModuleState] = useState(() => (esPersonal ? (MODULES.find((m) => !m.soloAdmin && currentUser?.modulos?.[m.id])?.id || 'resumen') : 'resumen'));
  const activeModule = modulos.some((m) => m.id === activeModuleRaw) ? activeModuleRaw : modulos[0]?.id;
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

  // Permisos vigentes del personal (el administrador puede haberlos cambiado después del login)
  const [cargo, setCargo] = useState(currentUser?.cargo || '');
  const [miContrasena, setMiContrasena] = useState(false);
  useEffect(() => {
    if (!esPersonal) return;
    adminApi.getMe().then((me) => {
      if (me?.modulos) setModulosPersonal(me.modulos);
      if (me?.cargo) setCargo(me.cargo);
    }).catch(() => {});
  }, [esPersonal]);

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
                  <div className="text-[10px] font-black tracking-widest text-[#01FADA] mt-1">{esPersonal ? 'PERSONAL OSD' : 'ADMIN PLATAFORMA'}</div>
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
            {modulos.map((m) => {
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
              <div className="text-[11px] text-white/60 truncate">{esPersonal ? `${currentUser?.usuario} · ${CARGOS[cargo] || 'Personal OSD'}` : currentUser?.email}</div>
              {esPersonal && (
                <button type="button" onClick={() => setMiContrasena(true)} className="mt-1 text-[11px] font-bold text-[#01FADA] hover:underline cursor-pointer">
                  Cambiar mi contraseña
                </button>
              )}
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
        {!activeModule && (
          <div className="max-w-md mx-auto mt-16 text-center space-y-2">
            <div className="text-4xl" aria-hidden>🔒</div>
            <h2 className="text-lg font-black">Tu rol no tiene módulos asignados</h2>
            <p className="text-sm text-slate-500">Pide al administrador que revise los permisos de tu rol en el panel.</p>
          </div>
        )}
        {activeModule === 'resumen' && (
          <VistaResumenAdmin onNavigate={(id) => modulos.some((m) => m.id === id) && setActiveModule(id)} />
        )}
        {activeModule === 'veterinarias' && (
          <VistaVeterinariasAdmin catalog={catalog} onNotify={notify} puedeEditar={puedeEditar('veterinarias')} esAdminPrincipal={!esPersonal} />
        )}
        {activeModule === 'veterinarios' && (
          <VistaVeterinariosAdmin
            catalog={catalog}
            onNotify={notify}
            puedeEditar={puedeEditar('veterinarios')}
            esAdminPrincipal={!esPersonal}
            onOpenClinics={modulos.some((m) => m.id === 'veterinarias') ? () => setActiveModule('veterinarias') : undefined}
          />
        )}
        {activeModule === 'pacientes' && <VistaPacientesAdmin />}
        {activeModule === 'solicitudes' && <VistaSolicitudesAdmin onNotify={notify} puedeEditar={puedeEditar('solicitudes')} />}
        {activeModule === 'resultados' && <VistaResultadosAdmin />}
        {activeModule === 'perfiles' && <VistaPerfilesQpcrAdmin />}
        {activeModule === 'logistica' && !esPersonal && <LogisticaAdmin onNotify={notify} onOpenMensajeros={() => setActiveModule('mensajeros')} />}
        {activeModule === 'mensajeros' && !esPersonal && <VistaMensajerosAdmin onNotify={notify} />}
        {activeModule === 'usuarios' && !esPersonal && <VistaUsuariosAdmin onNotify={notify} />}
      </main>

      {miContrasena && <ModalMiContrasena onClose={() => setMiContrasena(false)} onNotify={notify} />}

      {toast && (
        <div role="status" className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 z-[80] sm:max-w-md px-4 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl ${TOAST_STYLES[toast.type] || TOAST_STYLES.info}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
