/* Parquet : l'app s'ouvre tout de suite depuis le téléphone, même sans réseau.
   Changer VERSION à chaque publication : les fichiers sont alors remplacés tous ensemble. */
const VERSION = 'parquet-v8';
const SHELL = ['./','index.html','styles.css','icons.js','data.js','sync.js','splash.js','app.js','push.js','admin.js','publier.js','sofia.woff2','sofia-xc.woff2','manifest.webmanifest','icons/club.png','icons/badge.png','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('parquet-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request).catch(() => e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { }
  e.waitUntil(Promise.all([self.registration.showNotification(m.t || 'Nouvelle info du club', { body: m.c || '', icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: m.id || 'club', lang: 'fr', data: { l: /^#[\w~.:-]+$/.test(m.l || '') ? m.l : '#accueil' } }), self.navigator.setAppBadge?.().catch(() => { })]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const l = e.notification.data?.l || '#accueil';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(w => { const c = w.find(x => x.url.startsWith(self.registration.scope)); if (!c) return self.clients.openWindow(self.registration.scope + l); c.postMessage({ go: l }); return c.focus(); }));
});
