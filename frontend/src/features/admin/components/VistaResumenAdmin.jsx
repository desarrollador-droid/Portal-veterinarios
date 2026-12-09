import React from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, StatCard, Card, Button, LoadingState, ErrorState, SolicitudEstadoBadge, formatDate, useAdminData,
} from './AdminUI.jsx';

export default function VistaResumenAdmin({ onNavigate }) {
  const { data, loading, error, reload } = useAdminData(() => adminApi.getOverview(), []);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Resumen de la plataforma"
        subtitle="Vista general de clientes, pacientes y solicitudes en todas las veterinarias."
        actions={<Button variant="secondary" onClick={() => reload()} disabled={loading}>↻ Actualizar</Button>}
      />

      {loading && !data && <LoadingState />}
      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Veterinarias"
              value={data.veterinarias.total}
              hint={`${data.veterinarias.activas} activas`}
              accent="purple"
              onClick={() => onNavigate('veterinarias')}
            />
            <StatCard
              label="Médicos independientes"
              value={data.independientes.total}
              hint={`${data.independientes.activos} activos`}
              accent="mint"
              onClick={() => onNavigate('veterinarios')}
            />
            <StatCard
              label="Pacientes"
              value={data.pacientes.total}
              hint={`${data.pacientes.activos} activos`}
              accent="purple"
              onClick={() => onNavigate('pacientes')}
            />
            <StatCard
              label="Solicitudes"
              value={data.solicitudes.total}
              hint={`${data.solicitudes.enCurso} en curso · ${data.solicitudes.finalizadas} finalizadas`}
              accent="mint"
              onClick={() => onNavigate('solicitudes')}
            />
          </div>

          {data.solicitudes.error && (
            <ErrorState message={`No se pudieron consultar las solicitudes en Kea: ${data.solicitudes.error}`} />
          )}

          <div className="grid lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="font-extrabold text-slate-900 dark:text-white">Solicitudes recientes</h2>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('solicitudes')}>Ver todas →</Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recientes.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-400">Sin solicitudes registradas.</li>}
                {data.recientes.map((s) => (
                  <li key={s.codigo} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{s.codigo} · {s.clinicNombre}</div>
                      <div className="text-xs text-slate-500">{formatDate(s.fechaCreacion)}{s.perfil ? ` · ${s.perfil}` : ''}</div>
                    </div>
                    <SolicitudEstadoBadge solicitud={s} />
                  </li>
                ))}
              </ul>
            </Card>

            <div className="space-y-6">
              <Card>
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="font-extrabold text-slate-900 dark:text-white">Solicitudes por estado</h2>
                </div>
                <ul className="px-5 py-3 space-y-2">
                  {Object.entries(data.solicitudes.porEstado).sort((a, b) => b[1] - a[1]).map(([estado, total]) => {
                    const pct = data.solicitudes.total ? Math.round((total / data.solicitudes.total) * 100) : 0;
                    return (
                      <li key={estado}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{estado}</span>
                          <span className="tabular-nums text-slate-500">{total}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-[#6F2BCC]" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                  {Object.keys(data.solicitudes.porEstado).length === 0 && <li className="text-sm text-slate-400 py-4 text-center">Sin datos.</li>}
                </ul>
              </Card>

              <Card>
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="font-extrabold text-slate-900 dark:text-white">Clientes con más solicitudes</h2>
                </div>
                <ol className="px-5 py-3 space-y-2">
                  {data.topClinicas.map((c, i) => (
                    <li key={`${c.clinicId}-${i}`} className="flex justify-between text-sm">
                      <span className="truncate text-slate-700 dark:text-slate-200"><span className="text-slate-400 mr-2">{i + 1}.</span>{c.nombre}</span>
                      <span className="font-bold tabular-nums text-[#6F2BCC]">{c.total}</span>
                    </li>
                  ))}
                  {data.topClinicas.length === 0 && <li className="text-sm text-slate-400 py-4 text-center">Sin datos.</li>}
                </ol>
              </Card>

              <Card className="p-5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Veterinarios asociados a clínicas</div>
                <div className="text-3xl font-black text-slate-900 dark:text-white mt-1">{data.veterinariosAsociados}</div>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
