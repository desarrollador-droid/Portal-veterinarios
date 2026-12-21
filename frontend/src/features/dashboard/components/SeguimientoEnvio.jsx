import React from 'react';

export default function SeguimientoEnvio({ order }) {
  if (!order) return null;

  const totalSteps = order.steps?.length || 5;
  const currentStep = Math.min(Math.max(order.currentStep ?? 0, 0), Math.max(totalSteps - 1, 0));
  const isCancelled = Boolean(order.isCancelled);
  const cancelledAtText = (() => {
    const t = Date.parse(order.cancelledAt || '');
    return Number.isFinite(t)
      ? new Date(t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })
      : '';
  })();

  return (
    <div className={`rounded-2xl p-3 sm:p-6 border shadow-2xs mt-4 space-y-4 sm:space-y-5 ${
      isCancelled
        ? 'bg-rose-50/80 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
        : 'bg-gradient-to-br from-sky-50/90 via-blue-50/60 to-indigo-50/80 dark:from-[#150f2e] dark:via-[#191338] dark:to-[#1c1540] border-sky-100 dark:border-[#2e2358]'
    }`}>
      {/* 1. Detalle Ampliado del Tipo de Examen Solicitado */}
      <div className={`bg-white/95 dark:bg-[#1f1745] backdrop-blur-xs rounded-xl p-3 sm:p-4 border shadow-2xs ${isCancelled ? 'border-rose-200 dark:border-rose-900' : 'border-sky-100/80 dark:border-[#382b68]'}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#2b2052]">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold text-lg shadow-2xs shrink-0 ${isCancelled ? 'bg-rose-600' : 'bg-[#6F2BCC]'}`}>
              {isCancelled ? '✕' : '🧬'}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white break-words">
                  {order.testName}
                </h4>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-[#01FADA] border border-sky-200 dark:border-sky-800">
                  {order.id}
                </span>
                {order.keaCodigoMuestra && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-purple-50 dark:bg-purple-950/70 text-[#6F2BCC] dark:text-purple-200 border border-purple-200 dark:border-purple-800">
                    Muestra: {order.keaCodigoMuestra}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {order.priority || 'Normal (24-48h)'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                {order.category || 'Biología Molecular Cuantitativa (qPCR)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">Estado actual:</span>
            {(() => {
              const visibleText = order.isCancelled
                ? 'Solicitud cancelada'
                : String(order.keaVisibleStatus || '').toLowerCase() === 'parcial'
                ? 'Recepción parcial'
                : (order.keaVisibleStatus || order.steps?.[currentStep]?.label || 'En proceso');
              const normVis = visibleText.toLowerCase();
              const badgeCls = order.isCancelled
                ? 'bg-rose-600 border-rose-600'
                : normVis === 'recepción parcial'
                ? 'bg-amber-600 border-amber-600'
                : normVis === 'resultado enviado'
                ? 'bg-emerald-600 border-emerald-600'
                : 'bg-[#6F2BCC] border-[#6F2BCC]';
              const dotCls = order.isCancelled
                ? 'bg-rose-200'
                : normVis === 'recepción parcial'
                ? 'bg-amber-200 animate-pulse'
                : normVis === 'resultado enviado'
                ? 'bg-emerald-200'
                : 'bg-emerald-400 animate-pulse';
              return (
                <span className={`px-3 py-1 rounded-full text-xs font-bold text-white shadow-2xs flex items-center gap-1.5 border ${badgeCls}`}>
                  <span className={`w-2 h-2 rounded-full ${dotCls}`}></span>
                  {visibleText}
                </span>
              );
            })()}
          </div>
        </div>

        {/* Ficha técnica del examen solicitado */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 text-xs">
          <div>
            <span className="font-semibold text-slate-400 dark:text-purple-300 block text-[10px] uppercase tracking-wider">
              Tipo de Muestra
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {order.sampleType || 'Hisopado / Muestra biológica'}
            </span>
          </div>
          <div>
            <span className="font-semibold text-slate-400 dark:text-purple-300 block text-[10px] uppercase tracking-wider">
              Fecha de Emisión
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {order.requestedAt}
            </span>
            {(order.sampleCollectionDate || order.sampleCollectionTime) && (
              <span className="text-[11px] font-semibold text-[#6F2BCC] dark:text-[#01FADA] block mt-0.5">
                Toma: {order.sampleCollectionDate || '—'}{order.sampleCollectionTime ? ` · ${order.sampleCollectionTime}` : ''}
              </span>
            )}
          </div>
          <div>
            <span className="font-semibold text-slate-400 dark:text-purple-300 block text-[10px] uppercase tracking-wider">
              Patógenos / Dianas qPCR
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-200 truncate block" title={order.targets}>
              {order.targets || 'Paneles moleculares de alta precisión'}
            </span>
          </div>
        </div>
      </div>

      {/* 2a. Orden cancelada: sin línea de tiempo ni animaciones, solo el aviso en rojo */}
      {isCancelled ? (
        <div className="rounded-xl bg-rose-600 text-white px-4 py-3.5 flex items-start gap-3">
          <span className="text-lg leading-none mt-0.5" aria-hidden="true">✕</span>
          <div className="space-y-0.5">
            <p className="text-sm font-extrabold">Solicitud cancelada</p>
            {(cancelledAtText || order.cancelledBy) && (
              <p className="text-xs text-rose-100">
                {cancelledAtText ? `El ${cancelledAtText}` : ''}{order.cancelledBy ? `${cancelledAtText ? ' · ' : ''}por ${order.cancelledBy}` : ''}
              </p>
            )}
            {order.cancelReason && <p className="text-xs text-rose-50">Motivo: {order.cancelReason}</p>}
          </div>
        </div>
      ) : (
      /* 2. Línea de Tiempo Completa Tipo Delivery (Visible de inicio a fin) */
      <div className="pt-4 pb-2 px-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-2">
          <span className="text-[11px] sm:text-xs font-bold text-slate-700 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
            <span>⏱️</span> Línea de Tiempo<span className="hidden sm:inline"> y Avances del Examen</span>
          </span>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-300">
            {order.isCancelled
              ? 'Orden cancelada'
              : (String(order.keaVisibleStatus || '').toLowerCase() === 'resultado enviado' || currentStep >= totalSteps - 1)
              ? 'Resultado enviado'
              : `Paso ${Math.min(currentStep + 1, totalSteps)} de ${totalSteps}`}
          </span>
        </div>

        {/* Pista de progreso continuo */}
        <div className="relative mt-6 mb-4">
          {/* Línea completa de base (muestra toda la trayectoria hasta el final) */}
          <div className="absolute left-7 right-7 sm:left-6 sm:right-6 top-4 h-1 bg-slate-200/90 dark:bg-slate-700 -z-0"></div>

          {/* Línea activa calculada hasta el paso actual */}
          <div
            className="absolute left-7 sm:left-6 top-4 h-1 bg-gradient-to-r from-slate-300 to-[#6F2BCC] dark:from-slate-600 dark:to-[#01FADA] -z-0 transition-all duration-700"
            style={{
              width: `${(currentStep / (totalSteps - 1)) * 100}%`,
              maxWidth: 'calc(100% - 3rem)',
            }}
          ></div>

          {/* Pasos individuales visibles en toda la línea */}
          <div className="flex justify-between items-start relative z-10">
            {order.steps.map((step, index) => {
              const isPast = index < currentStep;
              const isCurrent = index === currentStep;
              const isFuture = index > currentStep;
              // Recepción incompleta: variante del paso "Muestra recibida", no un paso propio
              const partialNow = step.partial === 'current' && isCurrent;
              const partialPast = step.partial === 'past' || (step.partial === 'current' && isPast);
              // El paso actual ya ocurrió (p. ej. muestra recibida): si tiene fecha real se muestra
              const hasRealDate = /\d{1,2}\/\d{1,2}\/\d{4}/.test(String(step.date || ''));

              return (
                <div
                  key={index}
                  className="flex flex-col items-center text-center w-14 min-[400px]:w-16 sm:w-28 md:w-32 min-w-0 group"
                >
                  {/* Nodo circular del paso: Solo el activo tiene color y animación */}
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                      partialNow
                        ? 'bg-amber-500 text-white ring-4 ring-amber-300/50 scale-110 shadow-md'
                        : isCurrent
                        ? 'bg-[#6F2BCC] text-white ring-4 ring-[#6F2BCC]/30 dark:ring-[#01FADA]/30 scale-110 shadow-md animate-pulse'
                        : isPast
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                        : 'bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-500'
                    }`}
                  >
                    {partialNow ? (
                      <span className="text-sm font-black">½</span>
                    ) : isCurrent ? (
                      <span className="animate-spin text-sm">⏳</span>
                    ) : isPast ? (
                      <span className="font-extrabold text-slate-600 dark:text-slate-200">✓</span>
                    ) : (
                      <span>{index + 1}</span>
                    )}
                  </div>

                  {/* Título del paso */}
                  <span
                    className={`text-[10px] sm:text-xs mt-2 sm:mt-2.5 leading-tight [overflow-wrap:anywhere] ${
                      isCurrent
                        ? 'text-[#2B017C] dark:text-[#01FADA] font-extrabold scale-105'
                        : isPast
                        ? 'text-slate-600 dark:text-slate-200 font-semibold'
                        : 'text-slate-400 dark:text-slate-400 font-normal'
                    }`}
                  >
                    {step.label}
                  </span>
                  {(partialNow || partialPast) && (
                    <span
                      className={`mt-1 px-1 sm:px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-black uppercase tracking-wide sm:tracking-wider border ${
                        partialNow
                          ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                          : 'bg-slate-50 text-amber-700 border-amber-200 dark:bg-slate-800 dark:text-amber-300 dark:border-amber-900'
                      }`}
                    >
                      {partialNow ? 'Parcial' : 'Recepción parcial'}
                    </span>
                  )}

                  {/* Descripción contextual */}
                  <span
                    className={`text-[10px] mt-0.5 leading-tight hidden sm:block ${
                      partialNow
                        ? 'text-amber-700 dark:text-amber-300 font-bold'
                        : isCurrent
                        ? 'text-[#6F2BCC] dark:text-purple-300 font-bold'
                        : isPast
                        ? 'text-slate-400 dark:text-slate-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.desc}
                  </span>

                  {/* Estado / Fecha */}
                  <span
                    className={`text-[8px] sm:text-[9px] mt-1 px-1 sm:px-1.5 py-0.5 rounded font-mono font-semibold max-w-full [overflow-wrap:anywhere] ${
                      isCurrent
                        ? 'bg-[#6F2BCC]/15 text-[#2B017C] dark:text-[#01FADA] dark:bg-[#01FADA]/10 font-black border border-[#6F2BCC]/30 dark:border-[#01FADA]/30'
                        : isPast
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        : 'bg-slate-50 dark:bg-slate-800/50 text-slate-300 dark:text-slate-500'
                    }`}
                  >
                    {isCurrent
                      ? (hasRealDate ? step.date : 'Activo ahora')
                      : isPast
                      ? step.date || 'Completado'
                      : 'Pendiente'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
