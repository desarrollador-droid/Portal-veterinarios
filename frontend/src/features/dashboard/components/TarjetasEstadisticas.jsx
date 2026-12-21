import React from 'react';

/**
 * TarjetasEstadisticas
 * Métricas clave del portal limpias y directas, sin textos de relleno ni etiquetas innecesarias.
 * Paleta oficial: #2B017C, #6F2BCC, #01FADA, #FFFFFF.
 * Celular: rejilla 2×2 compacta · Tablet: 2 columnas · Escritorio: 4 columnas.
 */
export default function TarjetasEstadisticas({ stats }) {
  const cards = [
    {
      value: stats?.activePatients ?? 0,
      title: 'Pacientes activos',
      icon: '🐾',
      colorClass: 'text-[#2B017C]',
      iconBg: 'bg-[#6F2BCC]/10 border-[#6F2BCC]/20',
      accent: 'bg-[#2B017C]',
    },
    {
      value: stats?.ordersInProgress ?? 0,
      title: 'Órdenes en curso',
      icon: '🧪',
      colorClass: 'text-[#6F2BCC]',
      iconBg: 'bg-[#6F2BCC]/10 border-[#6F2BCC]/20',
      accent: 'bg-[#6F2BCC]',
    },
    {
      value: stats?.resultsReady ?? 0,
      title: 'Resultados listos',
      icon: '📋',
      colorClass: 'text-[#059669]',
      iconBg: 'bg-emerald-50 border-emerald-200',
      accent: 'bg-[#059669]',
    },
    {
      value: stats?.hospitalized ?? 0,
      title: 'Internados',
      icon: '🏥',
      colorClass: 'text-[#2B017C]',
      iconBg: 'bg-[#01FADA]/20 border-[#01FADA]/50',
      accent: 'bg-[#01FADA]',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-2 sm:mb-6">
      {cards.map((card, idx) => (
        <div
          key={idx}
          className="relative overflow-hidden bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/70 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-2 sm:gap-3 lg:gap-0 min-w-0"
        >
          {/* Celular / tablet: acento de color, ícono y tamaños compactos */}
          <span className={`lg:hidden absolute inset-x-0 top-0 h-1 ${card.accent}`} aria-hidden="true" />
          <div className="lg:hidden flex items-start justify-between gap-2">
            <span className={`text-3xl sm:text-4xl font-extrabold ${card.colorClass} tracking-tight leading-none tabular-nums`}>
              {card.value}
            </span>
            <span className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center text-base sm:text-lg shrink-0 ${card.iconBg}`} aria-hidden="true">
              {card.icon}
            </span>
          </div>
          <h3 className="lg:hidden text-xs sm:text-sm font-bold text-slate-700 leading-tight">
            {card.title}
          </h3>

          {/* Escritorio: diseño original */}
          <span className={`hidden lg:inline text-4xl font-extrabold ${card.colorClass} tracking-tight mb-2`}>
            {card.value}
          </span>
          <h3 className="hidden lg:block text-sm font-bold text-slate-800 leading-tight">
            {card.title}
          </h3>
        </div>
      ))}
    </div>
  );
}
