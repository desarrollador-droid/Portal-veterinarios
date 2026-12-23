import React, { useState, useEffect, useRef } from 'react';
import { patientApi } from '../services/patientApi.js';
import { clinicApi, vetBelongsToClinic } from '../services/clinicApi.js';
import BarraLateralAdmin from '../components/BarraLateralAdmin.jsx';
import TarjetasEstadisticas from '../components/TarjetasEstadisticas.jsx';
import TablaPacientes from '../components/TablaPacientes.jsx';
import ModalFichaPaciente from '../components/ModalFichaPaciente.jsx';
import ModalRegistroPaciente from '../components/ModalRegistroPaciente.jsx';
import ModalQrPreRegistro from '../components/ModalQrPreRegistro.jsx';
import ModalSolicitudExamen from '../components/ModalSolicitudExamen.jsx';
import ModuloNuevoExamen from '../components/ModuloNuevoExamen.jsx';
import VistaSeguimientoOrdenes from '../components/VistaSeguimientoOrdenes.jsx';
import VistaResultados from '../components/VistaResultados.jsx';
import VistaCatalogoQpcr from '../components/VistaCatalogoQpcr.jsx';
import VistaCatalogoClinico from '../components/VistaCatalogoClinico.jsx';
import VistaEvolucionTemporal from '../components/VistaEvolucionTemporal.jsx';
import VistaSoporte from '../components/VistaSoporte.jsx';
import VistaPerfilClinica from '../components/VistaPerfilClinica.jsx';
import VistaPermisosEquipo from '../components/VistaPermisosEquipo.jsx';
import VistaGestionClinicaUnificada from '../components/VistaGestionClinicaUnificada.jsx';
import SelectorTema from '../components/SelectorTema.jsx';
import { showAestheticAlert, showAestheticConfirm } from '../components/ModalEstetico.jsx';
import { firstVetName, sessionVetName } from '../utils/vetNames.js';
import { useResultadosLaboratorio } from '../hooks/useResultadosLaboratorio.js';
import { useIsDesktop } from '../hooks/useMediaQuery.js';
import { can, canOpenModule, EXAM_PERMISSIONS } from '../utils/permissions.js';

// El enlace del correo "Resultado disponible" abre el portal en ?modulo=resultados
const initialModuleFromUrl = () => {
  if (typeof window === 'undefined') return 'pacientes';
  const mod = new URLSearchParams(window.location.search).get('modulo');
  return mod === 'resultados' ? 'resultados' : 'pacientes';
};

export default function PortalVeterinarios({ currentUser = null, onLogout = null }) {
  const [stats, setStats] = useState(null);
  const [patients, setPatients] = useState([]);
  const [filterOptions, setFilterOptions] = useState({ species: [], breeds: [], sampleStatuses: [] });
  const [filters, setFilters] = useState({
    search: '',
    species: 'all',
    breed: 'all',
    sampleStatus: 'all',
    sedeId: 'all',
  });

  // Módulo activo en el panel administrativo: 'pacientes' | 'nuevo-examen' | 'seguimiento' | 'resultados' | 'catalogo' | 'evolucion-temporal' | 'perfil-veterinaria' | 'soporte'
  const [activeModule, setActiveModule] = useState(initialModuleFromUrl);
  const [activeClinic, setActiveClinic] = useState(null);

  // Quitar ?modulo= de la barra de direcciones una vez usado
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('modulo')) {
      url.searchParams.delete('modulo');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);

  // Sin permiso de ver resultados no se consultan (el servidor también lo rechazaría)
  const labResults = useResultadosLaboratorio(can(currentUser, 'ver_resultados') ? (currentUser?.nit || activeClinic?.nit || activeClinic?.cedula || '') : '');
  const [examModulePatient, setExamModulePatient] = useState(null);
  const [examModuleType, setExamModuleType] = useState('nuevo');
  const [examModuleCategory, setExamModuleCategory] = useState(null);
  const [examModuleInitialExam, setExamModuleInitialExam] = useState(null);
  // Borrador a retomar al abrir el módulo, y una llave para montar una solicitud limpia cada vez que se abre
  const [examModuleDraft, setExamModuleDraft] = useState(null);
  const [examModuleKey, setExamModuleKey] = useState(0);
  // La solicitud abierta expone aquí si tiene datos sin enviar (para preguntar antes de salir)
  const examDraftControlRef = useRef(null);
  const [temporalEvolutionPatient, setTemporalEvolutionPatient] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // Celular / tablet (< 1024 px): el panel lateral es un menú deslizable
  const isDesktop = useIsDesktop();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (isDesktop) setIsMobileMenuOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setIsMobileMenuOpen(false); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isMobileMenuOpen]);

  const [selectedPatient, setSelectedPatient] = useState(null);
  const [showNewPatientWizard, setShowNewPatientWizard] = useState(false);
  const [showIntakeQr, setShowIntakeQr] = useState(false);
  const [showGeneralExamModal, setShowGeneralExamModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const getActiveClinicNit = () => {
    return currentUser?.nit || activeClinic?.nit || activeClinic?.cedula || '';
  };

  const getActiveClinicId = () => {
    return currentUser?.clinicId || activeClinic?.id || '';
  };

  const [isSyncingStatuses, setIsSyncingStatuses] = useState(false);
  // Fecha del encabezado ("lunes, 15 de diciembre de 2026"); se recalcula en cada render,
  // y la consulta automática cada 30 s re-renderiza, así que cambia sola al pasar la medianoche.
  const todayLabel = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // Hora de la última lista recibida del servidor y si la última actualización falló
  const [lastPatientsSync, setLastPatientsSync] = useState(null);
  const [patientsSyncError, setPatientsSyncError] = useState('');
  const syncHandlersRef = useRef(null);
  const isFirstModuleRender = useRef(true);

  useEffect(() => {
    loadPatients();
    loadStats(filters.sedeId);
  }, [filters, activeClinic]);

  useEffect(() => {
    if (isFirstModuleRender.current) {
      isFirstModuleRender.current = false;
      return;
    }
    if (activeModule === 'pacientes' || activeModule === 'seguimiento') {
      syncHandlersRef.current?.loadPatients();
      syncHandlersRef.current?.loadStats(syncHandlersRef.current?.sedeId);
    }
  }, [activeModule]);

  useEffect(() => {
    loadInitialStats();

    // Sincronización automática en segundo plano (refs actuales): cada 30 s mientras la pestaña
    // está a la vista, y en cuanto el veterinario vuelve a ella. Con la pestaña oculta no consulta.
    let lastRun = 0;
    const doAutoSync = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastRun < 5000) return; // foco + visibilidad llegan juntos
      lastRun = Date.now();
      syncHandlersRef.current?.loadPatients();
      syncHandlersRef.current?.loadStats(syncHandlersRef.current?.sedeId);
    };

    window.addEventListener('focus', doAutoSync);
    document.addEventListener('visibilitychange', doAutoSync);
    const syncInterval = setInterval(doAutoSync, 30000);

    return () => {
      window.removeEventListener('focus', doAutoSync);
      document.removeEventListener('visibilitychange', doAutoSync);
      clearInterval(syncInterval);
    };
  }, []);

  const loadInitialStats = async () => {
    try {
      const activeNit = currentUser?.nit || '';
      const activeId = currentUser?.clinicId || '';

      const clinic = await clinicApi.getActiveClinic(activeId, activeNit);
      if (clinic) {
        setActiveClinic(clinic);
      }

      const resolvedNit = currentUser?.nit || clinic?.nit || clinic?.cedula || '';
      const resolvedId = currentUser?.clinicId || clinic?.id || '';

      const [s, f, patientList] = await Promise.all([
        patientApi.getStats({ sedeId: filters.sedeId, nit: resolvedNit, clinicId: resolvedId }).catch(() => null),
        patientApi.getFilters(),
        patientApi.getPatients({ ...filters, nit: resolvedNit, clinicId: resolvedId }),
      ]);
      if (s) setStats(s);
      setFilterOptions(f);
      setPatients(patientList);
      setLastPatientsSync(new Date());
      setPatientsSyncError('');

      // Si la lista está vacía pero la clínica tiene NIT, asegurar verificación con Kea Tools
      if ((!patientList || patientList.length === 0) && resolvedNit) {
        try {
          await patientApi.syncKea();
          const refreshed = await patientApi.getPatients({ ...filters, nit: resolvedNit, clinicId: resolvedId });
          if (refreshed && refreshed.length > 0) {
            setPatients(refreshed);
            const refreshedStats = await patientApi.getStats({ sedeId: filters.sedeId, nit: resolvedNit, clinicId: resolvedId });
            setStats(refreshedStats);
          }
        } catch (_) {}
      }
    } catch (err) {
      console.error('Error cargando datos iniciales:', err);
    }
  };

  const loadStats = async (sedeId, overrideNit, overrideId) => {
    try {
      const nit = overrideNit !== undefined ? overrideNit : getActiveClinicNit();
      const clinicId = overrideId !== undefined ? overrideId : getActiveClinicId();
      const s = await patientApi.getStats({
        sedeId,
        nit,
        clinicId,
      });
      setStats(s);
    } catch (_) {}
  };

  const loadPatients = async (overrideNit, overrideId) => {
    try {
      const nit = overrideNit !== undefined ? overrideNit : getActiveClinicNit();
      const clinicId = overrideId !== undefined ? overrideId : getActiveClinicId();
      const list = await patientApi.getPatients({
        ...filters,
        nit,
        clinicId,
      });
      setPatients(list);
      setLastPatientsSync(new Date());
      setPatientsSyncError('');
    } catch (error) {
      // Se conserva la última lista buena y se avisa en el seguimiento
      console.error('Error cargando pacientes:', error);
      setPatientsSyncError(error?.message || 'No se pudo actualizar.');
    }
  };

  const handleManualSyncStatuses = async () => {
    if (isSyncingStatuses) return;
    setIsSyncingStatuses(true);
    try {
      await patientApi.syncKea();
      await Promise.all([loadPatients(), loadStats(filters.sedeId)]);
    } catch (err) {
      console.error('Error sincronizando estados con Kea:', err);
    } finally {
      setIsSyncingStatuses(false);
    }
  };

  syncHandlersRef.current = {
    loadPatients,
    loadStats,
    sedeId: filters.sedeId,
  };

  useEffect(() => {
    if (!selectedPatient?.id) return;
    const updated = patients.find((p) => p.id === selectedPatient.id);
    if (
      updated &&
      (updated.status !== selectedPatient.status ||
        updated.sampleStatus !== selectedPatient.sampleStatus ||
        updated.activeExamOrder?.keaEstado !== selectedPatient.activeExamOrder?.keaEstado ||
        updated.activeExamOrder?.currentStep !== selectedPatient.activeExamOrder?.currentStep ||
        // fechas de los pasos (p. ej. llega FECHA_INGRESO_LAB después del cambio de estado)
        JSON.stringify((updated.activeExamOrder?.steps || []).map((s) => s.date)) !==
          JSON.stringify((selectedPatient.activeExamOrder?.steps || []).map((s) => s.date)) ||
        JSON.stringify((updated.qpcrExams || []).map((e) => [e.status, e.receivedAt])) !==
          JSON.stringify((selectedPatient.qpcrExams || []).map((e) => [e.status, e.receivedAt])))
    ) {
      setSelectedPatient(updated);
    }
  }, [patients]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  // Apertura y gestión del Módulo "Nuevo Examen" desde el panel
  // Si hay una solicitud de examen a medio llenar, pregunta (borradores) antes de salir de ella
  const guardExamLeave = (action) => {
    const control = activeModule === 'nuevo-examen' ? examDraftControlRef.current : null;
    if (control?.requestLeave) control.requestLeave(action);
    else action();
  };

  const handleOpenExamModule = (patient = null, initialType = 'nuevo', initialCategory = null, initialExam = null, draft = null) => {
    guardExamLeave(() => {
      setExamModulePatient(draft ? patient || patients.find((p) => p.id === draft.patientId) || null : patient);
      setExamModuleType(draft?.examType || initialType);
      setExamModuleCategory(draft?.category || initialCategory);
      setExamModuleInitialExam(initialExam);
      setExamModuleDraft(draft);
      setExamModuleKey((k) => k + 1);
      setSelectedPatient(null);
      setShowGeneralExamModal(false);
      setActiveModule('nuevo-examen');
    });
  };

  const handleCloseExamModule = () => {
    setActiveModule('pacientes');
    setExamModulePatient(null);
    setExamModuleType('nuevo');
    setExamModuleCategory(null);
    setExamModuleInitialExam(null);
    setExamModuleDraft(null);
  };

  const handleNavigateToTracking = () => {
    setActiveModule('seguimiento');
  };

  // Crear paciente desde Wizard
  const handleCreatePatient = async (patientData) => {
    try {
      const activeNit = getActiveClinicNit();
      const activeId = getActiveClinicId();
      const resolvedAttendingVet = firstVetName(patientData.attendingVet, sessionVetName(currentUser, activeClinic));

      const payload = {
        ...patientData,
        attendingVet: resolvedAttendingVet,
        clinicNit: patientData.clinicNit || activeNit,
        clinicId: patientData.clinicId || activeId,
      };
      const created = await patientApi.createPatient(payload);
      if (created && !created.attendingVet) {
        created.attendingVet = resolvedAttendingVet;
      }
      await loadPatients(activeNit, activeId);
      await loadStats(filters.sedeId, activeNit, activeId);

      if (patientData.requestExam) {
        showToast(`¡Paciente ${created.name} (${created.id}) registrado con éxito! Redirigiendo a solicitud de examen qPCR...`);
        setShowNewPatientWizard(false);
        handleOpenExamModule(created, 'nuevo');
      } else {
        showToast(`¡Paciente ${created.name} (${created.id}) registrado con éxito!`);
        setShowNewPatientWizard(false);
        setSelectedPatient(created);
      }
    } catch (err) {
      showAestheticAlert({ title: 'Error al Registrar Paciente', message: err.message || 'Error registrando paciente', type: 'danger' });
    }
  };

  // Actualizar paciente (con bloqueo de fallecido)
  const handleUpdatePatient = async (id, updatedData) => {
    try {
      const updated = await patientApi.updatePatient(id, { ...updatedData, editedBy: sessionVetName(currentUser, activeClinic) });
      showToast(`Ficha de ${updated.name} actualizada correctamente.`);
      setSelectedPatient(updated);
      await Promise.all([loadPatients(), loadStats(filters.sedeId)]);
    } catch (err) {
      showAestheticAlert({ title: 'Error al Actualizar Paciente', message: err.message || 'Error al actualizar paciente', type: 'danger' });
      throw err;
    }
  };

  // La solicitud activa se editó o canceló desde la ficha: refrescar ficha y listado
  const handlePatientChanged = async (updated, message) => {
    if (updated) setSelectedPatient(updated);
    if (message) showToast(message);
    await Promise.all([loadPatients(), loadStats(filters.sedeId)]);
  };

  // Solicitar examen (persistencia API)
  const handleRequestExam = async (id, examData) => {
    try {
      const activeNit = getActiveClinicNit();
      const activeId = getActiveClinicId();
      const resolvedDoctor = firstVetName(examData.requestedBy, sessionVetName(currentUser, activeClinic));

      const vetList = Array.isArray(activeClinic?.veterinariosAsociados) ? activeClinic.veterinariosAsociados.filter((v) => vetBelongsToClinic(v, activeClinic)) : [];
      const matchedVet = vetList.find(
        (v) => v?.nombre && resolvedDoctor && v.nombre.trim().toLowerCase() === resolvedDoctor.trim().toLowerCase()
      );
      const resolvedVetCode = examData.vetCode ||
        (currentUser?.isVeterinarioAsociado ? currentUser.vetTarjetaProfesional : '') ||
        matchedVet?.tarjetaProfesional ||
        '';

      const enrichedExamData = {
        ...examData,
        requestedBy: resolvedDoctor,
        vetCode: resolvedVetCode || examData.vetCode || '',
        clinicNit: activeNit,
        clinicId: activeId,
        clinicName: activeClinic?.nombreVeterinaria || activeClinic?.nombreMedico || currentUser?.nombre || '',
        clinicCity: activeClinic?.recoleccion?.ciudad || activeClinic?.ciudad || '',
        clinicAddress: activeClinic?.recoleccion?.direccion || activeClinic?.recoleccion?.direccionFisica || activeClinic?.sedes?.[0]?.direccionFisica || activeClinic?.sedes?.[0]?.direccion || '',
        clinicPhone: activeClinic?.directorMedico?.telefono || activeClinic?.administrativa?.telefonoPagos || currentUser?.telefono || '',
        clinicEmail: activeClinic?.correos?.resultados || activeClinic?.correos?.facturacion || currentUser?.email || '',
        clinic: activeClinic,
      };

      const newOrder = await patientApi.requestExam(id, enrichedExamData);
      showToast(`Orden ${newOrder.id || newOrder.examCode} generada con éxito.`);
      await loadPatients(activeNit, activeId);
      await loadInitialStats();
      return newOrder;
    } catch (err) {
      showAestheticAlert({ title: 'Error al Solicitar Examen', message: err.message || 'Error solicitando examen', type: 'danger' });
      throw err;
    }
  };

  // Obtener etiqueta de navegación / breadcrumb según el módulo actual
  const getModuleBreadcrumb = () => {
    switch (activeModule) {
      case 'nuevo-examen':
        return { section: 'Diagnóstico', title: 'Módulo de Nuevo Examen qPCR', icon: '✨' };
      case 'seguimiento':
        return { section: 'Logística', title: 'Seguimiento de Órdenes & Muestras', icon: '🚚' };
      case 'resultados':
        return { section: 'Laboratorio', title: 'Resultados Diagnósticos', icon: '🔬' };
      case 'catalogo':
        return { section: 'Base de Datos', title: 'Catálogo de Perfiles qPCR', icon: '📖' };
      case 'catalogo-clinicas':
        return { section: 'Portafolio Clínico', title: 'Catálogo de Clínicas & Pruebas Diagnósticas', icon: '🏥' };
      case 'evolucion-temporal':
        return { section: 'Analíticas', title: 'Evolución Temporal & Analíticas Longitudinales', icon: '📈' };
      case 'perfil-veterinaria':
        return { section: 'Administración', title: 'Perfil de Veterinaria & Médicos', icon: '🏥' };
      case 'equipo-permisos':
        return { section: 'Administración', title: 'Gestión de Equipo & Permisos Médicos', icon: '🛡️' };
      case 'soporte':
        return { section: 'Atención & Ayuda', title: 'Centro de Ayuda y Soporte', icon: '🎧' };
      case 'pacientes':
      default:
        return { section: 'Clínica', title: 'Módulo de Pacientes & Admisiones', icon: '🐾' };
    }
  };

  const breadcrumb = getModuleBreadcrumb();

  return (
    <div className="min-h-screen bg-[#f7f5fd] text-slate-800 lg:flex font-body">
      {/* Toast flotante de notificación siempre sobrepuesto sobre cualquier ficha o modal */}
      {toastMessage && (
        <div className="fixed top-4 sm:top-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] sm:w-auto max-w-lg lg:max-w-none z-[9999999] bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white px-6 py-3.5 rounded-2xl shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-3 border-2 border-emerald-500/80 shadow-emerald-500/30 animate-in fade-in slide-in-from-top-4 duration-200 pointer-events-auto">
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-black border border-emerald-500/40 shrink-0">
            ✓
          </span>
          <span className="text-emerald-100 font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* 0. BARRA SUPERIOR (celular / tablet): abre el panel lateral */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center gap-3 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] bg-[#eceff4] border-b border-slate-300/80 shadow-xs">
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Abrir menú"
          aria-expanded={isMobileMenuOpen}
          className="relative w-10 h-10 flex items-center justify-center rounded-xl text-[#2B017C] hover:bg-white/70 cursor-pointer"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          {labResults.newCount > 0 && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#e11d48] ring-2 ring-[#eceff4]" aria-label="Hay resultados nuevos" />
          )}
        </button>
        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#6F2BCC] to-[#01FADA] text-white flex items-center justify-center text-base shrink-0 border border-white/40">🧬</div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-[#6F2BCC] leading-none truncate">{breadcrumb.section}</div>
          <div className="text-sm font-extrabold text-[#2B017C] truncate mt-0.5">{breadcrumb.icon} {breadcrumb.title}</div>
        </div>
      </header>

      {/* Fondo oscuro del menú deslizable */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} aria-hidden="true" />
      )}

      {/* 1. PANEL LATERAL ADMINISTRATIVO A LA IZQUIERDA */}
      <BarraLateralAdmin
        currentUser={currentUser}
        activeModule={activeModule}
        activeClinic={activeClinic}
        onSelectModule={(mod) => {
          setIsMobileMenuOpen(false);
          if (mod === 'nuevo-examen') {
            handleOpenExamModule(null);
          } else {
            guardExamLeave(() => {
              setActiveModule(mod);
              setExamModulePatient(null);
              setExamModuleDraft(null);
              setTemporalEvolutionPatient(null);
            });
          }
        }}
        onOpenNewPatientWizard={can(currentUser, 'crear_pacientes') ? () => { setIsMobileMenuOpen(false); setShowNewPatientWizard(true); } : undefined}
        onOpenNewExam={() => { setIsMobileMenuOpen(false); handleOpenExamModule(null); }}
        stats={stats}
        patientCount={patients.length}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isDesktop={isDesktop}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onLogout={() => guardExamLeave(onLogout)}
        newResultsCount={labResults.newCount}
      />

      {/* 2. CONTENEDOR PRINCIPAL DERECHO */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* CONTENIDO DEL MÓDULO SELECCIONADO DESDE EL PANEL IZQUIERDO */}
        <main className="flex-1 px-3 py-4 sm:p-6 lg:p-8">
          {/* Módulo deshabilitado por el administrador de la plataforma */}
          {activeClinic?.adminControl?.modulosHabilitados?.[activeModule] === false && (
            <div className="max-w-2xl mx-auto mt-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 shadow-sm">
              <div className="text-4xl mb-3">🔒</div>
              <h2 className="text-xl font-extrabold text-[#2B017C] dark:text-white">Módulo no habilitado</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                Este módulo no está habilitado para tu cuenta. Comunícate con On Site Diagnostic si necesitas acceso.
              </p>
            </div>
          )}
          {/* Módulo que el rol del médico no tiene habilitado */}
          {activeClinic?.adminControl?.modulosHabilitados?.[activeModule] !== false && !canOpenModule(currentUser, activeModule) && (
            <div className="max-w-2xl mx-auto mt-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 shadow-sm">
              <div className="text-4xl mb-3">🔒</div>
              <h2 className="text-xl font-extrabold text-[#2B017C] dark:text-white">Sin permiso para este módulo</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                Tu rol en la veterinaria no incluye este módulo. Si lo necesitas, pídeselo al administrador de tu veterinaria.
              </p>
            </div>
          )}
          {activeClinic?.adminControl?.modulosHabilitados?.[activeModule] !== false && canOpenModule(currentUser, activeModule) && (<>
          {/* MÓDULO 1: PACIENTES */}
          {activeModule === 'pacientes' && (
            <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6 animate-in fade-in duration-150">
              {/* Encabezado: Título y Botones de Acción */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#2B017C] tracking-tight">
                    Pacientes
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                    {todayLabel}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 sm:flex-wrap">
                  {/* Botón: QR para que el tutor se pre-registre sin iniciar sesión */}
                  {can(currentUser, 'crear_pacientes') && (
                  <button
                    onClick={() => setShowIntakeQr(true)}
                    title="QR y enlace para que el tutor registre sus datos y los de su mascota antes de la cita"
                    className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white lg:bg-transparent text-slate-700 hover:bg-slate-100 font-bold text-[13px] sm:text-sm transition-all shadow-2xs cursor-pointer min-w-0"
                  >
                    <span className="text-base">📲</span> <span className="truncate">QR<span className="hidden sm:inline"> de pre-registro</span><span className="sm:hidden"> pre-registro</span></span>
                  </button>
                  )}

                  {/* Botón: + Registrar nuevo paciente (Wizard) */}
                  {can(currentUser, 'crear_pacientes') && (
                  <button
                    onClick={() => setShowNewPatientWizard(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border-2 border-[#6F2BCC] bg-white lg:bg-transparent text-[#6F2BCC] hover:bg-[#6F2BCC]/10 font-bold text-[13px] sm:text-sm transition-all shadow-2xs cursor-pointer min-w-0"
                  >
                    <span className="text-base font-bold">+</span> <span className="truncate"><span className="hidden sm:inline">Registrar nuevo paciente</span><span className="sm:hidden">Nuevo paciente</span></span>
                  </button>
                  )}

                  {/* Botón: + Solicitar nuevo examen */}
                  {can(currentUser, ...EXAM_PERMISSIONS) && (
                  <button
                    onClick={() => handleOpenExamModule(null)}
                    className="col-span-2 order-first sm:order-none inline-flex items-center justify-center gap-1.5 px-4 py-3 sm:py-2.5 rounded-xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white font-bold text-sm transition-all shadow-md shadow-[#6F2BCC]/30 border border-[#01FADA]/30 cursor-pointer"
                  >
                    <span className="text-base font-bold">+</span> Solicitar nuevo examen
                  </button>
                  )}
                </div>
              </div>

              {/* 4 Mini Dashboards */}
              <TarjetasEstadisticas stats={stats} />

              {/* Listado de Pacientes con Filtros y Tabla */}
              <TablaPacientes
                patients={patients}
                filters={filters}
                filterOptions={filterOptions}
                sedesList={activeClinic?.sedes || []}
                onFilterChange={handleFilterChange}
                onSelectPatient={(p) => setSelectedPatient(p)}
                onRequestExam={(p) => handleOpenExamModule(p)}
              />
            </div>
          )}

          {/* MÓDULO 2: NUEVO EXAMEN (qPCR WIZARD MODULE) */}
          {activeModule === 'nuevo-examen' && (
            <ModuloNuevoExamen
              key={examModuleKey}
              initialDraft={examModuleDraft}
              draftControlRef={examDraftControlRef}
              patient={examModulePatient}
              currentUser={currentUser}
              activeClinic={activeClinic}
              initialExamType={examModuleType}
              initialRequestCategory={examModuleCategory}
              initialClinicalExam={examModuleInitialExam}
              patients={patients.filter((p) => p.status !== 'fallecido')}
              onClose={handleCloseExamModule}
              onNavigateToTracking={handleNavigateToTracking}
              onRequest={async (patientId, examData) => {
                return await handleRequestExam(patientId, examData);
              }}
            />
          )}

          {/* MÓDULO 3: SEGUIMIENTO DE ÓRDENES */}
          {activeModule === 'seguimiento' && (
            <VistaSeguimientoOrdenes
              patients={patients}
              onNavigateToNewExam={() => handleOpenExamModule(null, 'nuevo')}
              onSelectPatient={(p) => setSelectedPatient(p)}
              onRefreshStatuses={handleManualSyncStatuses}
              currentUser={currentUser}
              onPatientChanged={async (_updated, message) => {
                if (message) showToast(message);
                await loadPatients();
              }}
              isRefreshingStatuses={isSyncingStatuses}
              lastUpdatedAt={lastPatientsSync}
              refreshError={patientsSyncError}
            />
          )}

          {/* MÓDULO 4: RESULTADOS DIAGNÓSTICOS qPCR & CLÍNICAS */}
          {activeModule === 'resultados' && (
            <VistaResultados
              patients={patients}
              currentUser={currentUser}
              onSelectPatient={(p) => setSelectedPatient(p)}
              onNavigateToNewExam={(p, type) => handleOpenExamModule(p || null, type || 'nuevo')}
              labResults={labResults}
            />
          )}

          {/* MÓDULO 5: CATÁLOGO DE AGENTES & PANELES qPCR */}
          {activeModule === 'catalogo' && (
            <VistaCatalogoQpcr
              onNavigateToRequestExam={(profile) => handleOpenExamModule(null, 'nuevo', 'qpcr', profile)}
            />
          )}

          {/* MÓDULO 5B: CATÁLOGO CLÍNICAS (Portafolio Diagnóstico Clínico 2026) */}
          {activeModule === 'catalogo-clinicas' && (
            <VistaCatalogoClinico
              patients={patients}
              onNavigateToRequestExam={(exam) => handleOpenExamModule(null, 'nuevo', 'clinicas', exam)}
            />
          )}

          {/* MÓDULO 6: EVOLUCIÓN TEMPORAL & ANALÍTICAS LONGITUDINALES */}
          {activeModule === 'evolucion-temporal' && (
            <VistaEvolucionTemporal
              patients={patients}
              initialPatient={temporalEvolutionPatient}
              onSelectPatient={(p) => setSelectedPatient(p)}
              onNavigateToNewExam={(p, type) => handleOpenExamModule(p || null, type || 'control')}
            />
          )}

          {/* MÓDULO 7: AYUDA Y SOPORTE (FIGMA) */}
          {activeModule === 'soporte' && (
            <VistaSoporte />
          )}

          {/* MÓDULO 8: GESTIÓN INTEGRAL DE CLÍNICA, SEDES & EQUIPO */}
          {(activeModule === 'clinica-equipo' || activeModule === 'perfil-veterinaria' || activeModule === 'equipo-permisos') && (
            <VistaGestionClinicaUnificada
              currentUser={currentUser}
              activeClinic={activeClinic}
              onNotify={showToast}
            />
          )}
          </>)}
        </main>
      </div>

      {/* Modal Ficha Clínica Completa del Paciente */}
      {selectedPatient && (
        <ModalFichaPaciente
          patient={selectedPatient}
          currentUser={currentUser}
          activeClinic={activeClinic}
          onClose={() => setSelectedPatient(null)}
          onUpdatePatient={handleUpdatePatient}
          onRequestExam={handleRequestExam}
          onPatientChanged={handlePatientChanged}
          onNavigateToExamModule={(p, type, draft = null) => handleOpenExamModule(p, type || 'nuevo', null, null, draft)}
          onNavigateToTemporalEvolution={(p) => guardExamLeave(() => {
            setTemporalEvolutionPatient(p);
            setSelectedPatient(null);
            setActiveModule('evolucion-temporal');
          })}
        />
      )}

      {/* Modal Wizard de Registro de Paciente */}
      {showNewPatientWizard && (
        <ModalRegistroPaciente
          activeClinic={activeClinic}
          currentUser={currentUser}
          onClose={() => setShowNewPatientWizard(false)}
          onCreated={handleCreatePatient}
        />
      )}

      {/* QR / enlace de pre-registro de tutores */}
      {showIntakeQr && (
        <ModalQrPreRegistro activeClinic={activeClinic} onClose={() => setShowIntakeQr(false)} />
      )}

      {/* Modal Fallback Directo si se requiere abrir como modal */}
      {showGeneralExamModal && (
        <ModalSolicitudExamen
          isModal={true}
          currentUser={currentUser}
          patients={patients.filter((p) => p.status !== 'fallecido')}
          onClose={() => setShowGeneralExamModal(false)}
          onRequest={async (patientId, examData) => {
            return await handleRequestExam(patientId, examData);
          }}
        />
      )}
    </div>
  );
}
