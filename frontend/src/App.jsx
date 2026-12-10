import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ContextoTema.jsx';
import PortalVeterinarios from './features/dashboard/pages/PortalVeterinarios.jsx';
import PaginaLogin from './features/auth/pages/PaginaLogin.jsx';
import PortalAdmin from './features/admin/pages/PortalAdmin.jsx';
import BienvenidaAsociadoPendiente from './features/auth/components/BienvenidaAsociadoPendiente.jsx';
import { authService } from './features/auth/services/authService.js';
import AestheticModalContainer from './features/dashboard/components/ModalEstetico.jsx';

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return authService.getCurrentUser();
    } catch (_) {
      return null;
    }
  });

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
        <PaginaLogin onLoginSuccess={handleLoginSuccess} />
      )}
      {/* Diálogo y Alertas Estéticas centradas sobrepuestas */}
      <AestheticModalContainer />
    </ThemeProvider>
  );
}
