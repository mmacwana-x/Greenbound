// Offline cache. Pages come from the network first, so the Home Screen app always opens the newest version
// when online; the cached copy is only for offline. Built files have unique names, so those can come from cache.
const CACHE = 'greenbound-v4';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icon.svg']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
    // Copies of an older version left open in the background reload into this one. The one on screen is left
    // alone so nothing being typed is interrupted; it updates the next time it comes back to the front.
    .then(() => self.clients.matchAll({ type: 'window' })).then((cs) => cs.forEach((c) => { if (c.visibilityState === 'hidden') c.navigate(c.url).catch(() => {}); })));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const page = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('.webmanifest') || url.pathname.endsWith('sw.js');
  if (page) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? './' : req, copy)); } return r; })
      .catch(() => caches.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })));
});
