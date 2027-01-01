const CACHE_VERSION = 'v2.3.2';
const SHELL_CACHE = `wavema-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `wavema-assets-${CACHE_VERSION}`;
const VALID_CACHES = new Set([SHELL_CACHE, ASSET_CACHE]);
const MAX_CACHED_ASSETS = 180;

const PRECACHE_URLS = [
  '/',
  '/projects/',
  '/photos/',
  '/now/',
  '/ai/',
  '/stack/',
  '/style.css',
  '/script.js',
  '/assets/svg/favicon.svg?v=4',
  '/assets/svg/pawn-avatar.svg',
  '/assets/svg/linkedin-logo.svg',
  '/assets/svg/github-logo.svg',
  '/assets/svg/instagram-logo.svg',
  '/assets/svg/mailto-logo.svg',
  '/assets/svg/powered-brain.svg',
  '/assets/svg/tech%20stack%20balancing.svg',
  '/assets/svg/vinyl.svg',
  '/assets/svg/rubiks-cube.svg',
  '/assets/svg/book.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !VALID_CACHES.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

const trimCache = async (cacheName, maxEntries) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
};

const cacheFirst = async (request, cacheName) => {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone()).then(() => {
      if (cacheName === ASSET_CACHE) {
        trimCache(ASSET_CACHE, MAX_CACHED_ASSETS).catch(() => {});
      }
    });
  }
  return response;
};

const staleWhileRevalidate = async (request, cacheName) => {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);

  return cached || networkPromise;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Font binaries from Google Fonts are immutable: cache-first
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // Google Fonts CSS: stale-while-revalidate
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  // Favicon: always try network first so icon updates propagate immediately
  if (url.pathname === '/assets/svg/favicon.svg' || url.pathname === '/favicon.ico') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // SVGs (icons, illustrations): stale-while-revalidate so design updates propagate cleanly
  if (url.pathname.startsWith('/assets/svg/')) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  // Photos & project media under /assets/: cache-first for instant repeat loads
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  // HTML routes, CSS, JS, and PDF: serve instantly from cache & revalidate in background
  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
});
