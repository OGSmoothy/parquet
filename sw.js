/* Parquet : hors-ligne. Réseau d'abord pour recevoir les mises à jour, cache en secours. */
const VERSION = 'parquet-v4';
const SHELL = ['./','index.html','styles.css','icons.js','data.js','sync.js','splash.js','app.js','admin.js','sofia.woff2','sofia-xc.woff2','manifest.webmanifest','icons/club.png','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('parquet-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match('./'))));
});
