import React from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, StatCard, Card, Button, LoadingState, ErrorState, SolicitudEstadoBadge, formatDate, useAdminData,
} from './AdminUI.jsx';
import AnaliticaSolicitudes from './AnaliticaSolicitudes.jsx';
// Tarjeta de positivos / negativos compartida con la vista de resultados
import { ResumenPositividad } from './VistaResultadosAdmin.jsx';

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
              hint={`${data.independientes.activos} activos · ${data.veterinariosAsociados} asociados a clínicas`}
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

          {data.resultados?.error ? (
            <ErrorState message={`No se pudieron consultar los resultados: ${data.resultados.error}`} />
          ) : (
            <ResumenPositividad
              resumen={data.resultados}
              title="Positivos y negativos de todas las pruebas"
              onClick={() => onNavigate('resultados')}
            />
          )}

          <AnaliticaSolicitudes onNavigate={onNavigate} />

          <div>
            <Card>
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
          </div>
        </div>
      )}
    </div>
  );
}
