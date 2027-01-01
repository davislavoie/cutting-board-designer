// Works without internet (garages). Always tries the network first, so updates show up right away.
const CACHE = 'cbd';
// Everything the app needs, so it works offline after a single visit. tests/core.test.js checks the list.
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png', 'fonts/geist-400.woff2', 'fonts/geist-500.woff2', 'fonts/geist-600.woff2', 'js/app.js', 'js/create.js', 'js/cutlist.js', 'js/drag.js', 'js/geometry.js', 'js/model.js', 'js/photo.js', 'js/print.js', 'js/render.js', 'js/store.js', 'js/units.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: ask the server if the file changed, instead of trusting a copy for GitHub's 10 minutes
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (!r.ok) return r;
    // The page keeps files in memory too. Without this header it would reuse them and never ask.
    const headers = new Headers(r.headers); headers.set('cache-control', 'no-cache');
    const fresh = new Response(r.body, { status: r.status, headers }), copy = fresh.clone();
    e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
    return fresh;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
