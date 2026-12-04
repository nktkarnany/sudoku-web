// Offline support. Every file the game needs is saved on the device at
// install, then always served from there, so the game opens without a
// connection. When this file changes, the browser installs the new version
// in the background and the page switches to it (see main.js).
//
// On every release: bump VERSION, and keep it equal to the ?v= on the
// style.css and main.js links in index.html. `npm test` checks both.
const VERSION = '7';
const CACHE = `sudoku-v${VERSION}`;
const FILES = [
  "./",
  "./style.css?v=7",
  "./js/main.js?v=7",
  "./js/game.js",
  "./js/storage.js",
  "./logic/sudoku.mjs",
  "./manifest.webmanifest",
  "./fonts/ibm-plex-sans-400.woff2",
  "./fonts/ibm-plex-sans-500.woff2",
  "./fonts/ibm-plex-sans-700.woff2",
  "./icons/icon.svg?v=7",
  "./icons/apple-touch-icon.png?v=7",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// The page asks for this when it is safe to switch (not mid-game).
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Any page load gets the saved page (start URL, index.html, ?query...).
    const key = req.mode === 'navigate' ? './' : req;
    const hit = await cache.match(key);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && req.mode !== 'navigate') cache.put(req, res.clone());
      return res;
    } catch {
      return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
