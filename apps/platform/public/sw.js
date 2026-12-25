// Service Worker — App Shell & Dynamic Caching
//
// v2 change: do NOT precache the bare "/" HTML shell anymore. The shell embeds
// references to content-hashed /_next/static chunks; precaching a fixed copy of
// it strands those references after a deploy (the cached shell points at chunk
// hashes that no longer exist), forcing a full re-bootstrap. Navigation is
// NetworkFirst, so the freshest shell (with current chunk hashes) is always
// fetched when online; offline falls back to the last good navigation or /offline.
//
// Bumping the cache name makes the activate handler purge the old caches on the
// next deploy, giving every client a clean slate once. v3: the app icons
// (favicon + /icons/icon-*.png) changed; those PNGs are served Cache-First, so
// the bump is required to evict the stale v2-cached copies. v4: pages are kept
// under their path alone (pageKey), so copies kept under a full URL go.
const CACHE_NAME = 'schenider-v4';
const DYNAMIC_CACHE = 'schenider-dynamic-v4';
// Signing out deletes every cache starting 'schenider-dynamic-' (components/auth/auth-provider.tsx):
// keep that prefix when bumping the version.

// Photos the phone's Share button sent, until the page takes them (lib/product-photos/shared-files.ts).
const SHARED_PHOTOS_CACHE = 'fermi-shared-photos';
const SHARE_PATH = '/products/photos/share';
const MAX_SHARED_PHOTOS = 20;

// Truly-static, version-independent assets safe to precache. NOTE: "/" is
// intentionally excluded (see header) — never precache the HTML shell.
const CORE_ASSETS = [
    '/offline',
    '/manifest.json',
    '/favicon.ico',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            // Resilient precache: don't let one missing asset abort the whole install.
            Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
        )
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.map((key) => {
                    // Delete every cache that isn't the current version (purges v1).
                    if (key !== CACHE_NAME && key !== DYNAMIC_CACHE && key !== SHARED_PHOTOS_CACHE) {
                        return caches.delete(key);
                    }
                    return undefined;
                })
            )
        ).then(() => self.clients.claim()).then(keepOpenPages)
    );
});

// ─────────────────────────────────────────────────────────────────────────────
// Web Push — receive a push notification from the server and show it.
// ─────────────────────────────────────────────────────────────────────────────

self.addEventListener('push', (event) => {
    if (!event.data) return;
    let payload;
    try {
        payload = event.data.json();
    } catch {
        return;
    }
    const title = payload.title || 'New message';
    const options = {
        body: payload.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: payload.tag || undefined,
        // One pop-up per order: a newer step replaces the older one, and still
        // pops up (without renotify a same-tag update would replace it silently).
        renotify: Boolean(payload.tag),
        // Buttons let someone act without opening the app first. Chrome shows at
        // most two; anything beyond that is silently dropped, so the sender only
        // ever supplies two.
        actions: Array.isArray(payload.actions) ? payload.actions.slice(0, 2) : undefined,
        requireInteraction: payload.priority === 'urgent',
        data: {
            conversationId: payload.conversationId || null,
            url: payload.url || null,
            notificationId: payload.notificationId || null,
        },
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

// ─────────────────────────────────────────────────────────────────────────────
// notificationclick — focus an existing app tab or open a new one, then hand
// off the conversationId to the app via postMessage.
// ─────────────────────────────────────────────────────────────────────────────

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const data = event.notification.data || {};
    const conversationId = data.conversationId;
    // Every button is "open": it goes where the notification itself goes.
    const url = data.url;

    event.waitUntil(
        self.clients
            .matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // Focus the first open app window and route it.
                for (const client of clientList) {
                    if (client.url && 'focus' in client) {
                        client.focus();
                        if (conversationId) {
                            client.postMessage({ type: 'open-conversation', conversationId });
                        } else if (url && 'navigate' in client) {
                            client.navigate(url);
                        }
                        return;
                    }
                }
                // No open tab — open a new one at the right place.
                const target = conversationId
                    ? '/orders?chat=' + conversationId
                    : (url || '/orders');
                return self.clients.openWindow(target);
            })
    );
});

self.addEventListener('fetch', (event) => {
    // Skip cross-origin requests
    if (!event.request.url.startsWith(self.location.origin)) return;

    if (event.request.method === 'POST' && new URL(event.request.url).pathname === SHARE_PATH) {
        event.respondWith(takeSharedPhotos(event.request));
        return;
    }

    // Supabase / API requests: network only, never cache.
    if (event.request.url.includes('/supabase') || event.request.url.includes('/api/')) {
        return;
    }

    // Content-hashed build assets + media -> Cache First (immutable; the hash
    // changes when content changes, so a stale cache entry is impossible).
    if (event.request.url.includes('/_next/static/') || event.request.url.match(/\.(png|jpg|jpeg|svg|gif|webp|woff2?|ttf|eot)$/)) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request).then((response) => {
                    if (!response || response.status !== 200 || response.type !== 'basic') return response;
                    const responseClone = response.clone();
                    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone)));
                    return response;
                });
            })
        );
        return;
    }

    // HTML / page navigations -> Network First (always get the latest shell with
    // current chunk hashes), falling back to the last good copy, then /offline.
    if (event.request.mode === 'navigate') {
        if (!mayKeep(event.request.url)) {
            event.respondWith(fetch(event.request).catch(async () => (await caches.match('/offline')) || Response.error()));
            return;
        }
        event.respondWith(openPage(event));
        return;
    }

    // An in-app click asks for the page's data, not its HTML, so a page reached
    // that way was never kept and could not open offline. Fetch its HTML once,
    // after the click itself is answered.
    if (event.request.headers.get('RSC') === '1' && !event.request.headers.has('Next-Router-Prefetch')) {
        event.waitUntil(keepPage(event.request.url));
    }
});

// The photos stay on the phone: the page asks which product they are for, and
// sends them then. A new share replaces one that was never opened.
async function takeSharedPhotos(request) {
    const open = (query) => new Response(null, { status: 303, headers: { Location: '/products/photos?shared=' + query } });
    try {
        const form = await request.formData();
        const photos = form.getAll('photos').filter((file) => typeof file !== 'string' && file.type.startsWith('image/')).slice(0, MAX_SHARED_PHOTOS);
        await caches.delete(SHARED_PHOTOS_CACHE);
        const cache = await caches.open(SHARED_PHOTOS_CACHE);
        for (const [index, photo] of photos.entries()) {
            await cache.put('/shared-photos/' + index, new Response(photo, { headers: { 'content-type': photo.type } }));
        }
        return open(photos.length > 0 ? 'photos' : 'missed');
    } catch {
        // No room on the phone, or a share the browser could not read: the page says to pick them there.
        return open('missed');
    }
}

// How long a page may take before the kept copy opens instead. A weak line
// can hold a request for a minute; the copy opens at once and its own reads
// bring it up to date.
const PAGE_WAIT_MS = 4000;
// How long a page's own loading goes before its copy is completed.
const PAGE_FILES_WAIT_MS = 4000;
// A kept copy younger than this is not fetched again in the background.
const PAGE_FRESH_MS = 12 * 60 * 60 * 1000;
// Old builds' files stay in the shell cache until it is this large.
const MAX_SHELL_ENTRIES = 900;

// Pages whose HTML the server fills in for this person and this moment: a
// request to approve, the store as last saved, what a new owner typed. A kept
// copy would show an old one as if it were now, so these always come from the
// server. lib/service-worker.test.ts fails when such a page is missing here.
const SERVER_FILLED_PAGES = new Set(['/oauth/consent', '/signup', '/store/edit', '/store/onboarding']);
// Pages whose HTML depends on the query: one copy per full address.
const QUERY_PAGES = new Set(['/returns']);

function mayKeep(url) {
    return !SERVER_FILLED_PAGES.has(new URL(url).pathname);
}

// One copy per page: elsewhere the query only picks what the page shows, not its HTML.
function pageKey(url) {
    const page = new URL(url);
    if (!QUERY_PAGES.has(page.pathname)) return page.origin + page.pathname;
    page.searchParams.delete('_rsc'); // the router's own marker on an in-app click
    return page.origin + page.pathname + page.search;
}

function isKeepable(response) {
    return response.ok && !response.redirected && (response.headers.get('content-type') || '').includes('text/html');
}

// Keep a page together with every script and style it names: a copy whose files
// are missing would open blank without internet, so then the older copy stays.
async function savePage(url, response) {
    if (!isKeepable(response)) return;
    const html = await response.clone().text();
    const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || [])];
    // The page is loading these same files right now; let it have the line first.
    await new Promise((resolve) => setTimeout(resolve, PAGE_FILES_WAIT_MS));
    const shell = await caches.open(CACHE_NAME);
    for (const file of files) {
        if (!(await shell.match(file))) await shell.add(file);
    }
    const pages = await caches.open(DYNAMIC_CACHE);
    await pages.put(pageKey(url), response);
    await trimShell(shell);
}

async function openPage(event) {
    const url = event.request.url;
    const fromNetwork = fetch(event.request).then((response) => {
        // A file that did not arrive leaves the older copy in place.
        event.waitUntil(savePage(url, response.clone()).catch(() => undefined));
        return response;
    });
    // Keep the worker alive for a slow answer: it still refreshes the copy.
    event.waitUntil(fromNetwork.catch(() => undefined));

    const kept = await caches.match(pageKey(url), { cacheName: DYNAMIC_CACHE });
    try {
        if (!kept) return await fromNetwork;
        const slow = new Promise((resolve) => setTimeout(() => resolve(kept), PAGE_WAIT_MS));
        return await Promise.race([fromNetwork, slow]);
    } catch {
        // No connection: the kept page, or the page that says so.
        return kept || (await caches.match('/offline')) || Response.error();
    }
}

async function keepPage(url) {
    if (!mayKeep(url)) return;
    const key = pageKey(url);
    const kept = await caches.match(key, { cacheName: DYNAMIC_CACHE });
    const keptAt = kept ? Date.parse(kept.headers.get('date') || '') : NaN;
    if (Date.now() - keptAt < PAGE_FRESH_MS) return;
    try {
        await savePage(key, await fetch(key, { credentials: 'same-origin', headers: { Accept: 'text/html' } }));
    } catch {
        // The line dropped: the next click tries again.
    }
}

// The pages already open when this worker starts were loaded without it, so
// nothing has kept them yet: the first visit, and every visit during an update.
async function keepOpenPages() {
    const open = await self.clients.matchAll({ type: 'window' });
    await Promise.all(open.map((client) => keepPage(client.url)));
}

async function trimShell(cache) {
    // Insertion order: the oldest build's files come first. The precached
    // files (the offline page, the icons) are not build files and stay.
    const keys = (await cache.keys()).filter((request) => request.url.includes('/_next/static/'));
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_SHELL_ENTRIES)).map((request) => cache.delete(request)));
}
