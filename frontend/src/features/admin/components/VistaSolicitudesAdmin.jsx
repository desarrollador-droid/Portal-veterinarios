import React, { useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Button, Badge, SolicitudEstadoBadge, SearchInput, FILTER_BAR, Select, DataTable, Pagination, usePaged,
  Modal, Field, LoadingState, ErrorState, formatDate, formatMoney, useAdminData, useDebounced,
} from './AdminUI.jsx';

function Info({ label, value }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="text-sm text-slate-800 dark:text-slate-100 break-words">{value || '—'}</div>
    </div>
  );
}

function ModalSolicitud({ solicitud, estados, onClose, onSaved, onNotify, puedeEditar = true }) {
  const [estado, setEstado] = useState(solicitud.estadoKea);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await adminApi.updateSolicitudEstado(solicitud.keaRecordId, estado);
      onNotify(`Solicitud ${solicitud.codigo} actualizada a "${estado}" en Kea Tools.`, 'success');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      title={`Solicitud ${solicitud.codigo}`}
      subtitle={`${solicitud.clinicNombre} · ${formatDate(solicitud.fechaCreacion)}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cerrar</Button>
          {solicitud.keaRecordId && puedeEditar && (
            <Button onClick={save} disabled={saving || estado === solicitud.estadoKea}>
              {saving ? 'Guardando...' : 'Actualizar estado'}
            </Button>
          )}
        </>
      )}
    >
      {error && <div className="mb-4"><ErrorState message={error} /></div>}
      <div className="flex items-center gap-2 mb-5">
        <SolicitudEstadoBadge solicitud={solicitud} />
        <span className="text-xs text-slate-500">Visible para el veterinario como: <b>{solicitud.estadoVisible}</b></span>
      </div>
      <div className="grid sm:grid-cols-3 gap-5">
        <Info label="Paciente" value={solicitud.pacienteNombre ? `${solicitud.pacienteNombre} (${solicitud.pacienteCodigo})` : solicitud.pacienteCodigo} />
        <Info label="Perfil" value={solicitud.perfil} />
        <Info label="Tipo" value={solicitud.tipoSolicitud} />
        <Info label="Código de muestra" value={solicitud.codigoMuestra} />
        <Info label="Toma de muestra" value={formatDate(solicitud.fechaTomaMuestra)} />
        <Info label="Ingreso a laboratorio" value={formatDate(solicitud.fechaIngresoLab)} />
        <Info label="Valor bruto" value={formatMoney(solicitud.valorBruto)} />
        <Info label="Modalidad" value={solicitud.modalidad} />
        <Info label="Origen" value={solicitud.origen} />
        <Info label="Ciudad" value={solicitud.ciudad} />
        <Info label="Dirección de recolección" value={solicitud.direccionRecoleccion} />
        <Info label="Teléfono de contacto" value={solicitud.telefonoContacto} />
        <Info label="Correo de reporte" value={solicitud.correoReporte} />
        <Info label="Veterinario" value={solicitud.veterinario} />
        <Info label="NIT veterinaria" value={solicitud.veterinariaNit} />
        <div className="sm:col-span-3"><Info label="Agentes" value={solicitud.agentes} /></div>
        <div className="sm:col-span-3"><Info label="Observaciones" value={solicitud.observaciones} /></div>
      </div>

      {solicitud.keaRecordId && puedeEditar && estados.length > 0 && (
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <Field label="Cambiar estado (catálogo ESTADO_MUESTRA)">
            <Select
              className="w-full"
              value={estado}
              onChange={setEstado}
              options={estados.map((e) => ({
                value: e.nombre,
                label: `${e.orden}. ${e.nombre}${e.visibleMv ? (e.visible && e.visible !== e.nombre ? ` → ve: ${e.visible}` : '') : ' (interno, no visible al MV)'}`,
              }))}
            />
          </Field>
        </div>
      )}
    </Modal>
  );
}

export default function VistaSolicitudesAdmin({ onNotify, puedeEditar = true }) {
  const [search, setSearch] = useState('');
  const [clinicId, setClinicId] = useState('all');
  const [estado, setEstado] = useState('all');
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData((force) => adminApi.getSolicitudes(force ? { force: true } : {}), []);
  const all = data?.solicitudes || [];
  const estados = data?.estados || [];

  const clinicOptions = useMemo(() => {
    const map = new Map();
    all.forEach((s) => { if (s.clinicId) map.set(s.clinicId, s.clinicNombre); });
    return [{ value: 'all', label: 'Todas las veterinarias' }, ...[...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'es'))
      .map(([value, label]) => ({ value, label }))];
  }, [all]);

  const rows = useMemo(() => {
    let list = all;
    if (clinicId !== 'all') list = list.filter((s) => s.clinicId === clinicId);
    if (estado !== 'all') list = list.filter((s) => s.estadoKea === estado);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((s) =>
        [s.codigo, s.codigoMuestra, s.clinicNombre, s.pacienteCodigo, s.pacienteNombre, s.perfil, s.ciudad, s.veterinario]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [all, clinicId, estado, debouncedSearch]);

  const { page, setPage, totalPages, pageRows } = usePaged(rows);

  const porEstado = useMemo(() => all.reduce((acc, s) => {
    acc[s.estadoKea] = (acc[s.estadoKea] || 0) + 1;
    return acc;
  }, {}), [all]);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Solicitudes de exámenes"
        subtitle="Todas las solicitudes registradas en Kea (SOLICITUD_MUESTRA) de todas las veterinarias."
        actions={<Button variant="secondary" onClick={() => reload(true)} disabled={loading}>↻ Actualizar desde Kea</Button>}
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" onClick={() => setEstado('all')} className="cursor-pointer">
          <Badge color={estado === 'all' ? 'purple' : 'slate'}>Todas · {all.length}</Badge>
        </button>
        {estados.map((e) => (
          <button key={e.nombre} type="button" onClick={() => setEstado(e.nombre)} className="cursor-pointer">
            <Badge color={estado === e.nombre ? 'purple' : 'slate'}>{e.nombre} · {porEstado[e.nombre] || 0}</Badge>
          </button>
        ))}
      </div>

      <Card>
        <div className={FILTER_BAR}>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por código, muestra, paciente, perfil o veterinaria..." />
          <Select value={clinicId} onChange={setClinicId} options={clinicOptions} className="max-w-[260px]" />
        </div>

        {error && <div className="p-4"><ErrorState message={error} onRetry={() => reload(true)} /></div>}
        {loading && !data ? <LoadingState text="Consultando solicitudes en Kea Tools..." /> : (
          <>
            <DataTable
              rowKey={(s) => `${s.keaRecordId}-${s.codigo}`}
              rows={pageRows}
              onRowClick={setSelected}
              emptyText="No se encontraron solicitudes con esos filtros."
              columns={[
                { key: 'codigo', label: 'Código', render: (s) => <div><div className="font-mono text-xs font-bold">{s.codigo}</div>{s.codigoMuestra && <div className="text-[11px] text-slate-500">{s.codigoMuestra}</div>}</div> },
                { key: 'fecha', label: 'Fecha', render: (s) => <span className="whitespace-nowrap">{formatDate(s.fechaCreacion)}</span> },
                { key: 'clinica', label: 'Veterinaria', render: (s) => <span className="truncate block max-w-[200px]">{s.clinicNombre}</span> },
                { key: 'paciente', label: 'Paciente', render: (s) => s.pacienteNombre || s.pacienteCodigo || '—' },
                { key: 'perfil', label: 'Perfil', render: (s) => <span className="truncate block max-w-[180px]">{s.perfil || '—'}</span> },
                { key: 'tipo', label: 'Tipo', render: (s) => (String(s.tipoSolicitud).toLowerCase().includes('urgente') ? <Badge color="red">Urgente</Badge> : <Badge>Normal</Badge>) },
                { key: 'estado', label: 'Estado', render: (s) => <SolicitudEstadoBadge solicitud={s} /> },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </>
        )}
      </Card>

      {selected && (
        <ModalSolicitud
          solicitud={selected}
          estados={estados}
          puedeEditar={puedeEditar}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); reload(true); }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
