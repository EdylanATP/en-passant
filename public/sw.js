const CACHE = 'enpassant-v6';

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
].map((name) => `/pieces/${name}.svg`);
const ENGINE_FILES = ['/engine/stockfish.js', '/engine/stockfish.wasm'];
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  ...PIECE_FILES,
  ...ENGINE_FILES,
];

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
    const response = await fetch('/index.html', { cache: 'reload' });
    if (response.ok) {
      const html = await response.clone().text();
      await cache.put('/index.html', response);
      const assets = [...new Set(html.match(/\/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g) || [])];
      await cacheFiles(cache, assets);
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

  // Never intercept API calls, the service worker file itself, or billing routes.
  // Subscription status, Stripe redirects and analytics must always hit the network.
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  // App pages: try the network first, fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/'))),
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
