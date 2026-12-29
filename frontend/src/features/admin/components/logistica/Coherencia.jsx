import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Card, Button, Badge, SearchInput, Select, Modal, DataTable, LoadingState, ErrorState,
  usePaged, Pagination, formatMoney, FILTER_BAR,
} from '../AdminUI.jsx';
import { useLogisticaApi } from './apiContext.js';
import { norm } from './utils.js';

/** Cada punto de la revisión: icono + palabra, nunca solo color */
const ESTADO_PUNTO = {
  ok: { icon: '✅', texto: 'Correcto', clase: 'text-emerald-700 dark:text-emerald-300' },
  alerta: { icon: '⚠️', texto: 'Revisar', clase: 'text-amber-700 dark:text-amber-300' },
  error: { icon: '❌', texto: 'No cuadra', clase: 'text-red-700 dark:text-red-300' },
  sin_verificar: { icon: '❔', texto: 'Sin verificar', clase: 'text-slate-500' },
};

const SUGERENCIA = {
  coherente: { color: 'green', texto: 'Coherente' },
  revisar: { color: 'amber', texto: 'Por revisar' },
  no_coherente: { color: 'red', texto: 'No coherente' },
};

const FILTROS = { q: '', sugerencia: '', origen: '' };

const fechaCorta = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 16) : d.toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};
const origenTexto = (o) => (o === 'portal_veterinarios' ? 'Portal' : o === 'formulario_kea' ? 'Formulario Kea' : (o || '—'));

export function SugerenciaBadge({ valor }) {
  const s = SUGERENCIA[valor] || SUGERENCIA.revisar;
  return <Badge color={s.color}>{s.texto}</Badge>;
}

/**
 * Validar coherencia de la solicitud: bandeja de solicitudes en "Orden creada" con la revisión
 * automática contra Kea. Al abrir una se ve el detalle en un modal. La decisión aún no se
 * registra en Kea (el backend avisa con decisionHabilitada).
 */
export default function Coherencia({ onConteo }) {
  const api = useLogisticaApi();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [filtros, setFiltros] = useState(FILTROS);
  const [abierta, setAbierta] = useState(null);
  const alConteo = useRef(onConteo);
  alConteo.current = onConteo;

  const cargar = useCallback(async (force = false) => {
    setCargando(true);
    try {
      const d = await api.coherencia(force);
      setDatos(d);
      setError('');
      alConteo.current?.(d?.total ?? null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [api]);

  useEffect(() => { cargar(); }, [cargar]);

  const filas = useMemo(() => (datos?.solicitudes || []).filter((s) => (
    (!filtros.sugerencia || s.sugerencia === filtros.sugerencia)
    && (!filtros.origen || s.origen === filtros.origen)
    && (!filtros.q || norm([s.codigo, s.veterinariaNombre, s.veterinaria, s.paciente, s.pacienteNombre, s.propietarioNombre, s.perfil, s.perfilNombre, s.ciudad].join(' ')).includes(norm(filtros.q)))
  )), [datos, filtros]);

  const { page, setPage, totalPages, pageRows } = usePaged(filas, 25);

  if (!datos) {
    return error ? <ErrorState message={error} onRetry={() => cargar(true)} /> : <LoadingState text="Revisando solicitudes en Kea…" />;
  }

  const c = datos.conteo || {};
  const chip = (valor, texto, n) => (
    <button
      key={valor || 'todas'}
      type="button"
      aria-pressed={filtros.sugerencia === valor}
      onClick={() => setFiltros((f) => ({ ...f, sugerencia: valor }))}
      className={`shrink-0 px-3 py-2 rounded-xl border text-sm font-bold cursor-pointer ${filtros.sugerencia === valor ? 'border-[#6F2BCC] bg-[#6F2BCC]/10 text-[#6F2BCC] dark:text-[#01FADA]' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}
    >
      {texto} <span className="tabular-nums text-slate-500">({n ?? 0})</span>
    </button>
  );

  return (
    <div>
      <p className="text-sm text-slate-500 mb-3">
        Solicitudes en <b>Orden creada</b>, revisadas automáticamente contra veterinarias, médicos, perfiles y lista de precios de Kea.
        Ábrelas para ver el detalle.
      </p>

      {datos.avisos?.length > 0 && (
        <div role="status" className="mb-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-800 dark:text-amber-200">
          {datos.avisos.map((a) => <div key={a}>⚠️ {a}</div>)}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        {chip('', 'Todas', datos.total)}
        {chip('no_coherente', '❌ No coherentes', c.no_coherente)}
        {chip('revisar', '⚠️ Por revisar', c.revisar)}
        {chip('coherente', '✅ Coherentes', c.coherente)}
      </div>

      <Card>
        <div className={FILTER_BAR}>
          <SearchInput value={filtros.q} onChange={(q) => setFiltros((f) => ({ ...f, q }))} placeholder="Código, veterinaria, paciente o perfil…" />
          <Select
            value={filtros.origen}
            onChange={(origen) => setFiltros((f) => ({ ...f, origen }))}
            options={[
              { value: '', label: 'Todos los orígenes' },
              { value: 'portal_veterinarios', label: 'Portal de veterinarios' },
              { value: 'formulario_kea', label: 'Formulario Kea' },
            ]}
          />
          <Button variant="secondary" disabled={cargando} onClick={() => cargar(true)}>{cargando ? 'Revisando…' : 'Actualizar'}</Button>
        </div>
        {error && <div className="p-3"><ErrorState message={error} onRetry={() => cargar(true)} /></div>}
        <DataTable
          columns={[
            {
              key: 'codigo',
              label: 'Solicitud',
              render: (s) => (
                <div className="min-w-0">
                  <div className="font-bold truncate">{s.codigo}</div>
                  <div className="text-xs text-slate-500">{fechaCorta(s.fechaCreacion)} · {origenTexto(s.origen)}</div>
                </div>
              ),
            },
            {
              key: 'veterinaria',
              label: 'Veterinaria',
              render: (s) => <span className="truncate inline-block max-w-[220px] align-bottom">{s.veterinariaNombre || s.veterinaria || '—'}</span>,
            },
            { key: 'perfil', label: 'Perfil', render: (s) => <span className="truncate inline-block max-w-[200px] align-bottom">{s.perfilNombre || s.perfil || '—'}</span> },
            {
              key: 'revision',
              label: 'Verificaciones',
              // Las 5 del formulario de Kea, en orden; el nombre de cada una va en el texto accesible y al pasar el mouse
              render: (s) => (
                <span className="inline-flex gap-1 whitespace-nowrap">
                  {s.grupos.filter((g) => g.id !== 'otras').map((g) => {
                    const e = ESTADO_PUNTO[g.resultado] || ESTADO_PUNTO.sin_verificar;
                    return <span key={g.id} title={`${g.label}: ${e.texto}`} aria-label={`${g.label}: ${e.texto}`} role="img">{e.icon}</span>;
                  })}
                </span>
              ),
            },
            { key: 'sugerencia', label: 'Sugerencia', render: (s) => <SugerenciaBadge valor={s.sugerencia} /> },
          ]}
          rows={pageRows}
          rowKey={(s) => s.id}
          onRowClick={setAbierta}
          emptyText={datos.total ? 'No hay solicitudes con estos filtros.' : 'No hay solicitudes pendientes de validar.'}
        />
        <Pagination page={page} totalPages={totalPages} setPage={setPage} total={filas.length} />
      </Card>

      <ModalCoherencia
        solicitud={abierta}
        decisionHabilitada={Boolean(datos.decisionHabilitada)}
        onClose={() => setAbierta(null)}
      />
    </div>
  );
}

function Dato({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="text-sm text-slate-800 dark:text-slate-100 break-words">{children || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

const DECISIONES = [
  { id: 'coherente', label: 'Coherente: continuar' },
  { id: 'correccion', label: 'Requiere corrección con el cliente' },
];
const FORM_VACIO = { checks: {}, decision: '', observaciones: '' };

/** Texto con lo que no cuadró, para las observaciones */
const hallazgos = (s) => s.grupos
  .flatMap((g) => g.puntos.filter((p) => p.estado === 'error' || p.estado === 'alerta').map((p) => `- ${p.label}: ${p.detalle}`))
  .join('\n');

function ResultadoAuto({ valor }) {
  const e = ESTADO_PUNTO[valor] || ESTADO_PUNTO.sin_verificar;
  return <span className={`shrink-0 text-xs font-bold whitespace-nowrap ${e.clase}`}><span aria-hidden>{e.icon}</span> {e.texto}</span>;
}

function Puntos({ puntos }) {
  if (!puntos.length) return <p className="text-xs text-slate-400">Sin datos para revisar automáticamente.</p>;
  return (
    <ul className="space-y-1">
      {puntos.map((p) => {
        const e = ESTADO_PUNTO[p.estado] || ESTADO_PUNTO.sin_verificar;
        return (
          <li key={p.id} className="flex items-start gap-2 text-xs">
            <span aria-hidden className="leading-4">{e.icon}</span>
            <span className="min-w-0 break-words">
              <b>{p.label}</b> <span className={`font-bold ${e.clase}`}>({e.texto})</span>
              {p.detalle && <span className="text-slate-600 dark:text-slate-300"> · {p.detalle}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Modal "Validar coherencia de la solicitud": los datos de la solicitud y la sección
 * "Revisión de Logística" igual que en Kea (5 verificaciones, decisión obligatoria y observaciones).
 * Cada verificación trae al lado lo que encontró la revisión automática; la persona decide.
 */
function ModalCoherencia({ solicitud: s, decisionHabilitada, onClose }) {
  const [form, setForm] = useState(FORM_VACIO);
  const [intento, setIntento] = useState(false);
  useEffect(() => { setForm(FORM_VACIO); setIntento(false); }, [s?.id]);

  if (!s) return null;
  const verificaciones = s.grupos.filter((g) => g.id !== 'otras');
  const otras = s.grupos.find((g) => g.id === 'otras');
  const sinMarcar = verificaciones.filter((g) => !form.checks[g.id]);
  const conProblemas = verificaciones.filter((g) => g.resultado === 'error');
  const toggle = (id) => setForm((f) => ({ ...f, checks: { ...f.checks, [id]: !f.checks[id] } }));
  const marcarSugeridas = () => setForm((f) => ({
    ...f,
    checks: Object.fromEntries(verificaciones.map((g) => [g.id, g.resultado === 'ok'])),
  }));
  const agregarHallazgos = () => setForm((f) => ({
    ...f,
    observaciones: [f.observaciones.trim(), hallazgos(s)].filter(Boolean).join('\n'),
  }));
  const registrar = () => {
    setIntento(true);
    // Se conectará con la tarea de Kea; por ahora el botón no está habilitado
  };

  return (
    <Modal
      open
      size="lg"
      title="Validar coherencia de la solicitud"
      subtitle={`${s.codigo} · ${s.veterinariaNombre || s.veterinaria || 'Sin veterinaria'} · ${origenTexto(s.origen)}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cerrar</Button>
          <Button
            onClick={registrar}
            disabled={!decisionHabilitada}
            title={decisionHabilitada ? '' : 'Pendiente de conectar con la tarea de Kea'}
          >
            Registrar decisión
          </Button>
        </>
      )}
    >
      <div className="space-y-6">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h4 className="font-extrabold">Datos de la solicitud</h4>
            <span className="text-xs text-slate-500">Sugerencia automática: <SugerenciaBadge valor={s.sugerencia} /></span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">
            <Dato label="Código">{s.codigo}</Dato>
            <Dato label="Creada">{fechaCorta(s.fechaCreacion)}</Dato>
            <Dato label="Tipo">{s.tipo}</Dato>
            <Dato label="Veterinaria">{[s.veterinariaNombre, s.veterinaria].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Médico veterinario">{[s.veterinarioNombre, s.veterinario].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Sede / zona">{[s.sede, s.zona].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Paciente">{[s.pacienteNombre, s.pacienteEspecie].filter(Boolean).join(' · ') || s.paciente}</Dato>
            <Dato label="Propietario">{[s.propietarioNombre, s.propietario].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Ciudad / modalidad">{[s.ciudad, String(s.modalidad || '').replace(/_/g, ' ')].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Dirección de recolección">{s.direccion}</Dato>
            <Dato label="Celular">{s.telefono}</Dato>
            <Dato label="Correo del reporte">{s.correo}</Dato>
            <Dato label="Perfil">{[s.perfil, s.perfilNombre].filter(Boolean).join(' · ')}</Dato>
            <Dato label="Muestras declaradas">{s.muestrasConfirmadas}</Dato>
            <Dato label="Toma de muestra">{[String(s.fechaToma || '').slice(0, 10), String(s.horaToma || '').slice(0, 5)].filter(Boolean).join(' ')}</Dato>
            <Dato label="Valor bruto / neto">{`${formatMoney(s.valorBruto)} / ${formatMoney(s.valorNeto)}`}</Dato>
            <Dato label="Medio de pago">{s.medioPago}</Dato>
            {s.codigoMuestraOriginal && <Dato label="Muestra original">{s.codigoMuestraOriginal}</Dato>}
          </dl>
          {s.matrizEsperada && <div className="mt-3"><Dato label="Matriz que pide el perfil">{s.matrizEsperada}</Dato></div>}
          {s.agentes && <div className="mt-3"><Dato label="Agentes">{s.agentes}</Dato></div>}
          {s.observaciones && <div className="mt-3"><Dato label="Observaciones de la solicitud">{s.observaciones}</Dato></div>}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#6F2BCC] overflow-hidden">
          <h4 className="px-4 py-2.5 text-sm font-bold bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">Revisión de Logística</h4>
          <div className="p-4 space-y-5">
            <fieldset>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <legend className="font-extrabold">Verificaciones</legend>
                <Button size="sm" variant="ghost" onClick={marcarSugeridas}>Marcar las que pasaron la revisión</Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {verificaciones.map((g) => (
                  <li key={g.id} className="px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 text-sm font-semibold cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 accent-[#6F2BCC] cursor-pointer"
                          checked={Boolean(form.checks[g.id])}
                          onChange={() => toggle(g.id)}
                        />
                        <span>{g.label}</span>
                      </label>
                      <ResultadoAuto valor={g.resultado} />
                    </div>
                    <details className="mt-1 ml-6" open={g.resultado === 'error' || g.resultado === 'alerta'}>
                      <summary className="text-xs text-slate-500 cursor-pointer select-none">Qué revisó el sistema</summary>
                      <div className="mt-1.5"><Puntos puntos={g.puntos} /></div>
                    </details>
                  </li>
                ))}
              </ul>
            </fieldset>

            <fieldset>
              <legend className="font-extrabold mb-2">Decisión <span className="text-red-600" aria-hidden>*</span><span className="sr-only">(obligatoria)</span></legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {DECISIONES.map((d) => (
                  <label key={d.id} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name={`decision-${s.id}`}
                      className="h-4 w-4 accent-[#6F2BCC] cursor-pointer"
                      checked={form.decision === d.id}
                      onChange={() => setForm((f) => ({ ...f, decision: d.id }))}
                    />
                    {d.label}
                  </label>
                ))}
              </div>
              {intento && !form.decision && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">Elige una decisión.</p>}
              {form.decision === 'coherente' && (conProblemas.length > 0 || sinMarcar.length > 0) && (
                <p role="status" className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  ⚠️ {conProblemas.length > 0
                    ? `La revisión automática encontró problemas en: ${conProblemas.map((g) => g.label).join(', ')}.`
                    : `Falta marcar: ${sinMarcar.map((g) => g.label).join(', ')}.`}
                  {' '}Confirma antes de continuar.
                </p>
              )}
            </fieldset>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor={`obs-${s.id}`} className="font-extrabold">Observaciones de la validación</label>
                {(s.errores > 0 || s.alertas > 0) && (
                  <Button size="sm" variant="ghost" onClick={agregarHallazgos}>Agregar lo que encontró el sistema</Button>
                )}
              </div>
              <textarea
                id={`obs-${s.id}`}
                rows={4}
                value={form.observaciones}
                onChange={(e) => setForm((f) => ({ ...f, observaciones: e.target.value }))}
                placeholder={form.decision === 'correccion' ? 'Qué hay que corregir con el cliente…' : ''}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-[#6F2BCC]"
              />
            </div>

            {otras?.puntos.length > 0 && (
              <details className="rounded-xl bg-slate-50 dark:bg-slate-800/40 px-3 py-2" open={otras.resultado === 'error'}>
                <summary className="text-sm font-bold cursor-pointer select-none flex items-center justify-between gap-2">
                  <span>Otras revisiones (no están en el formulario de Kea)</span>
                  <ResultadoAuto valor={otras.resultado} />
                </summary>
                <div className="mt-2"><Puntos puntos={otras.puntos} /></div>
              </details>
            )}

            {!decisionHabilitada && (
              <p className="text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3">
                La decisión todavía no se guarda en Kea: estos campos son de la tarea del proceso y falta conectarla.
                Mientras tanto, úsalo como guía y registra la decisión en Kea.
              </p>
            )}
          </div>
        </section>
      </div>
    </Modal>
  );
}

