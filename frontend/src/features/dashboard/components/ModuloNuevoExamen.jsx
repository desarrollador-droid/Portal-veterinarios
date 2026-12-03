import React from 'react';
import ModalSolicitudExamen from './ModalSolicitudExamen.jsx';

/**
 * Módulo de Nuevo Examen (qPCR)
 * Renderiza la interfaz de solicitud de examen como un módulo de primera clase
 * en pantalla completa (sin modal / backdrop flotante).
 */
export default function ModuloNuevoExamen({
  patient,
  patients = [],
  currentUser = null,
  activeClinic = null,
  initialExamType = 'nuevo',
  initialRequestCategory = null,
  initialClinicalExam = null,
  onClose,
  onRequest,
  onNavigateToTracking,
}) {
  return (
    <div className="w-full min-h-[calc(100vh-80px)] py-4">
      <ModalSolicitudExamen
        isModal={false}
        patient={patient}
        patients={patients}
        currentUser={currentUser}
        activeClinic={activeClinic}
        initialExamType={initialExamType}
        initialRequestCategory={initialRequestCategory}
        initialClinicalExam={initialClinicalExam}
        onClose={onClose}
        onRequest={onRequest}
        onNavigateToTracking={onNavigateToTracking}
      />
    </div>
  );
}
