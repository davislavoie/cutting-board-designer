// Works without internet (garages). Always tries the network first, so updates show up right away.
const CACHE = 'cbd';
self.addEventListener('install', () => self.skipWaiting());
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
