// Minimal offline support: network-first for same-origin GETs, cache fallback.
// Cross-origin requests (calendar worker, weather, photos) are never touched.
// The build id below is filled in per build (vite.config.ts), so every deploy gets a fresh cache
// and the caches of older builds are deleted when the new worker activates.
const CACHE_PREFIX = `family-calendar:${encodeURIComponent(self.registration.scope)}:`;
const CACHE = `${CACHE_PREFIX}__BUILD_ID__`;
const WAPP_FILES = ['__WAPP_FILES__'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(WAPP_FILES))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isCacheable(res) {
  return res.status === 200 && res.type === 'basic' && !/no-store/i.test(res.headers.get('Cache-Control') || '');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === '/__family_project') return;
  // Never substitute the live family app for a demo navigation. Without a connection the installed demo page answers.
  if (url.pathname.startsWith(new URL('demo/', self.registration.scope).pathname)) {
    event.respondWith(
      fetch(req).catch(() =>
        caches
          .open(CACHE)
          .then((cache) => cache.match('./demo/index.html'))
          .then((hit) => hit || Response.error()),
      ),
    );
    return;
  }
  // Content-hashed Vite bundles (/assets/*) are immutable per build id -> serve cache-first.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(req).then(
          (cached) =>
            cached ||
            fetch(req).then((res) => {
              if (isCacheable(res)) cache.put(req, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (isCacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.open(CACHE).then(async (cache) => {
          const hit = await cache.match(req);
          if (hit) return hit;
          if (req.mode === 'navigate') return (await cache.match('./')) || Response.error();
          return Response.error();
        }),
      ),
  );
});
