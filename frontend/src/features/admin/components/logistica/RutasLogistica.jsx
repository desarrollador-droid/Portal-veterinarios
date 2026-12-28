import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Badge, Button, Card, DataTable, Modal, Select } from '../AdminUI.jsx';
import { useLogisticaApi } from './apiContext.js';
import { COLORES_RUTA, norm } from './utils.js';
import { exportarRutasXlsx } from './xlsx.js';

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function Mapa({ datos, onClick }) {
  const nodo = useRef(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;

  useEffect(() => {
    const base = datos.base || { lat: 6.2442, lon: -75.5812, nombre: 'Base' };
    const mapa = L.map(nodo.current).setView([base.lat, base.lon], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    L.circleMarker([base.lat, base.lon], { radius: 9, color: '#111', fillColor: '#111', fillOpacity: 1 })
      .bindPopup(`<b>${escHtml(base.nombre || 'Base')}</b>`)
      .addTo(mapa);

    const limites = [[base.lat, base.lon]];
    (datos.rutas || []).forEach((r, i) => {
      const color = COLORES_RUTA[i % COLORES_RUTA.length];
      const puntos = [[base.lat, base.lon]];
      (r.paradas || []).forEach((p) => {
        puntos.push([p.Latitud, p.Longitud]);
        limites.push([p.Latitud, p.Longitud]);
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:26px;height:26px;border-radius:50%;background:${color};color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${Number(p.Orden_Parada) || ''}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        L.marker([p.Latitud, p.Longitud], { icon })
          .bindPopup(`<b>#${escHtml(p.Orden_Parada)} · ${escHtml(p.Cliente)}</b><br>${escHtml(r.vehiculo)}<br>Pedido: ${escHtml(p.ID_Pedido)} · Est: ${escHtml(p.hora_estimada)}`)
          .addTo(mapa);
      });
      puntos.push([base.lat, base.lon]);
      L.polyline(puntos, { color, weight: 4, opacity: 0.8 }).addTo(mapa);
    });
    if (limites.length > 1) mapa.fitBounds(limites, { padding: [24, 24] });
    mapa.on('click', (ev) => clickRef.current?.(ev.latlng));

    return () => mapa.remove();
  }, [datos]);

  // isolate: los z-index internos de Leaflet no deben tapar el menú ni los modales
  return <div ref={nodo} className="relative z-0 isolate h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800" />;
}

export default function RutasLogistica({ tablero, onNotify, onRefrescar }) {
  const adminApi = useLogisticaApi();
  const ciudades = tablero.ciudades || [];
  const [ciudad, setCiudad] = useState(() => ciudades.find((c) => c !== 'Pruebas') || ciudades[0] || '');
  const [corte, setCorte] = useState('');
  const [excluidos, setExcluidos] = useState([]);
  const [datos, setDatos] = useState(null);
  const [pin, setPin] = useState(null);
  const [ocupado, setOcupado] = useState('');
  const [confirmar, setConfirmar] = useState(false);

  const mensajeros = (tablero.mensajeros || []).filter((m) => !ciudad || norm(m.ciudad) === norm(ciudad));
  const incluidos = mensajeros.map((m) => m.nombre).filter((n) => !excluidos.includes(n));
  const auto = tablero.rutas_auto || {};
  const pausada = Boolean(auto.pausadas?.[ciudad]);
  const ultima = (auto.estados || []).find((x) => norm(x.ciudad) === norm(ciudad) && x.ultima_opt_hora);
  const hayTabla = Boolean(datos?.tabla?.length);

  const conEspera = async (cual, tarea) => {
    setOcupado(cual);
    try {
      await tarea();
    } catch (err) {
      onNotify(err.message, 'error');
    } finally {
      setOcupado('');
    }
  };

  const optimizar = () => {
    if (!incluidos.length) return onNotify('Marca al menos un mensajero', 'warning');
    return conEspera('optimizar', async () => {
      setDatos(await adminApi.logistica('rutas/optimizar', { ciudad, corte, mensajeros: incluidos }));
    });
  };

  const guardarPin = (latlng) => {
    if (!pin) return;
    const destino = pin;
    setPin(null);
    conEspera('optimizar', async () => {
      await adminApi.logistica('rutas/ubicacion', {
        veterinaria: destino.veterinaria, direccion: destino.direccion, ciudad: destino.ciudad, lat: latlng.lat, lon: latlng.lng,
      });
      onNotify(`Ubicación guardada para ${destino.veterinaria}`);
      setDatos(await adminApi.logistica('rutas/optimizar', { ciudad, corte, mensajeros: incluidos }));
    });
  };

  const aplicar = () => {
    setConfirmar(false);
    conEspera('aplicar', async () => {
      const r = await adminApi.logistica('rutas/aplicar', {
        ciudad: datos.ciudad,
        corte: datos.corte,
        asignaciones: datos.tabla.map((f) => ({
          id_registro_bd77: f.registro_bd77, instancia: f.instancia, nuevo_mensajero: f.Vehiculo, orden_parada: f.Orden_Parada,
        })),
      });
      const fallos = r.errores?.length || 0;
      onNotify(`${r.reasignadas} reasignadas, ${r.ordenadas} paradas ordenadas${fallos ? `. ${fallos} con error: ${r.errores.join('; ')}` : ''}`, fallos ? 'warning' : 'success');
      setDatos(null);
      onRefrescar();
    });
  };

  const pausar = () => conEspera('pausar', async () => {
    await adminApi.logistica('rutas/pausar', { ciudad, pausada: !pausada });
    onNotify(pausada ? `Automático reanudado en ${ciudad}` : `Automático pausado en ${ciudad}`);
    await onRefrescar();
  });

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            {pausada ? `⏸ Automático pausado en ${ciudad}`
              : auto.activo ? `🟢 Automático activo · última optimización ${ultima?.ultima_opt_hora || 'sin ejecuciones aún'}`
                : '⚪ Automático desactivado'}
          </span>
          <Button size="sm" variant="secondary" disabled={Boolean(ocupado)} onClick={pausar}>{pausada ? 'Reanudar automático' : 'Pausar automático'}</Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={ciudad} onChange={(c) => { setCiudad(c); setDatos(null); setPin(null); }} options={ciudades.map((c) => ({ value: c, label: c }))} />
          <Select value={corte} onChange={(c) => { setCorte(c); setDatos(null); }} options={[{ value: '', label: 'Todos los cortes' }, ...(tablero.cortes || []).map((c) => ({ value: c, label: c }))]} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {mensajeros.length === 0 && <span className="text-slate-400">Sin mensajeros en esta ciudad</span>}
          {mensajeros.map((m) => (
            <label key={m.nombre} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={!excluidos.includes(m.nombre)}
                onChange={(e) => setExcluidos((x) => (e.target.checked ? x.filter((n) => n !== m.nombre) : [...x, m.nombre]))}
              />
              {m.nombre}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={Boolean(ocupado)} onClick={optimizar}>{ocupado === 'optimizar' ? 'Optimizando…' : 'Optimizar rutas'}</Button>
          <Button variant="secondary" disabled={!hayTabla} onClick={() => exportarRutasXlsx(datos.tabla, datos.resumen, 'rutas_optimizadas.xlsx')}>Descargar Excel</Button>
          <Button variant="success" disabled={!hayTabla || Boolean(ocupado)} onClick={() => setConfirmar(true)}>{ocupado === 'aplicar' ? 'Aplicando…' : 'Aplicar en BD 77'}</Button>
        </div>
      </Card>

      {!datos && <p className="text-center text-sm text-slate-400 py-6">Elige ciudad y corte y pulsa <b>Optimizar rutas</b> para calcular las paradas y ver el mapa.</p>}

      {datos && (
        <>
          {pin && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-sm flex flex-wrap items-center justify-between gap-2">
              <span>Haz clic en el mapa en el punto exacto de <b>{pin.veterinaria}</b>.</span>
              <Button size="sm" variant="secondary" onClick={() => setPin(null)}>Cancelar</Button>
            </div>
          )}
          {datos.pendientes_geocodificar > 0 && (
            <p className="text-sm text-sky-700 dark:text-sky-300">Faltan {datos.pendientes_geocodificar} direcciones por ubicar. Vuelve a pulsar «Optimizar rutas» para continuar.</p>
          )}
          {datos.sin_ubicacion?.length > 0 && (
            <Card className="p-4 space-y-2 text-sm">
              <b>⚠ {datos.sin_ubicacion.length} dirección(es) sin ubicación</b>
              {datos.sin_ubicacion.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span><b>{s.veterinaria}</b> — {s.direccion || 'Sin dirección'} <span className="text-xs text-slate-500">({s.sol || s.id})</span></span>
                  <Button size="sm" variant="secondary" onClick={() => setPin(s)}>Ubicar en mapa</Button>
                </div>
              ))}
            </Card>
          )}

          <Mapa datos={datos} onClick={guardarPin} />

          {datos.resumen?.length > 0 && (
            <Card>
              <DataTable
                columns={[
                  { key: 'Vehiculo', label: 'Mensajero', render: (r) => <span className="font-bold"><span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: r._color }} />{r.Vehiculo}</span> },
                  { key: 'Numero_Entregas', label: 'Entregas' },
                  { key: 'Distancia_Total_km', label: 'Distancia (km)' },
                  { key: 'Tiempo_Estimado_min', label: 'Tiempo (min)' },
                  { key: 'Tiempo_Estimado_hrs', label: 'Tiempo (h)' },
                ]}
                rows={datos.resumen.map((r, i) => ({ ...r, _color: COLORES_RUTA[i % COLORES_RUTA.length] }))}
                rowKey={(r) => r.Vehiculo}
              />
              <p className="px-4 py-3 text-xs font-bold text-slate-500">
                Total: {datos.totales.entregas} entregas · {datos.totales.distancia_km} km · {datos.totales.tiempo_estimado_min} min · ruta más larga {datos.totales.ruta_mas_larga_km} km
              </p>
            </Card>
          )}

          <Card>
            <DataTable
              columns={[
                { key: 'Vehiculo', label: 'Mensajero', render: (f) => <b>{f.Vehiculo}</b> },
                { key: 'Orden_Parada', label: 'Orden', render: (f) => `#${f.Orden_Parada} ${f.hora_estimada ? `(${f.hora_estimada})` : ''}` },
                { key: 'ID_Pedido', label: 'Pedido' },
                { key: 'Cliente', label: 'Cliente', render: (f) => <span>{f.Cliente} {f.atrasada && <Badge color="red">Urgente</Badge>} {f.estado_ubicacion === 'aproximada' && <Badge color="amber">Aproximada</Badge>}</span> },
                { key: 'Tiempo_Servicio_min', label: 'Servicio (min)' },
                { key: 'Prioridad', label: 'Prioridad' },
              ]}
              rows={(datos.tabla || []).map((f, i) => ({ ...f, _k: i }))}
              rowKey={(f) => f._k}
              emptyText="No hay paradas con ubicación para mostrar."
            />
          </Card>
        </>
      )}

      {auto.historial?.length > 0 && (
        <Card>
          <h3 className="px-4 py-3 text-sm font-extrabold border-b border-slate-100 dark:border-slate-800">Historial de cambios automáticos</h3>
          <DataTable
            columns={[
              { key: 'fecha', label: 'Fecha' },
              { key: 'ciudad', label: 'Ciudad', render: (h) => [h.ciudad, h.corte].filter(Boolean).join(' · ') },
              { key: 'tipo', label: 'Tipo' },
              { key: 'caso', label: 'Caso', render: (h) => h.sol || h.registro_bd77 || '—' },
              { key: 'detalle', label: 'Detalle', render: (h) => (h.a ? `${h.de || 'AUTO'} → ${h.a}. ${h.detalle || ''}` : h.detalle || '—') },
            ]}
            rows={auto.historial.map((h, i) => ({ ...h, _k: i }))}
            rowKey={(h) => h._k}
          />
        </Card>
      )}

      <Modal
        open={confirmar}
        size="sm"
        title="Aplicar rutas en BD 77"
        onClose={() => setConfirmar(false)}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirmar(false)}>Cancelar</Button>
            <Button variant="success" onClick={aplicar}>Aplicar</Button>
          </>
        )}
      >
        <p className="text-sm">Se actualizará en Kea el mensajero y el orden de {datos?.tabla?.length || 0} paradas, y los mensajeros afectados recibirán un aviso.</p>
      </Modal>
    </div>
  );
}
