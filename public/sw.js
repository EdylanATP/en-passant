const CACHE = 'enpassant-v7';

// The service worker can sit at the root of a site or in a subfolder such as
// /en-passant/ on GitHub Pages. Build every cached path from its own location.
const BASE = new URL('./', self.location.href).pathname;
const at = (path) => `${BASE}${path.replace(/^\//, '')}`;

const PIECE_FILES = [
  'bB',
  'bK',
  'bN',
  'bP',
  'bQ',
  'bR',
  'wB',
  'wK',
  'wN',
  'wP',
  'wQ',
  'wR',
].map((name) => `pieces/${name}.svg`);
const ENGINE_FILES = ['engine/stockfish.js', 'engine/stockfish.wasm'];
const FONT_FILES = ['fonts/fraunces.woff2', 'fonts/fraunces-italic.woff2', 'fonts/manrope.woff2'];
const CORE = [
  '',
  'index.html',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  ...FONT_FILES,
  ...PIECE_FILES,
  ...ENGINE_FILES,
].map(at);

async function cacheFiles(cache, urls) {
  // Cache each file on its own so one missing file cannot empty the offline cache.
  await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (response.ok) await cache.put(url, response);
    }),
  );
}

async function precache() {
  const cache = await caches.open(CACHE);
  await cacheFiles(cache, CORE);

  // The built index.html points at hashed JS and CSS files. Read it and cache
  // those files too, so the app opens and plays without a network after the first visit.
  try {
    const indexUrl = at('index.html');
    const response = await fetch(indexUrl, { cache: 'reload' });
    if (response.ok) {
      const html = await response.clone().text();
      await cache.put(indexUrl, response);
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
        .map((match) => new URL(match[1], self.location.href))
        .filter((url) => url.origin === self.location.origin)
        .map((url) => url.pathname);
      await cacheFiles(cache, [...new Set(assets)]);
    }
  } catch {
    // Offline installs are a bonus. The app still works when online.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls or the service worker file itself.
  // Subscription status, Stripe redirects and analytics must always hit the network.
  if (url.pathname.startsWith('/api/') || url.pathname === at('sw.js')) return;

  // App pages: try the network first, fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(at('index.html'), copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(at('index.html')).then((cached) => cached || caches.match(at('')))),
    );
    return;
  }

  // Static files, pieces, engine and fonts: serve from cache first, then update in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
