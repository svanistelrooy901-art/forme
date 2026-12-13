// Admin PWA service worker: offline app shell + push notifications. Never caches /api.
const CACHE = 'da-admin-v1';
const SHELL = ['/admin/', '/admin/admin.js', '/css/style.css', '/favicon.svg', '/admin/icon-192.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network-first for the shell (always fresh after a deploy), cache as offline fallback.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && SHELL.includes(url.pathname)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('/admin/'))));
});

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let n = { title: 'Darul Aman Admin', body: 'New activity. Open the app to see details.', ref: 'general' };
    try {
      const r = await fetch('/api/admin/latest', { credentials: 'include', cache: 'no-store' });
      if (r.ok) { const d = await r.json(); if (d.event) n = d.event; }
    } catch { /* offline: show generic */ }
    await self.registration.showNotification(n.title, { body: n.body, icon: '/admin/icon-192.png', badge: '/admin/icon-192.png', tag: n.ref || 'booking', data: { url: '/admin/' } });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.includes('/admin/') && 'focus' in c) return c.focus();
    return self.clients.openWindow('/admin/');
  }));
});
