import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ContextoTema.jsx';
import PortalVeterinarios from './features/dashboard/pages/PortalVeterinarios.jsx';
import PaginaLogin from './features/auth/pages/PaginaLogin.jsx';
import PortalAdmin from './features/admin/pages/PortalAdmin.jsx';
import PortalLogistica from './features/logistica/pages/PortalLogistica.jsx';
import BienvenidaAsociadoPendiente from './features/auth/components/BienvenidaAsociadoPendiente.jsx';
import { authService } from './features/auth/services/authService.js';
import AestheticModalContainer from './features/dashboard/components/ModalEstetico.jsx';
import { installSessionHttp, SESSION_EXPIRED_EVENT } from './features/auth/services/sessionHttp.js';

// Token de la sesión en cada petición al backend
installSessionHttp();

export default function App() {
  const [loginNotice, setLoginNotice] = useState('');
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const session = authService.getCurrentUser();
      // Sesiones anteriores al inicio de sesión validado en el servidor (o vencidas): volver a ingresar
      if (authService.isStalePortalSession(session)) {
        authService.logout();
        return null;
      }
      return session;
    } catch (_) {
      return null;
    }
  });

  // El servidor rechazó la sesión (venció o la cuenta fue bloqueada)
  useEffect(() => {
    const onExpired = (e) => {
      authService.logout();
      setLoginNotice(e.detail?.message || 'Tu sesión venció. Inicia sesión de nuevo.');
      setCurrentUser(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'osd_auth_session') {
        try {
          const session = e.newValue ? JSON.parse(e.newValue) : null;
          setCurrentUser(session);
        } catch (_) {
          setCurrentUser(null);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleLoginSuccess = (session) => {
    setLoginNotice('');
    authService.saveSession(session);
    setCurrentUser(session);
  };

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
  };

  return (
    <ThemeProvider>
      {currentUser?.role === 'admin' ? (
        <PortalAdmin currentUser={currentUser} onLogout={handleLogout} />
      ) : currentUser?.role === 'logistica' ? (
        <PortalLogistica currentUser={currentUser} onLogout={handleLogout} />
      ) : currentUser?.isVeterinarioAsociado && currentUser.vetAccesoPendiente ? (
        // Asociado sin permisos todavía: solo la bienvenida, sin cargar pacientes ni módulos
        <BienvenidaAsociadoPendiente
          currentUser={currentUser}
          onAccessGranted={handleLoginSuccess}
          onLogout={handleLogout}
        />
      ) : currentUser ? (
        <PortalVeterinarios currentUser={currentUser} onLogout={handleLogout} />
      ) : (
        <PaginaLogin key={loginNotice} initialNotice={loginNotice} onLoginSuccess={handleLoginSuccess} />
      )}
      {/* Diálogo y Alertas Estéticas centradas sobrepuestas */}
      <AestheticModalContainer />
    </ThemeProvider>
  );
}
