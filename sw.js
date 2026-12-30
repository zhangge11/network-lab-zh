// The downloaded HTML never registers this worker. Limit offline navigation to this project.
'use strict';
const revision = '0eaa4b57bb253d8b687448b84513e056f8000eb6956dde110954da32cc185878';
const root = self.registration.scope;
const entry = new URL('index.html', root).href;
const prefix = 'netlab.zh:' + root + ':';
const current = prefix + revision;

// Never replace a working offline copy with an error page or a partially deployed build.
async function cachePage() {
  const response = await fetch(entry, {
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('页面暂不可用');
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== revision) throw new Error('页面仍在更新，暂时保留旧版');
  const cache = await caches.open(current);
  await cache.put(entry, response);
}
self.addEventListener('install', (event) => {
  event.waitUntil(cachePage().then(() => self.skipWaiting()));
});

// An evicted cache can be restored even if the worker script has not changed.
self.addEventListener('message', (event) => {
  if (event.data !== 'check-netlab-cache' || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil(
    (async () => {
      try {
        if (!(await caches.match(entry, { cacheName: current }))) await cachePage();
        port.postMessage(true);
      } catch {
        port.postMessage(false);
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(prefix) && k !== current).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const r = event.request;
  if (r.mode !== 'navigate' || r.method !== 'GET') return;
  const url = new URL(r.url);
  url.search = url.hash = '';
  if (url.href !== root && url.href !== entry) return;
  event.respondWith(
    (async () => {
      const page = await caches.match(entry, { cacheName: current });
      if (page) return page;
      return fetch(r);
    })(),
  );
});
