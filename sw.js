// ── BarStock: el service worker de los avisos al teléfono ────────────
//
// SÓLO recibe avisos (push) y abre la app al tocarlos (notificationclick).
// A propósito NO tiene `fetch` ni guarda nada en caché: la app se
// actualiza sola comparando el sello BUILD de index.html
// (src/version-check.js, con no-store), y un service worker que sirviera
// archivos guardados podría dejar a un teléfono en una versión vieja.
// Sin `fetch`, el navegador pide todo a la red como siempre.
//
// Lo registra src/mobile-alerts.js sólo cuando alguien enciende los avisos
// en More › Notifications › Alerts. Quien no los enciende no tiene
// service worker.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// El aviso llega como JSON de lib/push.js: { title, body, url, tag, urgente }.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  const titulo = d.title || 'BarStock';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.body || '',
    tag: d.tag || undefined,
    // Un aviso nuevo del mismo producto sustituye al anterior, pero suena.
    renotify: !!d.tag,
    icon: '/assets/icons/icon-192.png?v=4',
    badge: '/assets/icons/icon-192.png?v=4',
    data: { url: d.url || '/' }
  }));
});

// Al tocarlo: si la app ya está abierta, se le dice adónde ir (sin
// recargarla: no se pierde lo que haya a medias); si no, se abre en esa
// dirección y la app la lee al arrancar (?alert=…).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abiertas) {
      if (new URL(c.url).origin !== self.location.origin) continue;
      try { await c.focus(); } catch (_) { /* iOS a veces no deja: sigue igual */ }
      c.postMessage({ barstockAlert: url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
