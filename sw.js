// This worker only serves the public app files in this exact registration scope.
'use strict';
const buildId = '867f4b77d248d60bd9b0e40a03b2f03ca123beaedadae40e28018c8f4daee60c';
const files = {
  "index.html": "fb59c5542a25e1ea71e251abb092ecacaa7f08d9783a2d22e0f8a5e568e1f5cb",
  "manifest.webmanifest": "7bbbbccdcbb9e859f33fa3bc31d942b90dba26e0d50268633aa9bb85b3c558a5",
  "icons/app-192.png": "17fa3ec75912fb890f9c42528515c93ce4aa8711aee12fbf9b2cc31d8766ba34",
  "icons/app-512.png": "41ea6f6082f1ad939707614cd68b130f3782fe9dc6b58899b523949f342c652a",
  "icons/maskable-512.png": "2c412a25ef58e1fa475131c5be8b4556378642b7ea8cc7b48c888f848a44f4f4",
  "icons/apple-touch-icon.png": "121acbd3f25c2b786ab154c2cb50a5e69b9d16ef7d8fcd33362ac4be8a3af96a"
};
const root = self.registration.scope;
const entry = new URL('index.html', root).href;
const prefix = 'netlab.zh:' + root + ':';
const current = prefix + files['index.html'];
const assets = new Map(Object.entries(files).map(([path, hash]) => [new URL(path, root).href, hash]));

async function checked(url, signal) {
  const response = await fetch(url, {
    cache: 'no-store', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (response.status !== 200 || (url === entry && !/^text\/html\b/i.test(response.headers.get('content-type'))))
    throw Error('资源暂不可用');
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== assets.get(url)) throw Error('资源仍在发布，暂时保留旧版');
  return [url, response];
}

async function populate(urls) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    // Verify the entire batch before writing anything. A partial rollout must not evict a working cache.
    const resources = await Promise.all(urls.map((url) => checked(url, controller.signal)));
    const cache = await caches.open(current);
    for (const [url, response] of resources) await cache.put(url, response);
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      await populate([...assets.keys()]);
    } catch (error) {
      await caches.delete(current);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== current).map((k) => caches.delete(k)));
  })());
});

// Repair missing resources without touching learning records, cloud credentials or other apps.
let repairing;
async function ensureCache(online) {
  const cache = await caches.open(current);
  const missing = [];
  for (const url of assets.keys()) {
    if (!(await cache.match(url))) missing.push(url);
  }
  if (!missing.length) return true;
  if (!online) return false;
  if (!repairing) repairing = populate(missing).finally(() => { repairing = null; });
  await repairing;
  return true;
}
self.addEventListener('message', (event) => {
  const legacy = event.data === 'check-netlab-cache';
  if ((!legacy && event.data?.type !== 'netlab-status') || !event.ports[0]) return;
  event.waitUntil((async () => {
    const ready = await ensureCache(legacy || event.data.online === true).catch(() => false);
    event.ports[0].postMessage(legacy ? ready : { buildId, ready });
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = url.hash = '';
  const page = url.href === root || url.href === entry;
  if (page ? request.mode !== 'navigate' : !assets.has(url.href)) return;
  const target = page ? entry : url.href;
  event.respondWith((async () => {
    const hit = await caches.match(target, { cacheName: current }).catch(() => null);
    return hit || fetch(request);
  })());
});
