import React, { useMemo, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Button, Badge, EstadoBadge, SearchInput, FILTER_BAR, Select, DataTable, Pagination, usePaged,
  Modal, Field, TextInput, Toggle, LoadingState, ErrorState, StatCard, useAdminData, useDebounced,
} from './AdminUI.jsx';

function ModalGestionVeterinario({ vet, catalog, onClose, onSaved, onNotify, esAdminPrincipal = true }) {
  const canEditLocal = Boolean(vet.localVetId && vet.localClinicId);
  const canEditKea = Boolean(vet.keaId);
  const [estado, setEstado] = useState(vet.estado || 'activo');
  const [motivo, setMotivo] = useState(vet.motivoBloqueo || '');
  const [rol, setRol] = useState(vet.rol || 'veterinario_planta');
  const [permisos, setPermisos] = useState(() => ({ ...(vet.permisos || {}) }));
  const [datos, setDatos] = useState({
    nombre: vet.nombre || '',
    email: vet.email || '',
    telefono: vet.telefono || '',
    especialidad: vet.especialidad || '',
    tarjetaProfesional: vet.tarjetaProfesional || '',
  });
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const roles = catalog?.roles || [];
  const permisosCatalogo = catalog?.permisosVeterinario || [];

  const onRolChange = (newRol) => {
    setRol(newRol);
    const preset = roles.find((r) => r.id === newRol);
    if (preset) setPermisos({ ...preset.permisos });
  };

  const save = async () => {
    if (nuevaContrasena && nuevaContrasena.trim().length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const changedDatos = Object.fromEntries(
        Object.entries(datos).filter(([k, v]) => String(v).trim() !== String(vet[k] || '').trim())
      );
      const res = await adminApi.updateVeterinarian({
        keaId: vet.keaId || undefined,
        localClinicId: vet.localClinicId || undefined,
        localVetId: vet.localVetId || undefined,
        estado: estado !== vet.estado ? estado : undefined,
        motivoBloqueo: estado === 'bloqueado' ? motivo : undefined,
        rol: canEditLocal && rol !== vet.rol ? rol : undefined,
        permisos: canEditLocal ? permisos : undefined,
        nuevaContrasena: nuevaContrasena.trim() || undefined,
        datos: Object.keys(changedDatos).length ? changedDatos : undefined,
      });
      if (res.keaSync && !res.keaSync.ok && !res.keaSync.skipped) {
        onNotify(`Guardado en el portal, pero Kea Tools rechazó el cambio: ${res.keaSync.error}`, 'warning');
      } else {
        onNotify('Veterinario actualizado.', 'success');
      }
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
      title={vet.nombre}
      subtitle={`${vet.tipo === 'asociado' ? 'Asociado a' : 'Independiente ·'} ${vet.clinicNombre}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar cambios'}</Button>
        </>
      )}
    >
      {error && <div className="mb-4"><ErrorState message={error} /></div>}

      <div className="space-y-6">
        <section>
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Estado de la cuenta</h4>
          <div className="grid sm:grid-cols-3 gap-2">
            {[
              { id: 'activo', label: 'Activo', desc: 'Puede ingresar al portal' },
              { id: 'inactivo', label: 'Inactivo', desc: 'Sin acceso al portal' },
              ...(canEditLocal ? [{ id: 'bloqueado', label: 'Bloqueado', desc: 'Suspendido con motivo' }] : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEstado(opt.id)}
                className={`text-left p-3 rounded-xl border cursor-pointer ${
                  estado === opt.id ? 'border-[#6F2BCC] bg-[#6F2BCC]/5 ring-2 ring-[#6F2BCC]/20' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{opt.label}</div>
                <div className="text-xs text-slate-500">{opt.desc}</div>
              </button>
            ))}
          </div>
          {estado === 'bloqueado' && (
            <div className="mt-3">
              <Field label="Motivo del bloqueo">
                <TextInput value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              </Field>
            </div>
          )}
        </section>

        <section>
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Datos del profesional</h4>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Nombre"><TextInput value={datos.nombre} onChange={(e) => setDatos((d) => ({ ...d, nombre: e.target.value }))} /></Field>
            <Field label="Tarjeta profesional"><TextInput value={datos.tarjetaProfesional} onChange={(e) => setDatos((d) => ({ ...d, tarjetaProfesional: e.target.value }))} /></Field>
            <Field label="Correo"><TextInput type="email" value={datos.email} onChange={(e) => setDatos((d) => ({ ...d, email: e.target.value }))} /></Field>
            <Field label="Teléfono"><TextInput value={datos.telefono} onChange={(e) => setDatos((d) => ({ ...d, telefono: e.target.value }))} /></Field>
            <div className="sm:col-span-2">
              <Field label="Especialidad"><TextInput value={datos.especialidad} onChange={(e) => setDatos((d) => ({ ...d, especialidad: e.target.value }))} /></Field>
            </div>
          </div>
        </section>

        {canEditLocal ? (
          <section>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Rol y permisos en la veterinaria</h4>
            <Field label="Rol">
              <Select
                className="w-full"
                value={rol}
                onChange={onRolChange}
                options={roles.map((r) => ({ value: r.id, label: r.nombre }))}
              />
            </Field>
            <div className="mt-3 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 divide-y divide-slate-100 dark:divide-slate-800">
              {permisosCatalogo.map((p) => (
                <Toggle
                  key={p.id}
                  checked={Boolean(permisos[p.id])}
                  onChange={(v) => setPermisos((prev) => ({ ...prev, [p.id]: v }))}
                  label={p.label}
                  description={p.desc}
                />
              ))}
            </div>
          </section>
        ) : (
          <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
            Este profesional no tiene rol asignado dentro de una veterinaria del portal; los permisos por rol aplican solo a veterinarios asociados.
          </p>
        )}

        {esAdminPrincipal && (canEditKea || canEditLocal) && (
          <section>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Restablecer contraseña</h4>
            <Field label="Nueva contraseña / PIN" hint="Déjalo vacío para conservar la actual.">
              <TextInput value={nuevaContrasena} onChange={(e) => setNuevaContrasena(e.target.value)} autoComplete="new-password" placeholder="Mínimo 4 caracteres" />
            </Field>
          </section>
        )}
      </div>
    </Modal>
  );
}

export default function VistaVeterinariosAdmin({ catalog, onNotify, onOpenClinics, puedeEditar = true, esAdminPrincipal = true }) {
  const [search, setSearch] = useState('');
  const [tipo, setTipo] = useState('all');
  const [estado, setEstado] = useState('all');
  const [selected, setSelected] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData(() => adminApi.getVeterinarians({}), []);

  const all = data || [];
  const rows = useMemo(() => {
    let list = all;
    if (tipo !== 'all') list = list.filter((v) => v.tipo === tipo);
    if (estado !== 'all') list = list.filter((v) => (v.estado || 'activo') === estado);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      list = list.filter((v) =>
        [v.nombre, v.cedula, v.tarjetaProfesional, v.email, v.clinicNombre, v.ciudad, v.especialidad]
          .some((f) => String(f || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [all, tipo, estado, debouncedSearch]);

  const { page, setPage, totalPages, pageRows } = usePaged(rows);
  const counts = {
    asociados: all.filter((v) => v.tipo === 'asociado').length,
    independientes: all.filter((v) => v.tipo === 'independiente').length,
    inactivos: all.filter((v) => v.estado && v.estado !== 'activo').length,
  };

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Médicos veterinarios"
        subtitle="Profesionales asociados a una veterinaria e independientes."
        actions={<Button variant="secondary" onClick={() => reload()} disabled={loading}>↻ Actualizar</Button>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total" value={all.length} accent="slate" onClick={() => setTipo('all')} />
        <StatCard label="Asociados a veterinaria" value={counts.asociados} accent="purple" onClick={() => setTipo('asociado')} />
        <StatCard label="Independientes" value={counts.independientes} accent="mint" onClick={() => setTipo('independiente')} />
        <StatCard label="Inactivos / bloqueados" value={counts.inactivos} accent="red" onClick={() => setEstado('inactivo')} />
      </div>

      <Card>
        <div className={FILTER_BAR}>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nombre, cédula, tarjeta profesional, correo o veterinaria..." />
          <Select
            value={tipo}
            onChange={setTipo}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'asociado', label: 'Asociados' },
              { value: 'independiente', label: 'Independientes' },
            ]}
          />
          <Select
            value={estado}
            onChange={setEstado}
            options={[
              { value: 'all', label: 'Todos los estados' },
              { value: 'activo', label: 'Activos' },
              { value: 'inactivo', label: 'Inactivos' },
              { value: 'bloqueado', label: 'Bloqueados' },
            ]}
          />
        </div>

        {error && <div className="p-4"><ErrorState message={error} onRetry={() => reload()} /></div>}
        {loading && !data ? <LoadingState text="Consultando veterinarios en Kea Tools..." /> : (
          <>
            <DataTable
              rowKey={(v) => v.uid}
              rows={pageRows}
              onRowClick={(v) => {
                if (v.esCuentaCliente) onOpenClinics?.();
                else if (puedeEditar) setSelected(v);
              }}
              emptyText="No se encontraron veterinarios con esos filtros."
              columns={[
                {
                  key: 'nombre',
                  label: 'Profesional',
                  render: (v) => (
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate max-w-[240px]">{v.nombre}</div>
                      <div className="text-xs text-slate-500">
                        {v.cedula ? `CC ${v.cedula}` : ''}{v.tarjetaProfesional ? ` · TP ${v.tarjetaProfesional}` : ''}
                      </div>
                    </div>
                  ),
                },
                { key: 'tipo', label: 'Tipo', render: (v) => <Badge color={v.tipo === 'asociado' ? 'purple' : 'mint'}>{v.tipo === 'asociado' ? 'Asociado' : 'Independiente'}</Badge> },
                { key: 'clinica', label: 'Veterinaria', render: (v) => <span className="truncate block max-w-[220px]">{v.clinicNombre}</span> },
                { key: 'rol', label: 'Rol', render: (v) => v.rolNombre || '—' },
                { key: 'contacto', label: 'Contacto', render: (v) => <div className="text-xs"><div>{v.email || '—'}</div><div className="text-slate-500">{v.telefono}</div></div> },
                { key: 'estado', label: 'Estado', render: (v) => <EstadoBadge estado={v.estado} /> },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </>
        )}
      </Card>

      {selected && (
        <ModalGestionVeterinario
          vet={selected}
          catalog={catalog}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); reload(); }}
          onNotify={onNotify}
          esAdminPrincipal={esAdminPrincipal}
        />
      )}
    </div>
  );
}
