import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ModalDetalleSolicitud } from './PanelBorradoresExamen.jsx';

const CATEGORY_LABELS = {
  clinicas: 'Clínicas (laboratorio clínico)',
  qpcr: 'Biología molecular qPCR',
  microbiota: 'Microbiota gastrointestinal',
};

const asText = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return String(v.name || v.nombre || v.title || v.label || '').trim();
  return String(v).trim();
};
const asList = (v) => {
  if (Array.isArray(v)) return Array.from(new Set(v.map(asText).filter(Boolean)));
  if (typeof v === 'string') return v.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
};
const realValue = (v) => {
  const s = asText(v);
  return s && !/^no registrad/i.test(s) && s.toUpperCase() !== 'N/A' && s !== 'Pendiente' ? s : '';
};
const section = (title, items) => {
  const list = items.filter((it) => (Array.isArray(it.value) ? it.value.length > 0 : Boolean(it.value)));
  return list.length ? { title, items: list } : null;
};

/**
 * Secciones del detalle de una orden enviada. Las órdenes nuevas guardan el resumen exacto de lo
 * escogido (requestDetail); a las anteriores se les arma con los datos que trae la orden.
 */
export function orderDetailSections(order) {
  if (!order) return [];
  const category = order.requestCategory || order.category;
  const head = section('Orden', [
    { label: 'Código', value: asText(order.examCode || order.id || order.orderId) },
    { label: 'Examen', value: asText(order.testName) },
    { label: 'Tipo', value: CATEGORY_LABELS[category] || asText(order.category) },
    { label: 'Solicitud', value: order.examType === 'control' ? `Control${order.previousExamCode ? ` de ${order.previousExamCode}` : ''}` : '' },
    { label: 'Fecha de solicitud', value: asText(order.requestedAt || order.date) },
    { label: 'Solicitado por', value: asText(order.requestedBy || order.doctor) },
    { label: 'Estado', value: order.isCancelled ? 'Cancelada' : asText(order.keaVisibleStatus || order.status) },
  ]);

  const stored = order.requestDetail?.summary;
  if (Array.isArray(stored) && stored.length) return [head, ...stored].filter(Boolean);

  const vs = order.vitalSigns || {};
  const profileAgents = (order.profiles || []).flatMap((p) => [
    ...(p.agents || []), ...(p.customAgents || []), ...(p.extraAgents || []),
  ]);
  const agents = asList(profileAgents.length ? profileAgents : (order.agents || []));
  return [
    head,
    section('Ingreso', [
      { label: 'Tipo de consulta', value: asText(order.consultationType) },
      { label: 'Estado general', value: asText(order.generalCondition) },
      { label: 'Peso', value: realValue(order.weight) },
      { label: 'Temperatura', value: realValue(vs.temperature) ? `${realValue(vs.temperature)} °C` : '' },
      { label: 'Frecuencia cardiaca', value: realValue(vs.heartRate) ? `${realValue(vs.heartRate)} lpm` : '' },
      { label: 'Frecuencia respiratoria', value: realValue(vs.respiratoryRate) ? `${realValue(vs.respiratoryRate)} rpm` : '' },
      { label: 'Mucosas', value: realValue(vs.mucosa) },
      { label: 'TLLC', value: realValue(vs.capillaryRefillTime) ? `${realValue(vs.capillaryRefillTime)} s` : '' },
    ]),
    section('Evaluación clínica', [
      { label: 'Síndromes', value: asList(order.syndromes) },
      { label: 'Signos y hallazgos', value: asList(order.findings) },
    ]),
    section(category === 'clinicas' ? 'Pruebas solicitadas' : 'Perfiles y agentes', [
      { label: 'Perfiles', value: asList((order.profiles || []).map((p) => p.title)) },
      { label: category === 'clinicas' ? 'Pruebas' : 'Agentes', value: agents.length ? agents : asList(order.targets) },
    ]),
    section('Muestra', [
      { label: 'Tipo de muestra', value: asText(order.sampleType) },
      { label: 'Fecha de toma', value: [asText(order.sampleCollectionDate), asText(order.sampleCollectionTime)].filter(Boolean).join(' · ') },
      { label: 'Cuadro hemático adjunto', value: asText(order.cuadroHematico?.fileName) },
      { label: 'Historia clínica adjunta', value: asText(order.historiaClinica?.fileName) },
    ]),
  ].filter(Boolean);
}

/** Botón "Ver detalle" de una orden enviada: abre todo lo que se escogió al solicitarla. */
export default function BotonDetalleOrden({ order, patientName = '', label = 'Ver detalle', className = '' }) {
  const [open, setOpen] = useState(false);
  if (!order) return null;
  const code = asText(order.examCode || order.id || order.orderId);
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className={className || 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#3d2b6b] bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer'}
      >
        <span>📋</span> {label}
      </button>
      {open && createPortal(
        <ModalDetalleSolicitud
          title={`📋 Detalle de la orden${code ? ` ${code}` : ''}`}
          subtitle={[patientName, asText(order.testName)].filter(Boolean).join(' · ')}
          sections={orderDetailSections(order)}
          emptyText="Esta orden no tiene más datos guardados."
          onClose={() => setOpen(false)}
        />,
        document.body
      )}
    </>
  );
}
