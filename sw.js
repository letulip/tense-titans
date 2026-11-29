/* Verb Quest service worker — offline app shell.
   IMPORTANT: bump CACHE on every release so updated files reach the device.
   This only manages the code and art caches; it never touches localStorage (progress
   lives there and survives every update). */
const CACHE = 'tensetitans-v1.8.28';
// Mascot art (30 pictures, ~9.6 MB) is deliberately not precached: each picture is cached the
// first time it is shown, in ART_CACHE, which outlives releases, so art seen once still shows
// offline after an update. Bump ART_CACHE only to throw stale art away.
const ART_CACHE = 'tensetitans-art-v1';
const isArt = (url) => new URL(url).pathname.includes('/images/');
const ASSETS = [
  './',
  './index.html',
  './dist/style.min.css',
  './dist/app.min.js',
  './verbs.json',
  './examples.json',
  './translations.json',
  './manifest.json',
  './icons/logo.svg',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // CacheStorage is shared by every app on the letulip.github.io origin:
  // delete only our own old caches (by prefix), never the neighbours'. The art cache stays.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tensetitans-') && k !== CACHE && k !== ART_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-first for our own assets, with a background refresh; network fallback otherwise.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && new URL(req.url).origin === location.origin) {
            const copy = res.clone();
            caches.open(isArt(req.url) ? ART_CACHE : CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
