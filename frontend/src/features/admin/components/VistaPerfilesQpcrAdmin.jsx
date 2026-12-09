import React, { useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Button, Badge, SearchInput, Select, DataTable, Pagination, usePaged, Modal,
  LoadingState, ErrorState, formatMoney, formatDate, useAdminData, useDebounced,
} from './AdminUI.jsx';

function Info({ label, value }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line">{value || '—'}</div>
    </div>
  );
}

export default function VistaPerfilesQpcrAdmin() {
  const [search, setSearch] = useState('');
  const [species, setSpecies] = useState('all');
  const [estado, setEstado] = useState('all');
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData((force) => adminApi.getQpcrProfiles(force ? { force: true } : {}), []);
  const all = data || [];

  const speciesOptions = useMemo(() => {
    const set = new Set(all.map((p) => p.species).filter(Boolean));
    return [{ value: 'all', label: 'Todas las especies' }, ...[...set].sort().map((s) => ({ value: s, label: s }))];
  }, [all]);

  const rows = useMemo(() => {
    let list = all;
    if (species !== 'all') list = list.filter((p) => p.species === species);
    if (estado !== 'all') list = list.filter((p) => String(p.estado || 'activo').toLowerCase() === estado);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((p) =>
        [p.title, p.code, p.idPerfil, p.nombreCesar, p.matrix, ...(p.agents || []), ...(p.syndromes || [])]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [all, species, estado, debouncedSearch]);

  const { page, setPage, totalPages, pageRows } = usePaged(rows);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Perfiles qPCR"
        subtitle="Catálogo completo de perfiles (Kea PERFIL) con su precio vigente (LISTA_PRECIOS)."
        actions={<Button variant="secondary" onClick={() => reload(true)} disabled={loading}>↻ Actualizar desde Kea</Button>}
      />

      <Card>
        <div className="flex flex-wrap gap-3 p-4 border-b border-slate-100 dark:border-slate-800">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nombre, código, agente, síndrome o matriz..." />
          <Select value={species} onChange={setSpecies} options={speciesOptions} />
          <Select
            value={estado}
            onChange={setEstado}
            options={[
              { value: 'all', label: 'Todos los estados' },
              { value: 'activo', label: 'Activos' },
              { value: 'inactivo', label: 'Inactivos' },
            ]}
          />
        </div>

        {error && <div className="p-4"><ErrorState message={error} onRetry={() => reload(true)} /></div>}
        {loading && !data ? <LoadingState text="Consultando perfiles qPCR..." /> : (
          <>
            <DataTable
              rowKey={(p) => `${p.id}-${p.keaRecordId || p.code}`}
              rows={pageRows}
              onRowClick={setSelected}
              emptyText="No se encontraron perfiles con esos filtros."
              columns={[
                { key: 'code', label: 'Código', render: (p) => <span className="font-mono text-xs font-bold">{p.idPerfil || p.code}</span> },
                {
                  key: 'title',
                  label: 'Perfil',
                  render: (p) => (
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate max-w-[320px]">{p.title}</div>
                      {p.nombreCesar && p.nombreCesar !== p.title && <div className="text-xs text-slate-500 truncate max-w-[320px]">{p.nombreCesar}</div>}
                    </div>
                  ),
                },
                { key: 'species', label: 'Especie', render: (p) => p.species || '—' },
                { key: 'agentes', label: 'Agentes', className: 'text-center tabular-nums', render: (p) => p.nAgentes || p.agents.length || '—' },
                { key: 'matrix', label: 'Muestra', render: (p) => <span className="truncate block max-w-[180px] text-xs">{p.matrix || '—'}</span> },
                {
                  key: 'price',
                  label: 'Precio',
                  className: 'text-right',
                  render: (p) => (
                    <div className="text-right">
                      <div className="font-bold tabular-nums">{p.priceFormatted || formatMoney(p.price)}</div>
                      {p.precioFuente && <div className="text-[10px] text-slate-400">{p.precioFuente === 'LISTA_PRECIOS' ? 'Lista de precios' : 'Catálogo base'}</div>}
                    </div>
                  ),
                },
                { key: 'estado', label: 'Estado', render: (p) => <Badge color={String(p.estado).toLowerCase() === 'inactivo' ? 'red' : 'green'}>{p.estado || 'activo'}</Badge> },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </>
        )}
      </Card>

      {selected && (
        <Modal open size="lg" title={selected.title} subtitle={`${selected.idPerfil || selected.code} · ${selected.linea}`} onClose={() => setSelected(null)}>
          <div className="grid sm:grid-cols-3 gap-5">
            <Info label="Precio" value={selected.priceFormatted || formatMoney(selected.price)} />
            <Info label="Fuente del precio" value={selected.precioFuente} />
            <Info label="Segmento" value={selected.segmentoCliente} />
            <Info label="Vigente desde" value={selected.vigenteDesde ? formatDate(selected.vigenteDesde) : ''} />
            <Info label="Vigente hasta" value={selected.vigenteHasta ? formatDate(selected.vigenteHasta) : ''} />
            <Info label="Ubicación" value={selected.ubicacion} />
            <Info label="Especie" value={selected.species} />
            <Info label="Muestra / matriz" value={selected.matrix} />
            <Info label="Cultivo asociado" value={selected.cultivoAsociado} />
            <Info label="Estado de revisión" value={selected.estadoRevision} />
            <Info label="Origen" value={selected.origen} />
            <Info label="Registro Kea" value={selected.keaRecordId ? `#${selected.keaRecordId}` : 'Catálogo local'} />
          </div>

          {selected.syndromes.length > 0 && (
            <>
              <h4 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Síndromes</h4>
              <div className="flex flex-wrap gap-1.5">{selected.syndromes.map((s) => <Badge key={s} color="purple">{s}</Badge>)}</div>
            </>
          )}

          <h4 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Agentes incluidos ({selected.agents.length || selected.nAgentes})</h4>
          {selected.agents.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">{selected.agents.map((a) => <Badge key={a} color="mint">{a}</Badge>)}</div>
          ) : <p className="text-sm text-slate-400">Sin detalle de agentes.</p>}

          {(selected.ecoEpidemiology || selected.labFindings) && (
            <div className="grid sm:grid-cols-2 gap-5 mt-6">
              <Info label="Eco-epidemiología" value={selected.ecoEpidemiology} />
              <Info label="Hallazgos de laboratorio" value={selected.labFindings} />
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
