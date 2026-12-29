import React, { useMemo, useState } from 'react';
import {
  PageHeader, Card, Button, Badge, EstadoBadge, StatCard, DataTable, Modal, Field, TextInput, Select,
  SearchInput, LoadingState, ErrorState, useAdminData, usePaged, Pagination, FILTER_BAR, formatDate,
} from './AdminUI.jsx';
import EditorPermisos from './PermisosPersonalAdmin.jsx';
import { adminApi } from '../services/adminApi.js';

const FORM_VACIO = { nombre: '', usuario: '', email: '', telefono: '', cargo: 'laboratorio', notas: '', permisos: null, password: '' };

/** Contraseña aleatoria de 12 caracteres con letras y números (sin caracteres que se confunden) */
function generarContrasena() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const numeros = '23456789';
  const todos = letras + numeros;
  const r = new Uint32Array(12);
  crypto.getRandomValues(r);
  const chars = [...r].map((n, i) => (i === 0 ? letras : i === 1 ? numeros : todos)[n % (i === 0 ? letras.length : i === 1 ? numeros.length : todos.length)]);
  return chars.sort(() => (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 1 : -1)).join('');
}

const passwordValida = (p) => p.length >= 8 && /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(p) && /\d/.test(p);

function CampoContrasena({ value, onChange, label = 'Contraseña' }) {
  const [ver, setVer] = useState(false);
  return (
    <Field label={label} hint="Mínimo 8 caracteres, con letras y números. Compártela con la persona por un medio seguro.">
      <div className="flex gap-2">
        <TextInput
          type={ver ? 'text' : 'password'}
          value={value}
          autoComplete="new-password"
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0"
        />
        <Button variant="secondary" size="sm" onClick={() => setVer((v) => !v)}>{ver ? 'Ocultar' : 'Ver'}</Button>
        <Button variant="secondary" size="sm" onClick={() => { onChange(generarContrasena()); setVer(true); }}>Generar</Button>
      </div>
    </Field>
  );
}

/** Crear o editar: datos, cargo y permisos por módulo */
function ModalUsuario({ usuario, catalog, onClose, onSaved, onNotify }) {
  const nuevo = !usuario;
  const cargoInicial = usuario?.cargo || FORM_VACIO.cargo;
  const [form, setForm] = useState(() => (nuevo
    ? { ...FORM_VACIO, permisos: { ...(catalog.cargos.find((c) => c.id === cargoInicial)?.permisos || {}) } }
    : { nombre: usuario.nombre, usuario: usuario.usuario, email: usuario.email || '', telefono: usuario.telefono || '', cargo: cargoInicial, notas: usuario.notas || '', permisos: { ...(usuario.permisos || {}) } }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Al crear, el cargo trae sus permisos sugeridos; al editar se conservan los que ya tiene
  const cambiarCargo = (cargo) => setForm((f) => ({
    ...f,
    cargo,
    ...(nuevo ? { permisos: { ...(catalog.cargos.find((c) => c.id === cargo)?.permisos || {}) } } : {}),
  }));
  const aplicarPlantilla = () => setForm((f) => ({ ...f, permisos: { ...(catalog.cargos.find((c) => c.id === f.cargo)?.permisos || {}) } }));

  const incompleto = !form.nombre.trim() || !form.usuario.trim() || (nuevo && !passwordValida(form.password));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const datos = { nombre: form.nombre, usuario: form.usuario, email: form.email, telefono: form.telefono, cargo: form.cargo, notas: form.notas, permisos: form.permisos };
      if (nuevo) await adminApi.createInternalUser({ ...datos, password: form.password });
      else await adminApi.updateInternalUser(usuario.id, datos);
      onNotify(nuevo ? `Usuario ${form.usuario} creado` : `Usuario ${form.usuario} actualizado`);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const totalModulos = Object.keys(form.permisos || {}).length;

  return (
    <Modal
      open
      size="lg"
      title={nuevo ? 'Nuevo usuario interno' : `Editar ${usuario.nombre}`}
      subtitle={nuevo ? 'Personal de OSD con acceso al panel' : usuario.usuario}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving || incompleto}>{saving ? 'Guardando…' : nuevo ? 'Crear usuario' : 'Guardar cambios'}</Button>
        </>
      )}
    >
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!incompleto && !saving) save(); }}>
        {error && <ErrorState message={error} />}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nombre completo"><TextInput value={form.nombre} onChange={set('nombre')} /></Field>
          <Field label="Usuario" hint="Con este usuario (o el correo) entra por el login del portal.">
            <TextInput value={form.usuario} autoCapitalize="none" spellCheck={false} onChange={(e) => setForm((f) => ({ ...f, usuario: e.target.value.toLowerCase().replace(/\s/g, '') }))} placeholder="ana.perez" />
          </Field>
          <Field label="Correo"><TextInput type="email" value={form.email} onChange={set('email')} placeholder="ana@empresa.com" /></Field>
          <Field label="Teléfono"><TextInput value={form.telefono} onChange={set('telefono')} /></Field>
          <Field label="Cargo">
            <Select className="w-full" value={form.cargo} onChange={cambiarCargo} options={catalog.cargos.map((c) => ({ value: c.id, label: c.label }))} />
          </Field>
          <Field label="Notas"><TextInput value={form.notas} onChange={set('notas')} placeholder="Opcional" /></Field>
        </div>

        {nuevo && <CampoContrasena value={form.password} onChange={(password) => setForm((f) => ({ ...f, password }))} label="Contraseña inicial" />}

        <section>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Permisos en el panel ({totalModulos} módulo{totalModulos === 1 ? '' : 's'})</h4>
              <p className="text-[11px] text-slate-400">Contraseñas de clientes, Logística, Mensajeros y Usuarios quedan siempre solo para el administrador principal.</p>
            </div>
            <Button variant="ghost" size="sm" onClick={aplicarPlantilla}>Usar los del cargo</Button>
          </div>
          <EditorPermisos modules={catalog.modules} value={form.permisos || {}} onChange={(permisos) => setForm((f) => ({ ...f, permisos }))} />
        </section>
      </form>
    </Modal>
  );
}

function ModalContrasena({ usuario, onClose, onSaved, onNotify }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await adminApi.setInternalUserPassword(usuario.id, password);
      onNotify(`Contraseña de ${usuario.usuario} actualizada. Sus sesiones abiertas se cerraron.`);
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
      title="Cambiar contraseña"
      subtitle={`${usuario.nombre} · ${usuario.usuario}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving || !passwordValida(password)}>{saving ? 'Guardando…' : 'Guardar contraseña'}</Button>
        </>
      )}
    >
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (passwordValida(password) && !saving) save(); }}>
        {error && <ErrorState message={error} />}
        <CampoContrasena value={password} onChange={setPassword} label="Contraseña nueva" />
        <p className="text-xs text-slate-500">Al guardar se cierran las sesiones que tenga abiertas y se quita cualquier bloqueo temporal por intentos fallidos.</p>
      </form>
    </Modal>
  );
}

function ModalEstado({ usuario, estado, onClose, onSaved, onNotify }) {
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const bloquear = estado === 'bloqueado';
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await adminApi.setInternalUserStatus(usuario.id, estado, motivo);
      onNotify(bloquear ? `${usuario.usuario} bloqueado` : `${usuario.usuario} desactivado`);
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
      title={bloquear ? 'Bloquear usuario' : 'Desactivar usuario'}
      subtitle={`${usuario.nombre} · ${usuario.usuario}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button variant="danger" onClick={save} disabled={saving || (bloquear && !motivo.trim())}>{saving ? 'Guardando…' : bloquear ? 'Bloquear' : 'Desactivar'}</Button>
        </>
      )}
    >
      <div className="space-y-4">
        {error && <ErrorState message={error} />}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {bloquear
            ? 'No podrá entrar al portal hasta que lo desbloquees. Verá el motivo al intentar ingresar.'
            : 'La cuenta queda inactiva (por ejemplo, si la persona ya no trabaja en OSD). Puedes reactivarla cuando quieras.'}
          {' '}Sus sesiones abiertas se cierran de inmediato.
        </p>
        {bloquear && (
          <Field label="Motivo">
            <TextInput value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Revisión de accesos" />
          </Field>
        )}
      </div>
    </Modal>
  );
}

/**
 * Usuarios internos de OSD: cuentas propias del portal con permisos por módulo, bloqueo,
 * cambio de contraseña y edición de datos. Entran por el login del portal con usuario o correo.
 */
export default function VistaUsuariosAdmin({ onNotify }) {
  const usuarios = useAdminData(() => adminApi.getInternalUsers());
  const catalog = useAdminData(() => adminApi.getInternalUsersCatalog());
  const [q, setQ] = useState('');
  const [cargo, setCargo] = useState('');
  const [estado, setEstado] = useState('');
  const [modal, setModal] = useState(null); // { tipo: 'usuario'|'password'|'estado', usuario?, estado? }
  const [ocupado, setOcupado] = useState(false);

  const lista = usuarios.data || [];
  const cargos = catalog.data?.cargos || [];
  const modulos = catalog.data?.modules || [];
  const nombreCargo = (id) => cargos.find((c) => c.id === id)?.label || id || '—';

  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lista.filter((u) => (
      (!t || [u.nombre, u.usuario, u.email, u.telefono].some((v) => String(v || '').toLowerCase().includes(t)))
      && (!cargo || u.cargo === cargo)
      && (!estado || u.estado === estado)
    ));
  }, [lista, q, cargo, estado]);
  const paged = usePaged(filtrados, 25);

  const cerrarYRecargar = () => { setModal(null); usuarios.reload(); };

  const reactivar = async (u) => {
    setOcupado(true);
    try {
      await adminApi.setInternalUserStatus(u.id, 'activo');
      onNotify(`${u.usuario} ${u.estado === 'activo' ? 'ya puede volver a intentar' : u.estado === 'bloqueado' ? 'desbloqueado' : 'reactivado'}`);
      usuarios.reload();
    } catch (err) {
      onNotify(err.message, 'error');
    } finally {
      setOcupado(false);
    }
  };

  const columnas = [
    {
      key: 'usuario',
      label: 'Usuario',
      render: (u) => (
        <div className="min-w-0">
          <div className="font-extrabold text-slate-900 dark:text-white">{u.nombre}</div>
          <div className="text-xs text-slate-500">{u.usuario}{u.email ? ` · ${u.email}` : ''}</div>
        </div>
      ),
    },
    { key: 'cargo', label: 'Cargo', render: (u) => <Badge color="purple">{nombreCargo(u.cargo)}</Badge> },
    {
      key: 'permisos',
      label: 'Módulos',
      render: (u) => {
        const ids = Object.keys(u.permisos || {});
        if (!ids.length) return <span className="text-xs text-slate-400">Sin acceso</span>;
        return (
          <div className="flex flex-wrap gap-1 justify-end md:justify-start max-w-[320px]">
            {modulos.filter((m) => u.permisos[m.id]).map((m) => (
              <Badge key={m.id} color={u.permisos[m.id] === 'editar' ? 'mint' : 'slate'} title={u.permisos[m.id] === 'editar' ? 'Puede editar' : 'Solo consulta'}>
                {m.label}{u.permisos[m.id] === 'editar' ? ' ✎' : ''}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (u) => (
        <span className="inline-flex flex-wrap gap-1" title={u.motivoBloqueo || undefined}>
          <EstadoBadge estado={u.estado} />
          {u.bloqueoTemporal && <Badge color="amber" title="5 intentos fallidos: espera 15 minutos o cámbiale la contraseña">Intentos fallidos</Badge>}
        </span>
      ),
    },
    { key: 'ultimoAcceso', label: 'Último acceso', render: (u) => <span className="whitespace-nowrap text-xs">{u.ultimoAcceso ? formatDate(u.ultimoAcceso) : 'Nunca'}</span> },
    {
      key: 'acciones',
      label: '',
      render: (u) => (
        <div className="flex flex-wrap gap-1.5 justify-end" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="secondary" onClick={() => setModal({ tipo: 'usuario', usuario: u })}>Editar</Button>
          <Button size="sm" variant="secondary" onClick={() => setModal({ tipo: 'password', usuario: u })}>Contraseña</Button>
          {u.estado === 'activo' && u.bloqueoTemporal && (
            <Button size="sm" variant="success" disabled={ocupado} onClick={() => reactivar(u)}>Quitar bloqueo temporal</Button>
          )}
          {u.estado === 'activo' && (
            <>
              <Button size="sm" variant="danger" onClick={() => setModal({ tipo: 'estado', usuario: u, estado: 'bloqueado' })}>Bloquear</Button>
              <Button size="sm" variant="secondary" onClick={() => setModal({ tipo: 'estado', usuario: u, estado: 'inactivo' })}>Desactivar</Button>
            </>
          )}
          {u.estado !== 'activo' && (
            <Button size="sm" variant="success" disabled={ocupado} onClick={() => reactivar(u)}>{u.estado === 'bloqueado' ? 'Desbloquear' : 'Reactivar'}</Button>
          )}
        </div>
      ),
    },
  ];

  const error = usuarios.error || catalog.error;
  const cargando = (!usuarios.data && usuarios.loading) || (!catalog.data && catalog.loading);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Usuarios"
        subtitle="Personal de OSD con acceso al panel: datos, permisos por módulo, bloqueos y contraseñas. Entran por el login del portal con su usuario o correo."
        actions={(
          <>
            <Button variant="secondary" onClick={() => usuarios.reload()} disabled={usuarios.loading}>↻ Actualizar</Button>
            <Button onClick={() => setModal({ tipo: 'usuario' })} disabled={!catalog.data}>+ Nuevo usuario</Button>
          </>
        )}
      />

      {error && <ErrorState message={error} onRetry={() => { usuarios.reload(); catalog.reload(); }} />}
      {cargando && <LoadingState text="Cargando usuarios…" />}

      {usuarios.data && catalog.data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard label="Total" value={lista.length} accent="slate" onClick={() => setEstado('')} />
            <StatCard label="Activos" value={lista.filter((u) => u.estado === 'activo').length} accent="mint" onClick={() => setEstado('activo')} />
            <StatCard label="Bloqueados" value={lista.filter((u) => u.estado === 'bloqueado').length} accent="amber" onClick={() => setEstado('bloqueado')} />
            <StatCard label="Inactivos" value={lista.filter((u) => u.estado === 'inactivo').length} accent="red" onClick={() => setEstado('inactivo')} />
          </div>

          <Card>
            <div className={FILTER_BAR}>
              <SearchInput value={q} onChange={setQ} placeholder="Buscar por nombre, usuario, correo o teléfono..." />
              <Select value={cargo} onChange={setCargo} options={[{ value: '', label: 'Todos los cargos' }, ...cargos.map((c) => ({ value: c.id, label: c.label }))]} />
              <Select
                value={estado}
                onChange={setEstado}
                options={[
                  { value: '', label: 'Todos los estados' },
                  { value: 'activo', label: 'Activos' },
                  { value: 'bloqueado', label: 'Bloqueados' },
                  { value: 'inactivo', label: 'Inactivos' },
                ]}
              />
            </div>
            <DataTable
              columns={columnas}
              rows={paged.pageRows}
              rowKey={(u) => u.id}
              onRowClick={(u) => setModal({ tipo: 'usuario', usuario: u })}
              emptyText={lista.length ? 'No hay usuarios con esos filtros.' : 'Aún no hay usuarios internos. Crea el primero con «+ Nuevo usuario».'}
            />
            <Pagination page={paged.page} totalPages={paged.totalPages} setPage={paged.setPage} total={filtrados.length} />
          </Card>
        </>
      )}

      {modal?.tipo === 'usuario' && catalog.data && (
        <ModalUsuario usuario={modal.usuario} catalog={catalog.data} onClose={() => setModal(null)} onSaved={cerrarYRecargar} onNotify={onNotify} />
      )}
      {modal?.tipo === 'password' && (
        <ModalContrasena usuario={modal.usuario} onClose={() => setModal(null)} onSaved={cerrarYRecargar} onNotify={onNotify} />
      )}
      {modal?.tipo === 'estado' && (
        <ModalEstado usuario={modal.usuario} estado={modal.estado} onClose={() => setModal(null)} onSaved={cerrarYRecargar} onNotify={onNotify} />
      )}
    </div>
  );
}
