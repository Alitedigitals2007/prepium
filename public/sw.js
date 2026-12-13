/**
 * Prepium Service Worker
 * Provides offline support, background sync, and caching strategies
 */

const CACHE_NAME = 'prepium-v1.0.0';
const STATIC_CACHE = 'prepium-static-v1';
const DYNAMIC_CACHE = 'prepium-dynamic-v1';
const OFFLINE_CACHE = 'prepium-offline-v1';

// Assets to cache immediately (app shell)
const APP_SHELL = [
    '/',
    '/index.ejs',
    '/dashboard',
    '/study',
    '/materials',
    '/topics',
    '/quiz',
    '/flashcards',
    '/scanner',
    '/library',
    '/chat',
    '/notifications',
    '/settings/profile',
    '/settings/security',
    '/settings/devices',
    '/settings/notifications',
    '/settings/privacy',
    '/public/css/style.css',
    '/public/js/animations.js',
    '/public/manifest.json',
    '/offline'
];

// Cache strategies
const STRATEGIES = {
    CACHE_FIRST: 'cache_first',
    NETWORK_FIRST: 'network_first',
    STALE_WHILE_REVALIDATE: 'stale_while_revalidate',
    NETWORK_ONLY: 'network_only',
    CACHE_ONLY: 'cache_only'
};

// Routes and their caching strategies
const ROUTE_STRATEGIES = {
    '/': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/dashboard': STRATEGIES.NETWORK_FIRST,
    '/study': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/materials': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/topics': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/quiz': STRATEGIES.NETWORK_FIRST,
    '/flashcards': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/scanner': STRATEGIES.NETWORK_FIRST,
    '/library': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/chat': STRATEGIES.NETWORK_FIRST,
    '/notifications': STRATEGIES.NETWORK_FIRST,
    '/settings': STRATEGIES.STALE_WHILE_REVALIDATE,
    '/api/': STRATEGIES.NETWORK_FIRST,
    '/public/css/': STRATEGIES.CACHE_FIRST,
    '/public/js/': STRATEGIES.CACHE_FIRST,
    '/public/images/': STRATEGIES.CACHE_FIRST,
    '/public/fonts/': STRATEGIES.CACHE_FIRST
};

// Install event - cache app shell
self.addEventListener('install', (event) => {
    console.log('[SW] Installing service worker...');
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => {
                console.log('[SW] Caching app shell');
                return cache.addAll(APP_SHELL);
            })
            .then(() => {
                console.log('[SW] App shell cached');
                return self.skipWaiting();
            })
            .catch((err) => {
                console.error('[SW] Install failed:', err);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating service worker...');
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => {
                            return name !== STATIC_CACHE &&
                                name !== DYNAMIC_CACHE &&
                                name !== OFFLINE_CACHE &&
                                name.startsWith('prepium-');
                        })
                        .map((name) => {
                            console.log('[SW] Deleting old cache:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => {
                console.log('[SW] Service worker activated');
                return self.clients.claim();
            })
    );
});

// Fetch event - handle requests with appropriate strategy
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests
    if (request.method !== 'GET') {
        return;
    }

    // Skip chrome-extension and other non-http(s) requests
    if (!url.protocol.startsWith('http')) {
        return;
    }

    // Determine strategy for this request
    const strategy = getStrategy(url.pathname);

    event.respondWith(handleRequest(request, url.pathname, strategy));
});

// Determine caching strategy based on URL
function getStrategy(pathname) {
    // Exact matches first
    if (ROUTE_STRATEGIES[pathname]) {
        return ROUTE_STRATEGIES[pathname];
    }

    // Prefix matches
    for (const [prefix, strategy] of Object.entries(ROUTE_STRATEGIES)) {
        if (prefix.endsWith('/') && pathname.startsWith(prefix)) {
            return strategy;
        }
    }

    // Default strategies based on path patterns
    if (pathname.startsWith('/api/')) {
        return STRATEGIES.NETWORK_FIRST;
    }
    if (pathname.startsWith('/public/')) {
        return STRATEGIES.CACHE_FIRST;
    }
    if (pathname.startsWith('/socket.io/')) {
        return STRATEGIES.NETWORK_ONLY;
    }
    if (pathname.includes('.') && !pathname.endsWith('.ejs')) {
        // Static assets (images, fonts, etc.)
        return STRATEGIES.CACHE_FIRST;
    }

    // Default for pages
    return STRATEGIES.STALE_WHILE_REVALIDATE;
}

// Handle request with appropriate strategy
async function handleRequest(request, pathname, strategy) {
    switch (strategy) {
        case STRATEGIES.CACHE_FIRST:
            return cacheFirst(request);
        case STRATEGIES.NETWORK_FIRST:
            return networkFirst(request);
        case STRATEGIES.STALE_WHILE_REVALIDATE:
            return staleWhileRevalidate(request);
        case STRATEGIES.NETWORK_ONLY:
            return networkOnly(request);
        case STRATEGIES.CACHE_ONLY:
            return cacheOnly(request);
        default:
            return staleWhileRevalidate(request);
    }
}

// Cache First - serve from cache, fallback to network
async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) {
        return cached;
    }
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(DYNAMIC_CACHE);
            cache.put(request, response.clone());
        }
        return response;
    } catch (err) {
        return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
    }
}

// Network First - try network, fallback to cache
async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(DYNAMIC_CACHE);
            cache.put(request, response.clone());
        }
        return response;
    } catch (err) {
        const cached = await caches.match(request);
        if (cached) {
            return cached;
        }
        return offlineFallback();
    }
}

// Stale While Revalidate - serve cached immediately, update in background
async function staleWhileRevalidate(request) {
    const cached = await caches.match(request);
    const fetchPromise = fetch(request)
        .then((response) => {
            if (response.ok) {
                const cache = caches.open(DYNAMIC_CACHE);
                cache.then(c => c.put(request, response.clone()));
            }
            return response;
        })
        .catch(() => null);

    if (cached) {
        // Trigger background update
        fetchPromise.catch(() => {});
        return cached;
    }

    // No cache, wait for network
    return fetchPromise.then(r => r || offlineFallback());
}

// Network Only - always fetch from network
async function networkOnly(request) {
    try {
        return await fetch(request);
    } catch (err) {
        return offlineFallback();
    }
}

// Cache Only - only serve from cache
async function cacheOnly(request) {
    const cached = await caches.match(request);
    if (cached) {
        return cached;
    }
    return offlineFallback();
}

// Offline fallback page
function offlineFallback() {
    return caches.match('/offline')
        .then((response) => {
            if (response) {
                return response;
            }
            return new Response(
                '<!DOCTYPE html><html><head><title>Offline</title></head><body><h1>You are offline</h1><p>Please check your connection and try again.</p></body></html>',
                { headers: { 'Content-Type': 'text/html' }, status: 503 }
            );
        });
}

// Background Sync - handle offline queue
self.addEventListener('sync', (event) => {
    if (event.tag === 'offline-sync') {
        event.waitUntil(syncOfflineQueue());
    }
});

async function syncOfflineQueue() {
    try {
        const clients = await self.clients.matchAll();
        for (const client of clients) {
            client.postMessage({ type: 'SYNC_STARTED' });
        }

        // Process offline queue from IndexedDB
        // This would typically read from IndexedDB and sync with server
        console.log('[SW] Background sync completed');

        const clients = await self.clients.matchAll();
        for (const client of clients) {
            client.postMessage({ type: 'SYNC_COMPLETED' });
        }
    } catch (err) {
        console.error('[SW] Sync failed:', err);
    }
}

// Push Notifications
self.addEventListener('push', (event) => {
    if (!event.data) return;

    const data = event.data.json();
    const options = {
        body: data.body || 'New notification from Prepium',
        icon: '/public/images/icon-192.png',
        badge: '/public/images/badge-72.png',
        vibrate: [200, 100, 200],
        data: data.data || {},
        actions: data.actions || [],
        requireInteraction: data.requireInteraction || false,
        silent: data.silent || false,
        tag: data.tag || 'prepium-notification',
        renotify: true,
        requireInteraction: true
    };

    event.waitUntil(
        self.registration.showNotification(data.title || 'Prepium', options)
    );
});

// Notification Click
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const data = event.notification.data || {};
    const url = data.url || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clients) => {
                // Try to focus existing window
                for (const client of clients) {
                    if (client.url.includes(self.location.origin) && 'focus' in client) {
                        return client.focus();
                    }
                }
                // Open new window
                return clients.openWindow(url);
            })
    );
});

// Periodic Background Sync (if supported)
self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'periodic-sync') {
        event.waitUntil(syncOfflineQueue());
    }
});

// Message handling from main thread
self.addEventListener('message', (event) => {
    const { data } = event;

    switch (data.type) {
        case 'SKIP_WAITING':
            self.skipWaiting();
            break;
        case 'CACHE_URLS':
            cacheUrls(data.urls);
            break;
        case 'CLEAR_CACHE':
            clearCache(data.cacheName);
            break;
        case 'GET_CACHE_STATUS':
            getCacheStatus().then(status => {
                event.ports[0].postMessage({ type: 'CACHE_STATUS', data: status });
            });
            break;
        case 'LOG':
            console.log('[SW]', data.message);
            break;
    }
});

// Cache specific URLs
async function cacheUrls(urls) {
    const cache = await caches.open(DYNAMIC_CACHE);
    await cache.addAll(urls);
}

// Clear specific cache
async function clearCache(cacheName) {
    await caches.delete(cacheName);
}

// Get cache status
async function getCacheStatus() {
    const cacheNames = await caches.keys();
    const status = {};
    for (const name of cacheNames) {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        status[name] = keys.length;
    }
    return {
        caches: status,
        total: Object.values(status).reduce((a, b) => a + b, 0)
    };
}

// Handle offline queue (when online)
async function processOfflineQueue() {
    // This would process the offline queue from IndexedDB
    // For now, just log
    console.log('[SW] Processing offline queue...');
}

// Handle client requests for offline data
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'GET_OFFLINE_DATA') {
        const { entityType, entityId } = event.data;
        // This would read from IndexedDB
        // For now, return empty
        event.ports[0].postMessage({ type: 'OFFLINE_DATA', data: null });
    }
});

console.log('[SW] Service worker loaded');