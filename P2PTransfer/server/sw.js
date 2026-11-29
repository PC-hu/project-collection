const build = /* BUILD_MANIFEST */ null;
const scope = new URL(self.registration.scope).pathname;
const legacyScope = scope === '/' && build.base !== '/';
const prefix = `direct-transfer:${build.base}:`;
const cacheName = prefix + build.version;

self.addEventListener('install', event => {
  if (legacyScope) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(build.paths)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    if (legacyScope) {
      await self.registration.unregister();
      await Promise.all(keys.filter(key => key.startsWith('direct-transfer-')).map(key => caches.delete(key)));
      return;
    }
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (legacyScope || request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(build.base) || url.pathname.startsWith(`${build.base}api/`)) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(build.base)) || fetch(request)));
  } else if (build.paths.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(url.pathname)) || fetch(request)));
  }
});
