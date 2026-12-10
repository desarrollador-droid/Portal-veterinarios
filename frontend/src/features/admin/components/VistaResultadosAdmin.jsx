import React, { useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Badge, Button, SearchInput, Select, DataTable, Pagination, Modal,
  LoadingState, ErrorState, formatDate, useAdminData, useDebounced, usePaged,
} from './AdminUI.jsx';

const fmtPct = (n) => `${Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;
const fmtInt = (n) => Number(n || 0).toLocaleString('es-CO');

export function ResultadoBadge({ resultado }) {
  if (resultado === 'positivo') return <Badge color="purple">Positivo</Badge>;
  if (resultado === 'negativo') return <Badge color="slate">Negativo</Badge>;
  return <Badge color="amber">Pendiente</Badge>;
}

/**
 * Proporción de pruebas positivas y negativas (sobre las concluyentes).
 * Barra única al 100 % con etiquetas directas; los pendientes se informan aparte.
 */
export function ResumenPositividad({ resumen, title = 'Positividad de las pruebas', onClick }) {
  if (!resumen) return null;
  const { positivos, negativos, pendientes, concluyentes, porcentajePositivos, porcentajeNegativos, totalPruebas, muestras } = resumen;
  return (
    <Card className={onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}>
      <div onClick={onClick} className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h2 className="font-extrabold text-slate-900 dark:text-white">{title}</h2>
          <span className="text-xs text-slate-500">
            {fmtInt(totalPruebas)} pruebas en {fmtInt(muestras)} muestras · una prueba = un agente en una muestra
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6F2BCC]">Positivos</div>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(porcentajePositivos)}</div>
            <div className="text-xs text-slate-500">{fmtInt(positivos)} pruebas detectadas</div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Negativos</div>
            <div className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">{fmtPct(porcentajeNegativos)}</div>
            <div className="text-xs text-slate-500">{fmtInt(negativos)} pruebas no detectadas</div>
          </div>
        </div>

        {concluyentes > 0 ? (
          <div
            className="flex h-3 w-full gap-[2px] rounded-full overflow-hidden bg-white dark:bg-slate-900"
            role="img"
            aria-label={`Positivos ${fmtPct(porcentajePositivos)}, negativos ${fmtPct(porcentajeNegativos)}`}
          >
            {positivos > 0 && (
              <div className="h-full bg-[#6F2BCC]" style={{ width: `${(positivos / concluyentes) * 100}%` }} title={`Positivos: ${fmtInt(positivos)} (${fmtPct(porcentajePositivos)})`} />
            )}
            {negativos > 0 && (
              <div className="h-full bg-slate-300 dark:bg-slate-600" style={{ width: `${(negativos / concluyentes) * 100}%` }} title={`Negativos: ${fmtInt(negativos)} (${fmtPct(porcentajeNegativos)})`} />
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Aún no hay pruebas con resultado concluyente.</p>
        )}

        <p className="text-xs text-slate-500">
          Porcentajes calculados sobre {fmtInt(concluyentes)} pruebas con resultado.
          {pendientes > 0 && ` ${fmtInt(pendientes)} siguen pendientes y no se cuentan.`}
        </p>
      </div>
    </Card>
  );
}

function PorAgente({ porAgente }) {
  if (!porAgente?.length) return null;
  return (
    <Card>
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="font-extrabold text-slate-900 dark:text-white">Positividad por agente</h2>
      </div>
      <DataTable
        rowKey={(a) => a.agente}
        rows={porAgente}
        columns={[
          { key: 'agente', label: 'Agente', render: (a) => <span className="italic font-semibold">{a.agente}</span> },
          { key: 'positivos', label: 'Positivos', className: 'text-right tabular-nums', render: (a) => fmtInt(a.positivos) },
          { key: 'negativos', label: 'Negativos', className: 'text-right tabular-nums', render: (a) => fmtInt(a.negativos) },
          { key: 'pendientes', label: 'Pendientes', className: 'text-right tabular-nums', render: (a) => fmtInt(a.pendientes) },
          { key: 'pct', label: '% positivos', className: 'text-right tabular-nums font-bold', render: (a) => fmtPct(a.porcentajePositivos) },
        ]}
      />
    </Card>
  );
}

function ModalInforme({ informe, onClose }) {
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Muestra ${informe.muestra || '—'}`}
      subtitle={[informe.examen, informe.solicitud].filter(Boolean).join(' · ')}
      footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm mb-5">
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Veterinaria</div><div className="font-semibold">{informe.clinicNombre}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Paciente</div><div className="font-semibold">{informe.pacienteNombre || informe.pacienteCodigo || '—'}{informe.pacienteEspecie ? ` · ${informe.pacienteEspecie}` : ''}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Veterinario</div><div className="font-semibold">{informe.veterinario || '—'}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Versión del informe</div><div className="font-semibold">{informe.versionInforme || '—'}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Fecha de solicitud</div><div className="font-semibold">{formatDate(informe.fechaSolicitud)}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-500">Conclusión</div><ResultadoBadge resultado={informe.conclusion} /></div>
      </div>
      <Card>
        <DataTable
          rowKey={(a) => a.id ?? a.agente}
          rows={informe.agentes}
          columns={[
            { key: 'agente', label: 'Agente', render: (a) => <span className="italic font-semibold">{a.agente}</span> },
            { key: 'resultado', label: 'Resultado', render: (a) => <ResultadoBadge resultado={a.resultado} /> },
            { key: 'ct', label: 'Ct', className: 'text-right tabular-nums', render: (a) => (a.ct != null ? a.ct.toLocaleString('es-CO') : '—') },
            { key: 'copias', label: 'Copias/µL', className: 'text-right tabular-nums', render: (a) => (a.copiasUl != null ? fmtInt(a.copiasUl) : '—') },
            { key: 'obs', label: 'Observaciones', render: (a) => a.observaciones || '—' },
          ]}
        />
      </Card>
    </Modal>
  );
}

export default function VistaResultadosAdmin() {
  const [search, setSearch] = useState('');
  const [resultado, setResultado] = useState('all');
  const [clinicId, setClinicId] = useState('all');
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData((force) => adminApi.getResultados(force ? { force: true } : {}), []);
  const all = data?.informes || [];

  const clinicOptions = useMemo(() => {
    const map = new Map();
    all.forEach((i) => { if (i.clinicId) map.set(i.clinicId, i.clinicNombre); });
    return [{ value: 'all', label: 'Todas las veterinarias' }, ...[...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'es'))
      .map(([value, label]) => ({ value, label }))];
  }, [all]);

  const rows = useMemo(() => {
    let list = all;
    if (clinicId !== 'all') list = list.filter((i) => i.clinicId === clinicId);
    if (resultado !== 'all') list = list.filter((i) => i.conclusion === resultado);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((i) =>
        [i.muestra, i.solicitud, i.clinicNombre, i.pacienteNombre, i.pacienteCodigo, i.examen, ...i.agentes.map((a) => a.agente)]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [all, clinicId, resultado, debouncedSearch]);

  const { page, setPage, totalPages, pageRows } = usePaged(rows);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Resultados emitidos"
        subtitle="Resultados qPCR por muestra y agente, de todas las veterinarias."
        actions={<Button variant="secondary" onClick={() => reload(true)} disabled={loading}>↻ Actualizar</Button>}
      />

      {error && <ErrorState message={error} onRetry={() => reload(true)} />}
      {loading && !data && <LoadingState text="Consultando resultados..." />}

      {data && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ResumenPositividad resumen={data.resumen} />
            <PorAgente porAgente={data.resumen?.porAgente} />
          </div>

          <Card>
            <div className="flex flex-wrap gap-3 p-4 border-b border-slate-100 dark:border-slate-800">
              <SearchInput value={search} onChange={setSearch} placeholder="Buscar por muestra, solicitud, paciente, agente o veterinaria..." />
              <Select
                value={resultado}
                onChange={setResultado}
                options={[
                  { value: 'all', label: 'Todos los resultados' },
                  { value: 'positivo', label: 'Con algún positivo' },
                  { value: 'negativo', label: 'Todo negativo' },
                  { value: 'pendiente', label: 'Con pendientes' },
                ]}
              />
              <Select value={clinicId} onChange={setClinicId} options={clinicOptions} className="max-w-[260px]" />
            </div>
            <DataTable
              rowKey={(i) => i.muestra || i.solicitud}
              rows={pageRows}
              onRowClick={setSelected}
              emptyText="No se encontraron resultados con esos filtros."
              columns={[
                { key: 'muestra', label: 'Muestra', render: (i) => <div><div className="font-mono text-xs font-bold">{i.muestra || '—'}</div>{i.solicitud && <div className="text-[11px] text-slate-500 font-mono">{i.solicitud}</div>}</div> },
                { key: 'fecha', label: 'Fecha', render: (i) => <span className="whitespace-nowrap">{formatDate(i.fechaSolicitud)}</span> },
                { key: 'clinica', label: 'Veterinaria', render: (i) => <span className="truncate block max-w-[200px]">{i.clinicNombre}</span> },
                { key: 'paciente', label: 'Paciente', render: (i) => i.pacienteNombre || i.pacienteCodigo || '—' },
                { key: 'examen', label: 'Examen', render: (i) => <span className="truncate block max-w-[180px]">{i.examen || '—'}</span> },
                { key: 'agentes', label: 'Agentes', render: (i) => <span className="tabular-nums text-xs">{i.positivos} +, {i.negativos} −{i.pendientes ? `, ${i.pendientes} pend.` : ''}</span> },
                { key: 'conclusion', label: 'Resultado', render: (i) => <ResultadoBadge resultado={i.conclusion} /> },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </Card>
        </>
      )}

      {selected && <ModalInforme informe={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
