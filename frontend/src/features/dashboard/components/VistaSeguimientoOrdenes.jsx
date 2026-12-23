import React, { useState, useMemo } from 'react';
import SeguimientoEnvio from './SeguimientoEnvio.jsx';
import BotonDetalleOrden from './DetalleOrdenSolicitud.jsx';
import PanelMuestrasFaltantes from './PanelMuestrasFaltantes.jsx';

export default function VistaSeguimientoOrdenes({
  patients = [],
  currentUser = null,
  onPatientChanged,
  onNavigateToNewExam,
  onSelectPatient,
  onRefreshStatuses,
  isRefreshingStatuses = false,
  lastUpdatedAt = null,
  refreshError = '',
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', '0', '1', '2', '3', '4'
  const [datePreset, setDatePreset] = useState('all'); // 'all', 'today', '7days', '30days', 'custom'
  const [dateFilter, setDateFilter] = useState(''); // 'YYYY-MM-DD'

  // Helper para parsear fechas y horas de órdenes en diversos formatos (incluyendo código SOL-YYYYMMDD-HHMMSS)
  const parseOrderDate = (dateStr, orderId = '') => {
    const solMatch = String(orderId || '').match(/^SOL-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
    if (dateStr && typeof dateStr === 'string') {
      const trimmed = dateStr.trim();
      const lower = trimmed.toLowerCase();
      if (lower === 'hoy' || lower === 'reciente' || lower.startsWith('hoy -')) {
        if (solMatch) {
          const d = new Date(
            Number(solMatch[1]),
            Number(solMatch[2]) - 1,
            Number(solMatch[3]),
            Number(solMatch[4]),
            Number(solMatch[5]),
            Number(solMatch[6])
          );
          if (!isNaN(d.getTime())) return d;
        }
        return new Date();
      }
      // Formato ISO o YYYY-MM-DD (con hora opcional)
      if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        const d = new Date(trimmed);
        if (!isNaN(d.getTime())) return d;
      }
      // Formato DD/MM/YYYY [ - HH:MM [AM/PM]]
      const matchDmy = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[^\d]*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i);
      if (matchDmy) {
        const day = parseInt(matchDmy[1], 10);
        const month = parseInt(matchDmy[2], 10) - 1;
        const year = parseInt(matchDmy[3], 10);
        let hour = matchDmy[4] ? parseInt(matchDmy[4], 10) : 0;
        const minute = matchDmy[5] ? parseInt(matchDmy[5], 10) : 0;
        const second = matchDmy[6] ? parseInt(matchDmy[6], 10) : 0;
        const ampm = matchDmy[7]?.toLowerCase();
        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;
        const d = new Date(year, month, day, hour, minute, second);
        if (!isNaN(d.getTime())) return d;
      }
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) return d;
    }
    if (solMatch) {
      const d = new Date(
        Number(solMatch[1]),
        Number(solMatch[2]) - 1,
        Number(solMatch[3]),
        Number(solMatch[4]),
        Number(solMatch[5]),
        Number(solMatch[6])
      );
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  };

  const getOrderTimestamp = (order) => {
    if (!order) return 0;
    const solMatch = String(order.solicitudCodigo || order.id || order.examCode || '').match(
      /^SOL-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/
    );
    if (solMatch) {
      const d = new Date(
        Number(solMatch[1]),
        Number(solMatch[2]) - 1,
        Number(solMatch[3]),
        Number(solMatch[4]),
        Number(solMatch[5]),
        Number(solMatch[6])
      );
      if (!isNaN(d.getTime())) return d.getTime();
    }
    const parsed = parseOrderDate(order.requestedAt || order.date || order.steps?.[0]?.date, order.id);
    return parsed ? parsed.getTime() : 0;
  };

  // Extraer todas las órdenes activas y procesadas de los pacientes
  const allOrders = useMemo(() => {
    const list = [];
    patients.forEach((patient) => {
      if (patient.activeExamOrder) {
        list.push({
          order: patient.activeExamOrder,
          patient,
          isRecent: true,
        });
      }
      const resolveHistoricalStep = (rawStatus) => {
        const s = String(rawStatus || '').trim().toLowerCase();
        if (s.includes('cancel')) return { step: 0, isCancelled: true, visible: 'Cancelada' };
        if (s.includes('emitido') || s.includes('enviado') || s.includes('complet')) {
          return { step: 3, isCancelled: false, visible: 'Resultado enviado' };
        }
        if (s.includes('análisis') || s.includes('analisis') || s.includes('proceso')) {
          return { step: 2, isCancelled: false, visible: 'En análisis qPCR' };
        }
        if (s.includes('parcial')) return { step: 1, isCancelled: false, visible: 'Parcial' };
        if (s.includes('recib')) return { step: 1, isCancelled: false, visible: 'Muestra recibida' };
        return { step: 0, isCancelled: false, visible: rawStatus || 'Solicitud creada' };
      };

      if (patient.qpcrExams && Array.isArray(patient.qpcrExams)) {
        patient.qpcrExams.forEach((exam) => {
          // Si no es la misma orden activa
          if (!patient.activeExamOrder || patient.activeExamOrder.id !== exam.id) {
            const st = resolveHistoricalStep(exam.status);
            const isPartial = st.visible.toLowerCase() === 'parcial';
            list.push({
              order: {
                id: exam.id || exam.examCode || 'ORD-2026-HIST',
                solicitudCodigo: exam.orderId || exam.id || null,
                requestCategory: 'qpcr',
                requestedBy: exam.requestedBy || exam.doctor || '',
                missingSampleRequests: exam.missingSampleRequests || [],
                testName: exam.testName || exam.name || 'Panel qPCR Diagnóstico',
                category: 'Biología Molecular Cuantitativa (qPCR)',
                sampleType: exam.sampleType || 'Hisopado / Muestra biológica',
                priority: 'Normal',
                requestedAt: exam.requestedAt || exam.date || 'Reciente',
                currentStep: st.step,
                isCancelled: st.isCancelled,
                keaVisibleStatus: st.visible,
                steps: [
                  { label: 'Solicitud creada', desc: 'Orden médica generada', date: exam.requestedAt || exam.date || 'Reciente', completed: !st.isCancelled && st.step >= 0 },
                  { label: 'Muestra recibida', partial: isPartial ? 'current' : undefined, desc: isPartial ? 'Llegó parte de la muestra; el laboratorio espera el resto' : 'Recepción y código de barras en laboratorio', date: st.step >= 1 ? (exam.receivedAt && !/pendiente/i.test(exam.receivedAt) ? exam.receivedAt : 'Confirmado') : 'Pendiente', completed: !st.isCancelled && st.step >= 1 },
                  { label: 'En análisis qPCR', desc: 'Extracción de ácidos nucleicos y amplificación', date: st.step >= 2 ? 'En progreso' : 'Pendiente', completed: !st.isCancelled && st.step >= 2 },
                  { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: st.step >= 3 ? 'Completado' : 'Pendiente', completed: !st.isCancelled && st.step >= 3 },
                ],
                targets: exam.targets || 'Agentes específicos analizados',
              },
              patient,
              isRecent: false,
            });
          }
        });
      }

      // 3. Exámenes clínicos completados en historial
      if (patient.clinicalExams && Array.isArray(patient.clinicalExams)) {
        patient.clinicalExams.forEach((exam) => {
          if (!patient.activeExamOrder || patient.activeExamOrder.id !== exam.id) {
            const examId = exam.id || exam.examCode || 'CLN-2026-HIST';
            const alreadyInList = list.some((item) => item.order.id === examId);
            if (!alreadyInList) {
              list.push({
                order: {
                  id: examId,
                  testName: exam.testName || exam.name || 'Prueba Clínica de Laboratorio',
                  category: 'Portafolio Clínico de Laboratorio',
                  sampleType: exam.sampleType || 'Muestra biológica de laboratorio clínico',
                  priority: 'Normal',
                  requestedAt: exam.requestedAt || exam.date || 'Reciente',
                  currentStep: 4,
                  steps: [
                    { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: exam.requestedAt || exam.date, completed: true },
                    { label: 'Muestra recibida', desc: 'Ingreso al laboratorio clínico', date: 'Completado', completed: true },
                    { label: 'En análisis clínico', desc: 'Procesamiento en analizador', date: 'Completado', completed: true },
                    { label: 'Validación médica', desc: 'Validado por bacteriólogo', date: 'Completado', completed: true },
                    { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: exam.receivedAt || exam.date, completed: true },
                  ],
                  targets: exam.targets || 'Parámetros analíticos',
                },
                patient,
                isRecent: false,
              });
            }
          }
        });
      }

      // 4. Exámenes de microbiota completados en historial
      if (patient.microbiotaExams && Array.isArray(patient.microbiotaExams)) {
        patient.microbiotaExams.forEach((exam) => {
          if (!patient.activeExamOrder || patient.activeExamOrder.id !== exam.id) {
            const examId = exam.id || exam.examCode || 'MIC-2026-HIST';
            const alreadyInList = list.some((item) => item.order.id === examId);
            if (!alreadyInList) {
              list.push({
                order: {
                  id: examId,
                  testName: exam.testName || exam.name || 'Microbiota Gastrointestinal 16S',
                  category: 'Microbiota Gastrointestinal (16S rRNA NGS)',
                  sampleType: exam.sampleType || 'Muestra fecal en tubo estabilizador',
                  priority: 'Normal',
                  requestedAt: exam.requestedAt || exam.date || 'Reciente',
                  currentStep: 4,
                  steps: [
                    { label: 'Solicitud creada', desc: 'Orden médica generada en clínica', date: exam.requestedAt || exam.date, completed: true },
                    { label: 'Muestra recibida', desc: 'Ingreso al laboratorio', date: 'Completado', completed: true },
                    { label: 'En secuenciación NGS', desc: 'Extracción metagenómica y secuenciación', date: 'Completado', completed: true },
                    { label: 'Bioinformática médica', desc: 'Perfil taxonómico y cálculo índice de disbiosis', date: 'Completado', completed: true },
                    { label: 'Resultado enviado', desc: 'Informe emitido a clínica', date: exam.receivedAt || exam.date, completed: true },
                  ],
                  targets: exam.targets || 'Perfil taxonómico bacteriano',
                },
                patient,
                isRecent: false,
              });
            }
          }
        });
      }
    });
    list.sort((a, b) => getOrderTimestamp(b.order) - getOrderTimestamp(a.order));
    return list;
  }, [patients]);

  const filteredOrders = useMemo(() => {
    return allOrders.filter(({ order, patient }) => {
      // 1. Filtro por término de búsqueda
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const pName = `${patient.name} ${patient.lastName || ''}`.toLowerCase();
        const pId = (patient.id || '').toLowerCase();
        const oId = (order.id || '').toLowerCase();
        const oName = (order.testName || '').toLowerCase();
        const matchesTerm = pName.includes(term) || pId.includes(term) || oId.includes(term) || oName.includes(term);
        if (!matchesTerm) return false;
      }

      // 2. Filtro por estado visible de la muestra
      if (statusFilter !== 'all') {
        const currentStepIdx = typeof order.currentStep === 'number' ? order.currentStep : 0;
        const stepLabel = order.steps?.[currentStepIdx]?.label || 'Resultado enviado';
        const effectiveStatus = String(
          order.isCancelled ? 'Cancelada' : (order.keaVisibleStatus || stepLabel)
        ).trim().toLowerCase();
        if (effectiveStatus !== statusFilter.toLowerCase()) return false;
      }

      // 3. Filtro por fecha de la orden
      if (datePreset !== 'all' || dateFilter) {
        const orderDate = parseOrderDate(order.requestedAt || order.date || order.steps?.[0]?.date, order.id);
        if (orderDate) {
          const now = new Date();

          if (dateFilter) {
            // Fecha específica seleccionada
            const [fYear, fMonth, fDay] = dateFilter.split('-').map(Number);
            const isMatch =
              orderDate.getFullYear() === fYear &&
              orderDate.getMonth() + 1 === fMonth &&
              orderDate.getDate() === fDay;
            if (!isMatch) return false;
          } else if (datePreset === 'today') {
            const isSameDay =
              orderDate.getDate() === now.getDate() &&
              orderDate.getMonth() === now.getMonth() &&
              orderDate.getFullYear() === now.getFullYear();
            if (!isSameDay) return false;
          } else if (datePreset === '7days') {
            const diffDays = (now - orderDate) / (1000 * 60 * 60 * 24);
            if (diffDays < -1 || diffDays > 7.5) return false;
          } else if (datePreset === '30days') {
            const diffDays = (now - orderDate) / (1000 * 60 * 60 * 24);
            if (diffDays < -1 || diffDays > 30.5) return false;
          }
        }
      }

      return true;
    });
  }, [allOrders, searchTerm, statusFilter, datePreset, dateFilter]);

  const hasActiveFilters = Boolean(searchTerm.trim() || statusFilter !== 'all' || datePreset !== 'all' || dateFilter);

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setDatePreset('all');
    setDateFilter('');
  };

  const SAMPLE_STATUS_OPTIONS = [
    { value: 'all', label: 'Todos los estados', icon: '🌐' },
    { value: 'Solicitud creada', label: 'Solicitud creada', icon: '📋' },
    { value: 'Muestra recibida', label: 'Muestra recibida', icon: '📦' },
    { value: 'Parcial', label: 'Parcial', icon: '⏳' },
    { value: 'En análisis qPCR', label: 'En análisis qPCR', icon: '🧬' },
    { value: 'Resultado enviado', label: 'Resultado enviado', icon: '✅' },
    { value: 'Cancelada', label: 'Cancelada', icon: '🚫' },
  ];

  return (
    <div className="max-w-6xl mx-auto sm:px-6 py-1 sm:py-6 space-y-4 sm:space-y-6 animate-in fade-in duration-200">
      {/* Encabezado del Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-sky-100 text-[#6F2BCC]">
              MÓDULO DE TRAZABILIDAD
            </span>
            <span className="text-xs text-slate-400 font-medium">· Laboratorio en tiempo real</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Seguimiento de Órdenes qPCR
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Monitoreo en vivo de logística, recolección de muestras y amplificación en termociclador.
          </p>
          {(lastUpdatedAt || refreshError) && (
            <p className={`text-[11px] mt-1 font-medium ${refreshError ? 'text-amber-700' : 'text-slate-400'}`}>
              {refreshError
                ? `⚠️ ${refreshError} Se muestran los estados de las ${lastUpdatedAt ? lastUpdatedAt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) : 'última consulta'}.`
                : `Actualizado a las ${lastUpdatedAt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })} · se actualiza solo cada 30 segundos`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:self-auto [&>button]:justify-center">
          {onRefreshStatuses && (
            <button
              type="button"
              onClick={onRefreshStatuses}
              disabled={isRefreshingStatuses}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <span>{isRefreshingStatuses ? '⏳' : '🔄'}</span>
              {isRefreshingStatuses ? 'Sincronizando...' : 'Actualizar estados'}
            </button>
          )}
          <button
            onClick={onNavigateToNewExam}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6F2BCC] hover:bg-[#581ea3] text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
          >
            <span>✨</span> Solicitar nuevo examen
          </button>
        </div>
      </div>

      {/* Panel Integral de Búsqueda y Filtros de Estado y Fecha con Espaciado Generoso y Elegante */}
      <div className="bg-white rounded-3xl p-4 sm:p-7 border border-slate-200/90 shadow-sm space-y-4 sm:space-y-5">
        {/* Fila 1: Barra de Búsqueda Principal con Contador y Limpiador */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex-1 min-w-0 flex items-center gap-3 px-3 sm:px-4 py-3 bg-slate-50 rounded-2xl border border-slate-200 focus-within:border-[#6F2BCC] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#6F2BCC]/20 transition-all">
            <span className="text-slate-400 text-base">🔍</span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por código de orden (ej. ORD-2026-...) o nombre del paciente..."
              className="w-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none font-medium bg-transparent"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-xs text-slate-400 hover:text-slate-600 font-bold px-2 py-1 rounded-lg hover:bg-slate-200/60 transition-colors"
                title="Limpiar búsqueda"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 md:self-auto">
            <span className="px-3.5 py-2 rounded-xl bg-purple-50 text-[#6F2BCC] font-bold text-xs border border-purple-200 shadow-2xs">
              Mostrando {filteredOrders.length} de {allOrders.length} órdenes
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
                title="Restablecer todos los filtros"
              >
                <span>✕</span> Limpiar Filtros
              </button>
            )}
          </div>
        </div>

        {/* Fila 2: Filtro por Estado de la Muestra (Fila Completa, Sin Apreturas) */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <span>🧬</span> Filtrar por Estado de la Muestra:
            </label>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-[11px] text-[#6F2BCC] font-bold hover:underline cursor-pointer"
              >
                Ver todos los estados
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 sm:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SAMPLE_STATUS_OPTIONS.map((opt) => {
              const isActive = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? 'bg-[#2B017C] text-white shadow-md shadow-[#2B017C]/20 scale-[1.02]'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className="text-sm">{opt.icon}</span>
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fila 3: Filtro por Fecha de la Orden (Fila Completa con Presets y Date Picker) */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <span>📅</span> Filtrar por Fecha de la Orden:
          </label>

          <div className="flex flex-wrap items-center gap-3">
            {/* Presets de rango temporal */}
            <div className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs shrink-0 gap-1">
              <button
                type="button"
                onClick={() => {
                  setDatePreset('all');
                  setDateFilter('');
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  datePreset === 'all' && !dateFilter
                    ? 'bg-white text-[#2B017C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas las fechas
              </button>
              <button
                type="button"
                onClick={() => {
                  setDatePreset('today');
                  setDateFilter('');
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  datePreset === 'today'
                    ? 'bg-white text-[#2B017C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => {
                  setDatePreset('7days');
                  setDateFilter('');
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  datePreset === '7days'
                    ? 'bg-white text-[#2B017C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Últimos 7 días
              </button>
              <button
                type="button"
                onClick={() => {
                  setDatePreset('30days');
                  setDateFilter('');
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  datePreset === '30days'
                    ? 'bg-white text-[#2B017C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Últimos 30 días
              </button>
            </div>

            <span className="text-xs text-slate-400 font-semibold hidden sm:inline">o fecha específica:</span>

            {/* Input Date Picker Específico */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setDatePreset('custom');
                }}
                className="flex-1 sm:flex-none min-w-0 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#6F2BCC] focus:bg-white outline-none cursor-pointer"
                title="Seleccionar fecha exacta en calendario"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter('');
                    setDatePreset('all');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-700 font-bold px-1.5 py-1 rounded hover:bg-slate-100"
                  title="Quitar fecha específica"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lista de órdenes con SeguimientoEnvio */}
      {filteredOrders.length > 0 ? (
        <div className="space-y-5">
          {filteredOrders.map(({ order, patient }, idx) => (
            <div
              key={`${order.id}-${idx}`}
              className="bg-white rounded-3xl border border-slate-200/80 p-3 sm:p-6 shadow-sm space-y-4 hover:border-sky-300 transition-colors"
            >
              {/* Encabezado de la tarjeta con datos del paciente */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-xl shrink-0">
                    {patient.avatar || (patient.species?.toLowerCase().includes('felin') ? '🐱' : '🐶')}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-base font-extrabold text-slate-900 break-words">
                        {patient.name} {patient.lastName || ''}
                      </h3>
                      <span className="text-xs font-mono font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-100">
                        {patient.id}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {patient.species} · {patient.breed} · Tutor: {patient.owner?.name || 'No registrado'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center">
                  <BotonDetalleOrden order={order} patientName={` `.trim()} />
                  <button
                    onClick={() => onSelectPatient(patient)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 text-slate-700 font-bold text-xs transition-all cursor-pointer hover:bg-slate-50"
                  >
                    Ver ficha completa →
                  </button>
                </div>
              </div>

              {/* Componente SeguimientoEnvio para esta orden */}
              <SeguimientoEnvio order={order} />
              {/* Recepción parcial: pedir la recolección de las muestras que faltan */}
              <PanelMuestrasFaltantes patient={patient} order={order} currentUser={currentUser} onChanged={onPatientChanged} />
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-12 text-center shadow-2xs space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-sky-50 text-[#6F2BCC] flex items-center justify-center text-3xl mx-auto shadow-inner">
            🧪
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-extrabold text-slate-900">
              {hasActiveFilters ? 'No se encontraron órdenes con los filtros seleccionados' : 'No hay órdenes de examen activas actualmente'}
            </h3>
            <p className="text-xs text-slate-500">
              {hasActiveFilters
                ? 'Prueba modificando la búsqueda, seleccionando otro estado de la muestra o ampliando el rango de fecha.'
                : 'Cuando solicites un examen qPCR, podrás rastrear la muestra y sus resultados en vivo aquí.'}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
            >
              <span>🔄</span> Restablecer todos los filtros
            </button>
          ) : (
            <button
              onClick={onNavigateToNewExam}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6F2BCC] hover:bg-[#581ea3] text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
            >
              <span>✨</span> Solicitar nuevo examen ahora
            </button>
          )}
        </div>
      )}
    </div>
  );
}
