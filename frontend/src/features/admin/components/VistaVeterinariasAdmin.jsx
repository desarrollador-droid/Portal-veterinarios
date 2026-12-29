import React, { useEffect, useState } from 'react';
import { adminApi } from '../services/adminApi.js';
import {
  PageHeader, Card, Button, Badge, EstadoBadge, SolicitudEstadoBadge, SearchInput, FILTER_BAR, Select, DataTable,
  Pagination, usePaged, Modal, Field, TextInput, Toggle, LoadingState, ErrorState, formatDate,
  useAdminData, useDebounced,
} from './AdminUI.jsx';

/** Tipo de cliente para mostrar: veterinaria, laboratorio aliado (clasificación de Kea) o independiente */
const tipoCliente = (c) => {
  if (c?.type === 'independiente') return { label: 'Independiente', largo: 'Médico independiente', icon: '🩺', color: 'mint' };
  if (c?.tipoCliente === 'laboratorio_aliado') return { label: 'Laboratorio aliado', largo: 'Laboratorio aliado', icon: '🧪', color: 'blue' };
  return { label: 'Veterinaria', largo: 'Veterinaria', icon: '🏥', color: 'purple' };
};

const keaSyncMessage = (keaSync, okText) => {
  if (!keaSync || keaSync.skipped) return { text: `${okText} (solo en el portal: el cliente no tiene registro en Kea).`, type: 'info' };
  if (keaSync.ok) return { text: `${okText} y sincronizado con Kea Tools.`, type: 'success' };
  return { text: `${okText} en el portal, pero Kea Tools rechazó el cambio: ${keaSync.error}`, type: 'warning' };
};

// ---------------------------------------------------------------------------
// Modal: editar información de la veterinaria
// ---------------------------------------------------------------------------
function ModalEditarVeterinaria({ clinic, onClose, onSaved, onNotify }) {
  const [form, setForm] = useState(() => ({
    nombre: clinic.nombre || '',
    directorNombre: clinic.directorMedico?.nombre || '',
    directorTelefono: clinic.directorMedico?.telefono || '',
    telefono: clinic.administrativa?.telefonoPagos || '',
    responsablePagos: clinic.administrativa?.nombreResponsable || '',
    ciudad: clinic.recoleccion?.ciudad || '',
    direccion: clinic.recoleccion?.direccionFisica || '',
    correoFacturacion: clinic.correos?.facturacion || '',
    correoResultados: clinic.correos?.resultados || '',
    tipoPago: clinic.tipoPago || 'contado',
    estadoCartera: clinic.estadoCartera || 'Habilitado',
    observacionesAdmin: clinic.observacionesAdmin || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form.nombre.trim()) {
      setError('El nombre es obligatorio.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await adminApi.updateClinic(clinic.id, form);
      const msg = keaSyncMessage(res.keaSync, 'Información actualizada');
      onNotify(msg.text, msg.type);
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
      title={`Editar ${tipoCliente(clinic).largo.toLowerCase()}`}
      subtitle={`${clinic.nombre} · NIT ${clinic.nit || clinic.cedula || '—'}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar cambios'}</Button>
        </>
      )}
    >
      {error && <div className="mb-4"><ErrorState message={error} /></div>}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2"><Field label="Nombre / razón social *"><TextInput value={form.nombre} onChange={set('nombre')} /></Field></div>
        <Field label="Director médico"><TextInput value={form.directorNombre} onChange={set('directorNombre')} /></Field>
        <Field label="Teléfono del director"><TextInput value={form.directorTelefono} onChange={set('directorTelefono')} /></Field>
        <Field label="Responsable de pagos"><TextInput value={form.responsablePagos} onChange={set('responsablePagos')} /></Field>
        <Field label="Teléfono de pagos / contacto"><TextInput value={form.telefono} onChange={set('telefono')} /></Field>
        <Field label="Ciudad"><TextInput value={form.ciudad} onChange={set('ciudad')} /></Field>
        <Field label="Dirección de recolección"><TextInput value={form.direccion} onChange={set('direccion')} /></Field>
        <Field label="Correo de facturación"><TextInput type="email" value={form.correoFacturacion} onChange={set('correoFacturacion')} /></Field>
        <Field label="Correo de resultados"><TextInput type="email" value={form.correoResultados} onChange={set('correoResultados')} /></Field>
        <Field label="Tipo de pago">
          <Select
            className="w-full"
            value={form.tipoPago}
            onChange={(v) => setForm((f) => ({ ...f, tipoPago: v }))}
            options={[{ value: 'contado', label: 'Contado' }, { value: 'credito', label: 'Crédito' }]}
          />
        </Field>
        <Field label="Estado de cartera">
          <Select
            className="w-full"
            value={form.estadoCartera}
            onChange={(v) => setForm((f) => ({ ...f, estadoCartera: v }))}
            options={[
              { value: 'Habilitado', label: 'Habilitado' },
              { value: 'En mora', label: 'En mora' },
              { value: 'Bloqueado', label: 'Bloqueado' },
            ]}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notas internas del administrador" hint="Solo visibles en el panel de administración.">
            <textarea
              value={form.observacionesAdmin}
              onChange={set('observacionesAdmin')}
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#6F2BCC] outline-none"
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Modal: permisos de acceso al portal
// ---------------------------------------------------------------------------
function ModalPermisosAcceso({ clinic, modulos, onClose, onSaved, onNotify }) {
  const current = clinic.adminControl?.modulosHabilitados || {};
  const [acceso, setAcceso] = useState(clinic.adminControl?.accesoPortal !== false);
  const [habilitados, setHabilitados] = useState(() =>
    Object.fromEntries(modulos.map((m) => [m.id, current[m.id] !== false]))
  );
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (nuevaContrasena && nuevaContrasena.trim().length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await adminApi.setClinicAccess(clinic.id, {
        accesoPortal: acceso,
        modulosHabilitados: habilitados,
        nuevaContrasena: nuevaContrasena.trim() || undefined,
      });
      const msg = nuevaContrasena
        ? keaSyncMessage(res.keaSync, 'Permisos y contraseña actualizados')
        : { text: 'Permisos de acceso actualizados.', type: 'success' };
      onNotify(msg.text, msg.type);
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
      title="Permisos de acceso"
      subtitle={clinic.nombre}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Guardando...' : 'Guardar permisos'}</Button>
        </>
      )}
    >
      {error && <div className="mb-4"><ErrorState message={error} /></div>}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 px-4">
        <Toggle
          checked={acceso}
          onChange={setAcceso}
          label="Acceso al portal"
          description="Si se desactiva, ni la veterinaria ni sus veterinarios asociados pueden iniciar sesión."
        />
      </div>

      <h4 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Módulos habilitados</h4>
      <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 px-4 divide-y divide-slate-100 dark:divide-slate-800 ${!acceso ? 'opacity-50 pointer-events-none' : ''}`}>
        {modulos.map((m) => (
          <Toggle
            key={m.id}
            checked={habilitados[m.id]}
            onChange={(v) => setHabilitados((h) => ({ ...h, [m.id]: v }))}
            label={m.label}
          />
        ))}
      </div>

      <h4 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Restablecer contraseña</h4>
      <Field
        label="Nueva contraseña / PIN"
        hint={clinic.tieneContrasena ? 'La cuenta ya tiene contraseña. Déjalo vacío para conservarla.' : 'La cuenta no tiene contraseña configurada.'}
      >
        <TextInput type="text" value={nuevaContrasena} onChange={(e) => setNuevaContrasena(e.target.value)} placeholder="Mínimo 4 caracteres" autoComplete="new-password" />
      </Field>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Modal: activar / inactivar
// ---------------------------------------------------------------------------
function ModalEstadoVeterinaria({ clinic, onClose, onSaved, onNotify }) {
  const inactivar = (clinic.estado || 'activo') === 'activo';
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await adminApi.setClinicStatus(clinic.id, inactivar ? 'inactivo' : 'activo', motivo);
      const msg = keaSyncMessage(res.keaSync, inactivar ? 'Veterinaria inactivada' : 'Veterinaria reactivada');
      onNotify(msg.text, msg.type);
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
      size="sm"
      title={inactivar ? 'Inactivar veterinaria' : 'Reactivar veterinaria'}
      subtitle={clinic.nombre}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button variant={inactivar ? 'danger' : 'success'} onClick={save} disabled={saving}>
            {saving ? 'Guardando...' : (inactivar ? 'Inactivar' : 'Reactivar')}
          </Button>
        </>
      )}
    >
      {error && <div className="mb-4"><ErrorState message={error} /></div>}
      {inactivar ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            La veterinaria y sus {clinic.veterinariosAsociados?.length || 0} veterinario(s) asociado(s) no podrán iniciar sesión.
            Sus pacientes y solicitudes se conservan.
          </p>
          <Field label="Motivo (se le mostrará al intentar ingresar)">
            <TextInput value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Cartera vencida" />
          </Field>
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          La veterinaria podrá volver a iniciar sesión.
          {clinic.adminControl?.motivo ? ` Motivo de la inactivación: ${clinic.adminControl.motivo}.` : ''}
        </p>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Modal: detalle completo de una veterinaria
// ---------------------------------------------------------------------------
function InfoRow({ label, value }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="text-sm text-slate-800 dark:text-slate-100 break-words">{value || '—'}</div>
    </div>
  );
}

function ModalDetalleVeterinaria({ clinicId, modulos, onClose, onChanged, onNotify, puedeEditar = true, esAdminPrincipal = true }) {
  const { data, loading, error, reload } = useAdminData(() => adminApi.getClinicDetail(clinicId), [clinicId]);
  const [tab, setTab] = useState('info');
  const [subModal, setSubModal] = useState(null);

  const afterSave = () => {
    setSubModal(null);
    reload();
    onChanged();
  };

  const clinic = data?.clinic;
  const tabs = [
    { id: 'info', label: 'Información' },
    { id: 'veterinarios', label: `Veterinarios (${data?.veterinarios.length ?? 0})` },
    { id: 'pacientes', label: `Pacientes (${data?.pacientes.length ?? 0})` },
    { id: 'solicitudes', label: `Solicitudes (${data?.solicitudes.length ?? 0})` },
  ];

  return (
    <>
      <Modal
        open
        size="xl"
        title={clinic?.nombre || 'Veterinaria'}
        subtitle={clinic ? `${tipoCliente(clinic).largo} · NIT ${clinic.nit || clinic.cedula || '—'}` : ''}
        onClose={onClose}
      >
        {loading && !data && <LoadingState />}
        {error && <ErrorState message={error} onRetry={() => reload()} />}
        {clinic && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <EstadoBadge estado={clinic.estado} />
              {clinic.accesoPortal ? <Badge color="mint">Acceso al portal</Badge> : <Badge color="red">Sin acceso al portal</Badge>}
              <Badge color={clinic.estadoCartera === 'Habilitado' ? 'green' : 'amber'}>Cartera: {clinic.estadoCartera || '—'}</Badge>
              <div className="flex-1" />
              {puedeEditar && <Button size="sm" variant="secondary" onClick={() => setSubModal('editar')}>✏️ Editar</Button>}
              {esAdminPrincipal && <Button size="sm" variant="secondary" onClick={() => setSubModal('permisos')}>🔑 Permisos de acceso</Button>}
              {puedeEditar && (
                <Button size="sm" variant={(clinic.estado || 'activo') === 'activo' ? 'danger' : 'success'} onClick={() => setSubModal('estado')}>
                  {(clinic.estado || 'activo') === 'activo' ? 'Inactivar' : 'Reactivar'}
                </Button>
              )}
            </div>

            {clinic.adminControl?.estado === 'inactivo' && clinic.adminControl?.motivo && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
                Inactivada por {clinic.adminControl.actualizadoPor || 'el administrador'} el {formatDate(clinic.adminControl.actualizadoEn)}: {clinic.adminControl.motivo}
              </div>
            )}

            <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-2 text-sm font-bold whitespace-nowrap border-b-2 -mb-px cursor-pointer ${
                    tab === t.id ? 'border-[#6F2BCC] text-[#2B017C] dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'info' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                <InfoRow label="Director médico" value={clinic.directorMedico?.nombre} />
                <InfoRow label="Teléfono director" value={clinic.directorMedico?.telefono} />
                <InfoRow label="Responsable de pagos" value={clinic.administrativa?.nombreResponsable} />
                <InfoRow label="Teléfono de pagos" value={clinic.administrativa?.telefonoPagos} />
                <InfoRow label="Ciudad" value={clinic.recoleccion?.ciudad} />
                <InfoRow label="Dirección de recolección" value={clinic.recoleccion?.direccionFisica} />
                <InfoRow label="Correo de facturación" value={clinic.correos?.facturacion} />
                <InfoRow label="Correo de resultados" value={clinic.correos?.resultados} />
                <InfoRow label="Tipo de pago" value={clinic.tipoPago} />
                <InfoRow label="Sedes" value={(clinic.sedes || []).map((s) => s.nombreSede).join(', ')} />
                <InfoRow label="Capacitación OSD" value={clinic.capacitacionOSD} />
                <InfoRow label="Frecuencia PCR mensual" value={clinic.frecuenciaPcrMensual} />
                <InfoRow label="Especialidades" value={(clinic.especialistas || []).join(', ') || clinic.especialidad} />
                <InfoRow label="¿Cómo conoció OSD?" value={clinic.medioConocisteOSD} />
                <InfoRow label="Contraseña configurada" value={clinic.tieneContrasena ? 'Sí' : 'No'} />
                <InfoRow label="Registro Kea" value={clinic.keaRecordId ? `#${clinic.keaRecordId}` : 'Solo portal'} />
                {clinic.observacionesAdmin && (
                  <div className="sm:col-span-2 lg:col-span-3"><InfoRow label="Notas internas" value={clinic.observacionesAdmin} /></div>
                )}
                {clinic.adminControl?.modulosHabilitados && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Módulos</div>
                    <div className="flex flex-wrap gap-1.5">
                      {modulos.map((m) => (
                        <Badge key={m.id} color={clinic.adminControl.modulosHabilitados[m.id] === false ? 'red' : 'green'}>
                          {clinic.adminControl.modulosHabilitados[m.id] === false ? '✕' : '✓'} {m.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'veterinarios' && (
              <DataTable
                rowKey={(v) => v.id}
                rows={data.veterinarios}
                emptyText="Esta veterinaria no tiene veterinarios asociados."
                columns={[
                  { key: 'nombre', label: 'Nombre', render: (v) => <span className="font-bold">{v.nombre}</span> },
                  { key: 'tp', label: 'Tarjeta prof.', render: (v) => v.tarjetaProfesional || '—' },
                  { key: 'rol', label: 'Rol', render: (v) => v.rolNombre || v.rol || '—' },
                  { key: 'email', label: 'Correo', render: (v) => v.email || '—' },
                  { key: 'estado', label: 'Estado', render: (v) => <EstadoBadge estado={v.estado} /> },
                ]}
              />
            )}

            {tab === 'pacientes' && (
              <DataTable
                rowKey={(p) => p.id}
                rows={data.pacientes}
                emptyText="Sin pacientes registrados."
                columns={[
                  { key: 'id', label: 'Código', render: (p) => <span className="font-mono text-xs">{p.id}</span> },
                  { key: 'nombre', label: 'Paciente', render: (p) => <span className="font-bold">{p.nombre}</span> },
                  { key: 'especie', label: 'Especie / raza', render: (p) => `${p.especie} · ${p.raza}` },
                  { key: 'propietario', label: 'Tutor' },
                  { key: 'estadoMuestra', label: 'Última muestra', render: (p) => p.estadoMuestra || '—' },
                  { key: 'estado', label: 'Estado', render: (p) => <Badge>{p.estado}</Badge> },
                ]}
              />
            )}

            {tab === 'solicitudes' && (
              <DataTable
                rowKey={(s) => s.codigo}
                rows={data.solicitudes}
                emptyText="Sin solicitudes registradas."
                columns={[
                  { key: 'codigo', label: 'Código', render: (s) => <span className="font-mono text-xs">{s.codigo}</span> },
                  { key: 'fecha', label: 'Fecha', render: (s) => formatDate(s.fechaCreacion) },
                  { key: 'paciente', label: 'Paciente', render: (s) => s.pacienteNombre || s.pacienteCodigo || '—' },
                  { key: 'perfil', label: 'Perfil', render: (s) => s.perfil || '—' },
                  { key: 'estado', label: 'Estado', render: (s) => <SolicitudEstadoBadge solicitud={s} /> },
                ]}
              />
            )}
          </div>
        )}
      </Modal>

      {clinic && subModal === 'editar' && (
        <ModalEditarVeterinaria clinic={clinic} onClose={() => setSubModal(null)} onSaved={afterSave} onNotify={onNotify} />
      )}
      {clinic && subModal === 'permisos' && (
        <ModalPermisosAcceso clinic={clinic} modulos={modulos} onClose={() => setSubModal(null)} onSaved={afterSave} onNotify={onNotify} />
      )}
      {clinic && subModal === 'estado' && (
        <ModalEstadoVeterinaria clinic={clinic} onClose={() => setSubModal(null)} onSaved={afterSave} onNotify={onNotify} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Vista principal
// ---------------------------------------------------------------------------
export default function VistaVeterinariasAdmin({ catalog, onNotify, puedeEditar = true, esAdminPrincipal = true }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const debouncedSearch = useDebounced(search);

  const { data, loading, error, reload } = useAdminData(
    () => adminApi.getClinics({ search: debouncedSearch, type, status }),
    [debouncedSearch, type, status]
  );
  const rows = data || [];
  const { page, setPage, totalPages, pageRows } = usePaged(rows);
  const modulos = catalog?.modulos || [];

  // Sincronización completa con Kea (toda la tabla VETERINARIA)
  const [sync, setSync] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const syncRunning = syncing || Boolean(sync?.running);

  useEffect(() => {
    let alive = true;
    adminApi.getClinicsSyncStatus().then((s) => { if (alive) setSync(s); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // Si al abrir la vista ya hay una sincronización en curso (la del arranque o la programada), se sigue su avance
  useEffect(() => {
    if (!sync?.running || syncing) return undefined;
    const t = setTimeout(async () => {
      try {
        const s = await adminApi.getClinicsSyncStatus();
        setSync(s);
        if (!s.running) reload();
      } catch (_) { /* se reintenta al volver a abrir la vista */ }
    }, 4000);
    return () => clearTimeout(t);
  }, [sync, syncing, reload]);

  const sincronizar = async () => {
    setSyncing(true);
    try {
      const res = await adminApi.syncClinics();
      setSync(res);
      if (res.ok) {
        onNotify(`Sincronizado con Kea: ${res.read} veterinarias leídas, ${res.added} nuevas en el portal.`, 'success');
      } else {
        onNotify(`No se pudo sincronizar con Kea: ${res.error || res.message || 'error desconocido'}`, 'warning');
      }
      reload();
    } catch (err) {
      onNotify(`No se pudo sincronizar con Kea: ${err.message}`, 'error');
      adminApi.getClinicsSyncStatus().then(setSync).catch(() => {});
    } finally {
      setSyncing(false);
    }
  };

  const syncLine = (() => {
    if (syncRunning) return 'Sincronizando con Kea… leyendo todas las veterinarias, puede tardar un minuto.';
    if (!sync?.finishedAt) return 'Aún no hay una sincronización completa con Kea en esta sesión del servidor.';
    const cuando = new Date(sync.finishedAt).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    if (sync.ok === false) return `Última sincronización con Kea falló (${cuando}): ${sync.error}`;
    return `Última sincronización con Kea: ${cuando} · ${sync.keaTotal} en Kea · ${sync.localTotal} en el portal`;
  })();

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Veterinarias y clientes"
        subtitle="Todas las veterinarias y médicos independientes registrados en la plataforma."
        actions={(
          <div className="flex flex-wrap gap-2">
            {puedeEditar && (
              <Button variant="secondary" onClick={sincronizar} disabled={syncRunning}>
                {syncRunning ? '⟳ Sincronizando…' : '⟳ Sincronizar con Kea'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => reload()} disabled={loading}>↻ Actualizar</Button>
          </div>
        )}
      />
      <p className={`-mt-3 mb-4 text-xs ${sync?.ok === false && !syncRunning ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
        {syncLine}
      </p>

      <Card>
        <div className={FILTER_BAR}>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nombre, NIT, ciudad, correo o veterinario..." />
          <Select
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'Todos los tipos' },
              { value: 'veterinaria', label: 'Veterinarias' },
              { value: 'laboratorio_aliado', label: 'Laboratorios aliados' },
              { value: 'independiente', label: 'Independientes' },
            ]}
          />
          <Select
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Todos los estados' },
              { value: 'activo', label: 'Activos' },
              { value: 'inactivo', label: 'Inactivos' },
            ]}
          />
        </div>

        {error && <div className="p-4"><ErrorState message={error} onRetry={() => reload()} /></div>}
        {loading && !data ? <LoadingState /> : (
          <>
            <DataTable
              rowKey={(c) => c.id}
              rows={pageRows}
              onRowClick={(c) => setSelectedId(c.id)}
              emptyText="No se encontraron veterinarias con esos filtros."
              columns={[
                {
                  key: 'nombre',
                  label: 'Cliente',
                  render: (c) => (
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[#6F2BCC]/10 flex items-center justify-center shrink-0">{tipoCliente(c).icon}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate max-w-[260px]">{c.nombre}</div>
                        <div className="text-xs text-slate-500">NIT {c.nit || c.cedula || '—'}</div>
                      </div>
                    </div>
                  ),
                },
                { key: 'tipo', label: 'Tipo', render: (c) => <Badge color={tipoCliente(c).color}>{tipoCliente(c).label}</Badge> },
                { key: 'ciudad', label: 'Ciudad', render: (c) => c.recoleccion?.ciudad || '—' },
                { key: 'vets', label: 'Veterinarios', className: 'text-center tabular-nums', render: (c) => c.totalVeterinarios },
                { key: 'pac', label: 'Pacientes', className: 'text-center tabular-nums', render: (c) => c.totalPacientes },
                { key: 'sol', label: 'Solicitudes', className: 'text-center tabular-nums', render: (c) => c.totalSolicitudes },
                {
                  key: 'estado',
                  label: 'Estado',
                  render: (c) => (
                    <div className="flex flex-col gap-1 items-start">
                      <EstadoBadge estado={c.estado} />
                      {!c.accesoPortal && <Badge color="red">Sin acceso</Badge>}
                    </div>
                  ),
                },
              ]}
            />
            <Pagination page={page} totalPages={totalPages} setPage={setPage} total={rows.length} />
          </>
        )}
      </Card>

      {selectedId && (
        <ModalDetalleVeterinaria
          clinicId={selectedId}
          modulos={modulos}
          onClose={() => setSelectedId(null)}
          onChanged={() => reload()}
          onNotify={onNotify}
          puedeEditar={puedeEditar}
          esAdminPrincipal={esAdminPrincipal}
        />
      )}
    </div>
  );
}
