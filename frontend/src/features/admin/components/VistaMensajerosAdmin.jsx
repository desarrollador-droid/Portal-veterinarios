import React, { useState } from 'react';
import {
  PageHeader, Card, Button, Badge, DataTable, Modal, Field, TextInput, Select,
  SearchInput, LoadingState, ErrorState, useAdminData, usePaged, Pagination, FILTER_BAR,
} from './AdminUI.jsx';
import { adminApi } from '../services/adminApi.js';

const ROLES = ['mensajero', 'supervisor', 'laboratorio', 'validacion', 'facturacion', 'cartera', 'contabilidad', 'comercial', 'gerencia'];
const ALTA_VACIA = { usuario: '', nombre_kea: '', pin: '', roles: ['mensajero'] };

const listaRoles = (rol) => String(rol || 'mensajero').split(',').map((r) => r.trim()).filter(Boolean);
const soloMensajero = (roles) => roles.length === 1 && roles[0] === 'mensajero';
const soloDigitos = (v) => v.replace(/\D/g, '').slice(0, 6);

function SelectorRoles({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ROLES.map((r) => {
        const activo = value.includes(r);
        return (
          <button
            key={r}
            type="button"
            aria-pressed={activo}
            onClick={() => onChange(activo ? value.filter((x) => x !== r) : [...value, r])}
            className={`px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${activo ? 'bg-[#6F2BCC] border-[#6F2BCC] text-white' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
          >
            {r}
          </button>
        );
      })}
    </div>
  );
}

export default function VistaMensajerosAdmin({ onNotify }) {
  const estado = useAdminData(() => adminApi.mensajerosUsuarios('estado'));
  const registro = useAdminData(() => adminApi.mensajerosUsuarios('registro'));
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null); // { tipo: 'alta'|'pin'|'rol'|'desactivar', usuario, ... }
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const [filtroRol, setFiltroRol] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const usuarios = estado.data?.usuarios || [];
  const filtrados = usuarios.filter((u) => (
    `${u.usuario} ${u.nombre_kea} ${u.rol}`.toLowerCase().includes(q.trim().toLowerCase())
    && (!filtroRol || listaRoles(u.rol).includes(filtroRol))
    && (!filtroEstado
      || (filtroEstado === 'activo' && u.activo && !u.bloqueado)
      || (filtroEstado === 'inactivo' && !u.activo)
      || (filtroEstado === 'bloqueado' && u.bloqueado))
  ));
  const log = usePaged(registro.data?.registro || [], 15);

  const abrir = (datos) => { setError(''); setModal(datos); };
  const cambiar = (datos) => setModal((m) => ({ ...m, ...datos }));

  const ejecutar = async (accion, datos, aviso) => {
    setOcupado(true);
    setError('');
    try {
      await adminApi.mensajerosUsuarios(accion, datos);
      onNotify(aviso);
      setModal(null);
      estado.reload();
      registro.reload();
    } catch (err) {
      setError(err.message);
      if (!modal) onNotify(err.message, 'error');
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = (e) => {
    e?.preventDefault();
    const { tipo, usuario } = modal;
    if (tipo === 'alta') {
      const { nombre_kea, pin, roles } = modal;
      return ejecutar('alta', { usuario, nombre_kea, pin, roles }, `Usuario ${usuario} creado`);
    }
    if (tipo === 'pin') return ejecutar('pin', { usuario, pin: modal.pin }, `PIN de ${usuario} actualizado`);
    if (tipo === 'rol') return ejecutar('rol', { usuario, roles: modal.roles }, `Roles de ${usuario} actualizados`);
    return ejecutar('desactivar', { usuario }, `${usuario} desactivado`);
  };

  const columnas = [
    {
      key: 'usuario',
      label: 'Usuario',
      render: (u) => (
        <div>
          <div className="font-extrabold">{u.usuario}</div>
          <div className="text-xs text-slate-500">{u.nombre_kea}</div>
        </div>
      ),
    },
    { key: 'rol', label: 'Roles', render: (u) => <div className="flex flex-wrap gap-1 justify-end md:justify-start">{listaRoles(u.rol).map((r) => <Badge key={r} color="purple">{r}</Badge>)}</div> },
    {
      key: 'estado',
      label: 'Estado',
      render: (u) => (
        <span className="inline-flex gap-1">
          {u.activo ? <Badge color="green">● Activo</Badge> : <Badge color="red">● Inactivo</Badge>}
          {u.bloqueado ? <Badge color="amber">Bloqueado</Badge> : null}
        </span>
      ),
    },
    { key: 'avisos', label: 'Avisos', render: (u) => (u.avisos ? `🔔 ${u.avisos}` : '—') },
    { key: 'ultimo_acceso', label: 'Último acceso', render: (u) => u.ultimo_acceso || '—' },
    {
      key: 'acciones',
      label: '',
      render: (u) => (
        <div className="flex flex-wrap gap-1.5 justify-end">
          {u.bloqueado ? <Button size="sm" disabled={ocupado} onClick={() => ejecutar('desbloquear', { usuario: u.usuario }, `${u.usuario} desbloqueado`)}>Desbloquear</Button> : null}
          <Button size="sm" variant="secondary" onClick={() => abrir({ tipo: 'pin', usuario: u.usuario, pin: '' })}>Cambiar PIN</Button>
          <Button size="sm" variant="secondary" onClick={() => abrir({ tipo: 'rol', usuario: u.usuario, roles: listaRoles(u.rol) })}>Roles</Button>
          {u.activo
            ? <Button size="sm" variant="danger" onClick={() => abrir({ tipo: 'desactivar', usuario: u.usuario })}>Desactivar</Button>
            : <Button size="sm" variant="success" disabled={ocupado} onClick={() => ejecutar('activar', { usuario: u.usuario }, `${u.usuario} activado`)}>Activar</Button>}
        </div>
      ),
    },
  ];

  const titulos = { alta: 'Nuevo usuario', pin: 'Cambiar PIN', rol: 'Editar roles', desactivar: 'Desactivar usuario' };
  const incompleto = modal && (
    (modal.tipo === 'alta' && (!modal.usuario || !modal.nombre_kea.trim() || modal.pin.length < 4 || !modal.roles.length))
    || (modal.tipo === 'pin' && modal.pin.length < 4)
    || (modal.tipo === 'rol' && !modal.roles.length)
  );

  return (
    <div>
      <PageHeader
        title="Mensajeros"
        subtitle="Usuarios de la app de mensajeros: acceso, PIN, roles y actividad. Supervisores y mensajeros entran al portal de logística con su usuario y PIN."
        actions={(
          <>
            <Button variant="secondary" onClick={() => { estado.reload(); registro.reload(); }}>Actualizar</Button>
            <Button onClick={() => abrir({ tipo: 'alta', ...ALTA_VACIA })} disabled={!estado.data}>+ Nuevo usuario</Button>
          </>
        )}
      />

      {estado.error && <ErrorState message={estado.error} onRetry={estado.reload} />}
      {!estado.data && estado.loading && <LoadingState />}

      {estado.data && (
        <Card>
          <div className={FILTER_BAR}>
            <SearchInput value={q} onChange={setQ} placeholder="Buscar usuario, nombre o rol..." />
            <Select
              value={filtroRol}
              onChange={setFiltroRol}
              options={[{ value: '', label: 'Todos los roles' }, ...ROLES.map((r) => ({ value: r, label: r }))]}
            />
            <Select
              value={filtroEstado}
              onChange={setFiltroEstado}
              options={[
                { value: '', label: 'Todos los estados' },
                { value: 'activo', label: 'Activos' },
                { value: 'bloqueado', label: 'Bloqueados' },
                { value: 'inactivo', label: 'Inactivos' },
              ]}
            />
          </div>
          <DataTable columns={columnas} rows={filtrados} rowKey={(u) => u.usuario} emptyText="No hay usuarios con esos filtros." />
        </Card>
      )}

      {registro.data && (
        <Card className="mt-6">
          <h2 className="px-4 py-3 text-sm font-extrabold text-[#2B017C] dark:text-white border-b border-slate-100 dark:border-slate-800">Actividad reciente</h2>
          <DataTable
            columns={[
              { key: 'fecha', label: 'Fecha', render: (l) => <span className="whitespace-nowrap">{l.fecha}</span> },
              { key: 'mensajero', label: 'Quién' },
              { key: 'accion', label: 'Acción' },
              { key: 'resultado', label: 'Resultado' },
              { key: 'detalle', label: 'Detalle', render: (l) => l.detalle || '—' },
            ]}
            rows={log.pageRows.map((l, i) => ({ ...l, _k: `${log.page}-${i}` }))}
            rowKey={(l) => l._k}
            emptyText="Sin actividad."
          />
          <Pagination page={log.page} totalPages={log.totalPages} setPage={log.setPage} total={registro.data.registro.length} />
        </Card>
      )}

      <Modal
        open={Boolean(modal)}
        title={titulos[modal?.tipo]}
        subtitle={modal?.tipo !== 'alta' ? modal?.usuario : undefined}
        onClose={() => setModal(null)}
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>Cancelar</Button>
            <Button variant={modal?.tipo === 'desactivar' ? 'danger' : 'primary'} disabled={ocupado || incompleto} onClick={confirmar}>
              {ocupado ? 'Guardando…' : modal?.tipo === 'desactivar' ? 'Desactivar' : 'Guardar'}
            </Button>
          </>
        )}
      >
        {modal && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!incompleto && !ocupado) confirmar(); }}>
            {modal.tipo === 'alta' && (
              <>
                <Field label="Usuario" hint="3 a 30 caracteres: letras, números, punto, guion.">
                  <TextInput value={modal.usuario} autoComplete="off" autoCapitalize="none" onChange={(e) => cambiar({ usuario: e.target.value.toLowerCase().trim() })} />
                </Field>
                <Field label="Roles"><SelectorRoles value={modal.roles} onChange={(roles) => cambiar({ roles, nombre_kea: '' })} /></Field>
                {soloMensajero(modal.roles) ? (
                  <Field label="Mensajero (nombre en Kea)">
                    <Select
                      className="w-full"
                      value={modal.nombre_kea}
                      onChange={(nombre_kea) => cambiar({ nombre_kea })}
                      options={[{ value: '', label: 'Elegir…' }, ...(estado.data?.mensajeros || []).map((n) => ({ value: n, label: n }))]}
                    />
                  </Field>
                ) : (
                  <Field label="Nombre completo"><TextInput value={modal.nombre_kea} onChange={(e) => cambiar({ nombre_kea: e.target.value })} /></Field>
                )}
              </>
            )}
            {(modal.tipo === 'alta' || modal.tipo === 'pin') && (
              <Field label={modal.tipo === 'pin' ? 'Nuevo PIN' : 'PIN'} hint="4 a 6 dígitos.">
                <TextInput type="password" inputMode="numeric" autoComplete="new-password" value={modal.pin} onChange={(e) => cambiar({ pin: soloDigitos(e.target.value) })} />
              </Field>
            )}
            {modal.tipo === 'rol' && <SelectorRoles value={modal.roles} onChange={(roles) => cambiar({ roles })} />}
            {modal.tipo === 'desactivar' && <p className="text-sm text-slate-600 dark:text-slate-300">Se cierra la sesión de <b>{modal.usuario}</b> y se borran sus avisos.</p>}
            {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
            <button type="submit" hidden />
          </form>
        )}
      </Modal>
    </div>
  );
}
