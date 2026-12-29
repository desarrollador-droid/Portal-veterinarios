import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Card, Button, Field, TextInput, LoadingState } from './AdminUI.jsx';
import VistaLogisticaAdmin from './VistaLogisticaAdmin.jsx';
import { LogisticaApiContext } from './logistica/apiContext.js';
import { adminApi } from '../services/adminApi.js';
import {
  supervisorAdminApi, leerSesionSupervisor, cerrarSesionSupervisor, alVencerSesionSupervisor,
} from '../services/supervisorAdminApi.js';

// Errores del usuario de supervisión del .env que se resuelven entrando con un supervisor
const CODIGOS_SIN_SUPERVISOR = ['SIN_CONFIGURAR', 'CREDENCIALES', 'BLOQUEADO', 'PROHIBIDO', 'NO_AUTORIZADO'];

/**
 * Logística en el panel de admin. Si el .env no tiene un usuario de supervisión que funcione,
 * el administrador entra con un usuario supervisor de la app de mensajeros y su PIN.
 */
export default function LogisticaAdmin({ onNotify, onOpenMensajeros }) {
  const [sesion, setSesion] = useState(leerSesionSupervisor);
  const [modo, setModo] = useState(() => (leerSesionSupervisor() ? 'sesion' : 'revisando')); // revisando | env | login | sesion
  const [motivo, setMotivo] = useState('');
  const [usuario, setUsuario] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [entrando, setEntrando] = useState(false);

  useEffect(() => {
    alVencerSesionSupervisor((message) => {
      setSesion(null);
      setModo('login');
      setMotivo(message || 'La sesión de supervisor venció. Ingresa de nuevo.');
    });
    return () => alVencerSesionSupervisor(null);
  }, []);

  // Sin sesión de supervisor: ¿sirve el usuario del .env?
  useEffect(() => {
    if (modo !== 'revisando') return undefined;
    let vigente = true;
    adminApi.logistica('tablero')
      .then(() => vigente && setModo('env'))
      .catch((err) => {
        if (!vigente) return;
        if (CODIGOS_SIN_SUPERVISOR.includes(err.code)) {
          setMotivo(err.code === 'SIN_CONFIGURAR' ? '' : err.message);
          setModo('login');
        } else {
          setModo('env'); // sin conexión u otro error: el tablero lo muestra con «Reintentar»
        }
      });
    return () => { vigente = false; };
  }, [modo]);

  const apiSupervisor = useMemo(() => ({
    logistica: (accion, data) => supervisorAdminApi.logistica(accion, data),
    logisticaFoto: (id) => supervisorAdminApi.logisticaFoto(id),
    // Coherencia lee Kea, no la app de mensajeros: va con la sesión de administrador
    coherencia: (force) => adminApi.coherencia(force),
  }), []);

  const entrar = async (e) => {
    e.preventDefault();
    setEntrando(true);
    setError('');
    try {
      const s = await supervisorAdminApi.entrar(usuario.trim().toLowerCase(), pin);
      setSesion(s);
      setModo('sesion');
      setPin('');
      onNotify(`Logística como ${s.nombre || s.usuario}`);
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setEntrando(false);
    }
  };

  const salir = () => {
    cerrarSesionSupervisor();
    setSesion(null);
    setMotivo('');
    setModo('login');
  };

  if (modo === 'revisando') return <div><PageHeader title="Logística" subtitle="Supervisión de mensajeros y recogidas." /><LoadingState text="Conectando con la app de mensajeros…" /></div>;
  if (modo === 'env') return <VistaLogisticaAdmin onNotify={onNotify} />;

  if (modo === 'sesion' && sesion) {
    return (
      <LogisticaApiContext.Provider value={apiSupervisor}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#6F2BCC]/10 text-sm">
          <span>Trabajando como supervisor <b>{sesion.nombre || sesion.usuario}</b> ({sesion.usuario}). Lo que hagas queda a su nombre.</span>
          <Button size="sm" variant="secondary" onClick={salir}>Cambiar de supervisor</Button>
        </div>
        <VistaLogisticaAdmin onNotify={onNotify} />
      </LogisticaApiContext.Provider>
    );
  }

  return (
    <div>
      <PageHeader title="Logística" subtitle="Supervisión de mensajeros y recogidas." />
      <Card className="max-w-md mx-auto p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-black">Entra como supervisor</h3>
          <p className="text-sm text-slate-500 mt-1">
            Usa el usuario y el PIN de un supervisor de la app de mensajeros (por ejemplo, estefania.1).
            Lo que hagas en Logística quedará a su nombre en el historial.
          </p>
        </div>
        {motivo && <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">{motivo}</p>}
        <form onSubmit={entrar} className="space-y-3">
          <Field label="Usuario">
            <TextInput value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="estefania.1" />
          </Field>
          <Field label="PIN" hint="4 a 6 dígitos. Tras 5 intentos fallidos el usuario se bloquea.">
            <TextInput
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </Field>
          {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
          <Button type="submit" className="w-full justify-center"disabled={entrando || !usuario.trim() || pin.length < 4}>
            {entrando ? 'Verificando…' : 'Entrar a Logística'}
          </Button>
        </form>
        <p className="text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3">
          ¿El supervisor no tiene PIN o no lo recuerda? Asígnale uno en{' '}
          <button type="button" onClick={onOpenMensajeros} className="font-bold text-[#6F2BCC] dark:text-[#01FADA] hover:underline cursor-pointer">
            Mensajeros › Cambiar PIN
          </button>.
        </p>
      </Card>
    </div>
  );
}
