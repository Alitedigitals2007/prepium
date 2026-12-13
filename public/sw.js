/**
 * Prepium Service Worker
 * Offline support with privacy-safe caching:
 * - Static assets (CSS/JS/images/fonts) are cache-first.
 * - The public /offline page is precached as the navigation fallback.
 * - Authenticated HTML pages and API responses are NEVER cached
 *   (avoids leaking private content on shared devices). Navigations
 *   fall back to /offline when the network is unavailable.
 * - Logout clears all caches (handled via CLEAR_ALL_CACHES message).
 */

const VERSION = 'v2';
const STATIC_CACHE = 'prepium-static-' + VERSION;
const DYNAMIC_CACHE = 'prepium-dynamic-' + VERSION;

// Public assets that are safe to precache (no private content).
const PRECACHE_URLS = [
    '/offline',
    '/manifest.json',
    '/css/style.css',
    '/js/animations.js'
];

const STATIC_EXTENSIONS = /\.(css|js|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot|webp|avif)$/i;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((names) => Promise.all(
                names
                    .filter((name) => name.startsWith('prepium-') && name !== STATIC_CACHE && name !== DYNAMIC_CACHE)
                    .map((name) => caches.delete(name))
            ))
            .then(() => self.clients.claim())
    );
});

function isStaticAsset(url) {
    return STATIC_EXTENSIONS.test(url.pathname) || url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname.startsWith('/images/');
}

async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response && response.ok) {
        const cache = await caches.open(DYNAMIC_CACHE);
        cache.put(request, response.clone());
    }
    return response;
}

async function offlineFallback() {
    const cached = await caches.match('/offline');
    if (cached) return cached;
    return new Response(
        '<!DOCTYPE html><html><head><title>Offline</title></head><body><h1>You are offline</h1><p>Please check your connection and try again.</p></body></html>',
        { headers: { 'Content-Type': 'text/html' }, status: 503 }
    );
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    if (!url.protocol.startsWith('http')) return;
    if (url.origin !== self.location.origin) return; // let cross-origin pass through

    // Only handle GETs; mutations go straight to the network (offline
    // mutations are queued by the app and synced via /api/offline/sync).
    if (request.method !== 'GET') return;

    // Socket.IO: always network.
    if (url.pathname.startsWith('/socket.io/')) return;

    // APIs: never cache (private data). Network only; on failure return 503 JSON.
    if (url.pathname.startsWith('/api/')) {
        event.respondWith(
            fetch(request).catch(() => new Response(JSON.stringify({ error: 'offline' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' }
            }))
        );
        return;
    }

    // Static assets: cache-first.
    if (isStaticAsset(url)) {
        event.respondWith(cacheFirst(request).catch(() => caches.match(request).then(r => r || offlineFallback())));
        return;
    }

    // Navigations: network-first without caching private HTML.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(() => offlineFallback())
        );
        return;
    }
});

// Background sync: wake pages so they can flush their offline queue.
self.addEventListener('sync', (event) => {
    if (event.tag === 'offline-sync') {
        event.waitUntil(
            self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
                clients.forEach((client) => client.postMessage({ type: 'SYNC_REQUESTED' }));
            })
        );
    }
});

// Messages from pages.
self.addEventListener('message', (event) => {
    const data = event.data || {};
    switch (data.type) {
        case 'SKIP_WAITING':
            self.skipWaiting();
            break;
        case 'CLEAR_ALL_CACHES':
            event.waitUntil(
                caches.keys().then((names) => Promise.all(names.map((n) => caches.delete(n))))
            );
            break;
        case 'CACHE_STATIC':
            if (Array.isArray(data.urls)) {
                event.waitUntil(
                    caches.open(DYNAMIC_CACHE).then((cache) => cache.addAll(data.urls).catch(() => {}))
                );
            }
            break;
        case 'GET_CACHE_STATUS':
            event.waitUntil(
                caches.keys().then(async (names) => {
                    const status = {};
                    let total = 0;
                    for (const name of names) {
                        const cache = await caches.open(name);
                        const keys = await cache.keys();
                        status[name] = keys.length;
                        total += keys.length;
                    }
                    const reply = { type: 'CACHE_STATUS', data: { caches: status, total } };
                    if (event.source) event.source.postMessage(reply);
                    else if (event.ports && event.ports[0]) event.ports[0].postMessage(reply);
                })
            );
            break;
    }
});

// Push notifications.
self.addEventListener('push', (event) => {
    if (!event.data) return;
    let data = {};
    try { data = event.data.json(); } catch (e) { data = {}; }
    const options = {
        body: data.body || 'New notification from Prepium',
        icon: '/images/icon-192.png',
        badge: '/images/icon-192.png',
        vibrate: [200, 100, 200],
        data: data.data || {},
        tag: data.tag || 'prepium-notification',
        renotify: true
    };
    event.waitUntil(self.registration.showNotification(data.title || 'Prepium', options));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const data = event.notification.data || {};
    const url = data.url || '/';
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if (client.url.includes(self.location.origin) && 'focus' in client) {
                    client.navigate(url);
                    return client.focus();
                }
            }
            return clients.openWindow(url);
        })
    );
});
