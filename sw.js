/* Service Worker: speichert nur die App-Dateien selbst, nie Daten aus der Datenbank.
   Immer zuerst das Netz, damit neue Versionen sofort ankommen. */
const CACHE = 'igel-app-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok){ const kopie = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, kopie))); }
    return res;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
