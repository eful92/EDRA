/**
 * EDRA Service Worker
 * - App shell cache-first (assets/HTML)
 * - Supabase REST: stale-while-revalidate (fast UI, background refresh)
 * - Images / Drive: cache-first with 7-day expiration
 * - Bump VERSION setiap deploy untuk invalidate cache lama
 */
const VERSION = 'edra-v45';
const APP_SHELL = 'edra-shell-' + VERSION;
const RUNTIME_API = 'edra-api-' + VERSION;
const RUNTIME_IMG = 'edra-img-' + VERSION;

// Scope path dinamis — derive dari SW location biar jalan di
// GitHub Pages (/EDRA/) maupun Vercel/custom domain (/).
const SCOPE = new URL('./', self.location).pathname;
const PRECACHE = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'favicon.svg',
  SCOPE + 'favicon-32.png',
  SCOPE + 'apple-touch-icon.png',
  SCOPE + 'edra-mark.png',
  SCOPE + 'edra-logo.png',
  SCOPE + 'manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_SHELL).then((cache) => cache.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.endsWith(VERSION) ? false : k.startsWith('edra-')).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// Helper: cache-first with network fallback
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const resp = await fetch(request);
    if (resp.ok) cache.put(request, resp.clone());
    return resp;
  } catch (e) {
    return cached || new Response('Offline', { status: 503 });
  }
}

// Helper: stale-while-revalidate
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkPromise = fetch(request).then((resp) => {
    if (resp.ok) cache.put(request, resp.clone());
    return resp;
  }).catch(() => cached);
  return cached || networkPromise;
}

// Helper: network-first with cache fallback
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const resp = await fetch(request);
    if (resp.ok) cache.put(request, resp.clone());
    return resp;
  } catch (e) {
    const cached = await cache.match(request);
    return cached || new Response('Offline', { status: 503 });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;  // only cache GET

  const url = new URL(req.url);

  // Skip chrome-extension & cross-origin non-asset requests
  if (!url.protocol.startsWith('http')) return;

  // Supabase REST API — stale-while-revalidate (fast UI + background refresh)
  if (url.hostname.includes('supabase.co') && url.pathname.includes('/rest/')) {
    // Skip auth endpoints
    if (url.pathname.includes('/auth/')) return;
    event.respondWith(staleWhileRevalidate(req, RUNTIME_API));
    return;
  }

  // Google Drive images (photo attachments)
  if (url.hostname.includes('googleusercontent.com') || url.hostname.includes('drive.google.com')) {
    event.respondWith(cacheFirst(req, RUNTIME_IMG));
    return;
  }

  // App assets (hashed JS/CSS) — cache-first (hash guarantees invalidation)
  if (url.origin === self.location.origin && (url.pathname.includes('/assets/') || url.pathname.endsWith('.svg') || url.pathname.endsWith('.webmanifest'))) {
    event.respondWith(cacheFirst(req, APP_SHELL));
    return;
  }

  // HTML / navigation — network-first (prioritas update)
  if (url.origin === self.location.origin && (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === SCOPE)) {
    event.respondWith(networkFirst(req, APP_SHELL));
    return;
  }

  // default: passthrough
});
