import React, { useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Button, Badge, SearchInput, Select, DataTable, Pagination, usePaged, Modal,
  LoadingState, ErrorState, useAdminData, useDebounced,
} from './AdminUI.jsx';

function Info({ label, value }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="text-sm text-slate-800 dark:text-slate-100">{value || '—'}</div>
    </div>
  );
}

export default function VistaPacientesAdmin() {
  const [search, setSearch] = useState('');
  const [clinicId, setClinicId] = useState('all');
  const [species, setSpecies] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData(() => adminApi.getPatients({}), []);
  const all = data || [];

  const clinicOptions = useMemo(() => {
    const map = new Map();
    all.forEach((p) => { if (p.clinicId) map.set(p.clinicId, p.clinicNombre); });
    return [{ value: 'all', label: 'Todas las veterinarias' }, ...[...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'es'))
      .map(([value, label]) => ({ value, label }))];
  }, [all]);

  const speciesOptions = useMemo(() => {
    const set = new Set(all.map((p) => p.especie).filter(Boolean));
    return [{ value: 'all', label: 'Todas las especies' }, ...[...set].sort().map((s) => ({ value: s, label: s }))];
  }, [all]);

  const rows = useMemo(() => {
    let list = all;
    if (clinicId !== 'all') list = list.filter((p) => p.clinicId === clinicId);
    if (species !== 'all') list = list.filter((p) => p.especie === species);
    if (status !== 'all') list = list.filter((p) => p.estado === status);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((p) =>
        [p.nombre, p.id, p.raza, p.propietario?.nombre, p.clinicNombre, p.veterinario, p.microchip]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [all, clinicId, species, status, debouncedSearch]);

  const { page, setPage, totalPages, pageRows } = usePaged(rows);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Pacientes"
        subtitle="Todos los pacientes de todas las veterinarias de la plataforma."
        actions={<Button variant="secondary" onClick={() => reload()} disabled={loading}>↻ Actualizar</Button>}
      />

      <Card>
        <div className="flex flex-wrap gap-3 p-4 border-b border-slate-100 dark:border-slate-800">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por paciente, código, tutor, microchip o veterinario..." />
          <Select value={clinicId} onChange={setClinicId} options={clinicOptions} className="max-w-[260px]" />
          <Select value={species} onChange={setSpecies} options={speciesOptions} />
          <Select
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Todos los estados' },
              { value: 'activo', label: 'Activo' },
              { value: 'internado', label: 'Internado' },
              { value: 'critico', label: 'Crítico' },
              { value: 'inactivo', label: 'Inactivo' },
              { value: 'fallecido', label: 'Fallecido' },
            ]}
          />
        </div>

        {error && <div className="p-4"><ErrorState message={error} onRetry={() => reload()} /></div>}
        {loading && !data ? <LoadingState text="Cargando pacientes de todas las veterinarias..." /> : (
          <>
            <DataTable
              rowKey={(p) => p.id}
              rows={pageRows}
              onRowClick={setSelected}
              emptyText="No se encontraron pacientes con esos filtros."
              columns={[
                {
                  key: 'nombre',
                  label: 'Paciente',
                  render: (p) => (
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{p.avatar || '🐾'}</span>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{p.nombre}</div>
                        <div className="text-xs text-slate-500 font-mono">{p.id}</div>
                      </div>
                    </div>
                  ),
                },
                { key: 'especie', label: 'Especie / raza', render: (p) => <div className="text-xs"><div className="font-semibold">{p.especie}</div><div className="text-slate-500">{p.raza}</div></div> },
                { key: 'tutor', label: 'Tutor', render: (p) => p.propietario?.nombre || '—' },
                { key: 'clinica', label: 'Veterinaria', render: (p) => <span className="truncate block max-w-[200px]">{p.clinicNombre}</span> },
                { key: 'orden', label: 'Orden activa', render: (p) => (p.ordenActiva ? <Badge color="purple">{p.ordenActiva.estado || p.ordenActiva.codigo}</Badge> : <span className="text-slate-400 text-xs">—</span>) },
                { key: 'estado', label: 'Estado', render: (p) => <Badge color={p.estado === 'activo' ? 'green' : 'slate'}>{p.estado}</Badge> },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </>
        )}
      </Card>

      {selected && (
        <Modal open size="lg" title={`${selected.avatar || '🐾'} ${selected.nombre}`} subtitle={`${selected.id} · ${selected.clinicNombre}`} onClose={() => setSelected(null)}>
          <div className="grid sm:grid-cols-3 gap-5">
            <Info label="Especie" value={selected.especie} />
            <Info label="Raza" value={selected.raza} />
            <Info label="Sexo" value={selected.sexo} />
            <Info label="Edad" value={selected.edad} />
            <Info label="Peso" value={selected.peso} />
            <Info label="Microchip" value={selected.microchip} />
            <Info label="Veterinario tratante" value={selected.veterinario} />
            <Info label="Exámenes registrados" value={String(selected.totalExamenes)} />
            <Info label="Estado" value={selected.estado} />
          </div>
          <h4 className="mt-6 mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Tutor</h4>
          <div className="grid sm:grid-cols-4 gap-5">
            <Info label="Nombre" value={selected.propietario?.nombre} />
            <Info label="Teléfono" value={selected.propietario?.telefono} />
            <Info label="Correo" value={selected.propietario?.email} />
            <Info label="Ciudad" value={selected.propietario?.ciudad} />
          </div>
          {selected.ordenActiva && (
            <>
              <h4 className="mt-6 mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Orden activa</h4>
              <div className="grid sm:grid-cols-3 gap-5">
                <Info label="Código" value={selected.ordenActiva.codigo} />
                <Info label="Prueba" value={selected.ordenActiva.prueba} />
                <Info label="Estado" value={selected.ordenActiva.estado} />
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
