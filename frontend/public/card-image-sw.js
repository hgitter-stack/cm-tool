// Card image cache. YGOPRODeck asks apps to fetch each image once and store it,
// not to hotlink it on every view (https://ygoprodeck.com/api-guide/).
// The image server sends no CORS headers, so pages cannot fetch() the bytes; a
// service worker can still store the (opaque) responses and serve them to <img>.
// Cache-first, no expiry: once an image is stored it is never requested again.
const CACHE = 'cm-card-images-v1';
const HOST = 'https://images.ygoprodeck.com/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(HOST)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      // shortcut: opaque responses hide the status, so a failed download is cached too;
      // bump CACHE to clear. A backend that re-hosts images removes this limit.
      if (res.ok || res.type === 'opaque') {
        try {
          await cache.put(req.url, res.clone());
        } catch {
          // quota full: still show the image, just don't store it
        }
      }
      return res;
    })(),
  );
});
