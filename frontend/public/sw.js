/*
 * Service worker del portal: solo los avisos al celular de los mensajeros (Web Push).
 * No guarda páginas ni datos en caché, así que no cambia cómo carga el portal.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { cuerpo: e.data ? e.data.text() : '' }; }
  const sol = String(d.codigo_sol || '');
  // La app de mensajeros manda url "./?t=SOL": se abre el portal en esa recogida
  const url = new URL(sol ? `./?t=${encodeURIComponent(sol)}` : './', self.registration.scope).href;
  e.waitUntil((async () => {
    // Chrome exige mostrar siempre la notificación, aunque el portal esté abierto
    await self.registration.showNotification(d.titulo || 'VetLab · Logística', {
      body: d.cuerpo || 'Tienes una novedad en tus recogidas',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: sol ? `rec-${sol}` : 'osd',
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url, codigo_sol: sol, tipo: d.tipo || 'nueva' },
    });
    // Si el portal está abierto, que recargue la lista solo
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    ventanas.forEach((c) => c.postMessage({ origen: 'vetlab-avisos', tipo: d.tipo || 'nueva', codigo_sol: sol }));
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const abierta = ventanas.find((c) => c.url.startsWith(self.registration.scope));
    if (abierta) {
      await abierta.focus();
      abierta.postMessage({ origen: 'vetlab-avisos', tipo: 'abrir', codigo_sol: data.codigo_sol || '' });
    } else {
      await self.clients.openWindow(data.url || self.registration.scope);
    }
  })());
});
