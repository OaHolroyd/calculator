export {};

/** Worker global for the app's offline service worker. */
declare const self: ServiceWorkerGlobalScope;

/** Build revision and relative paths for the files available offline. */
declare const PRECACHE: { revision: string; files: string[] };

const scope = self.registration.scope;
const scopeUrl = new URL(scope);
const cachePrefix = `calculator:${scope}:`;
const cacheName = `${cachePrefix}${PRECACHE.revision}`;
const indexUrl = new URL('index.html', scope);

/**
 * Cache the entire app before this worker can take control.
 * @return A promise that rejects if any build file is unavailable.
 */
async function cacheApp(): Promise<void> {
  const requests: Request[] = [];
  for (const file of PRECACHE.files) {
    requests.push(new Request(new URL(file, scope), { cache: 'reload' }));
  }
  const cache = await caches.open(cacheName);
  await cache.addAll(requests);
}

/**
 * Remove old caches for this app and control existing pages on first activation.
 * @return A promise that resolves after cache cleanup and client takeover.
 */
async function activateApp(): Promise<void> {
  for (const name of await caches.keys()) {
    if (name.startsWith(cachePrefix) && name !== cacheName) {
      await caches.delete(name);
    }
  }
  await self.clients.claim();
}

/**
 * Serve a build file from this revision's cache, fetching uncached URLs normally.
 * @param request Request made by an app page.
 * @return The cached or network response for the request.
 */
async function respond(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const isAppPage = request.mode === 'navigate' &&
    (url.pathname === scopeUrl.pathname || url.pathname === indexUrl.pathname);
  const cache = await caches.open(cacheName);
  return await cache.match(isAppPage ? indexUrl.href : request) ?? fetch(request);
}

/**
 * Delay installation until the app is available offline.
 * @param event Worker installation event.
 */
function install(event: ExtendableEvent): void {
  event.waitUntil(cacheApp());
}

/**
 * Finish activation after the previous revision is no longer in use.
 * @param event Worker activation event.
 */
function activate(event: ExtendableEvent): void {
  event.waitUntil(activateApp());
}

/**
 * Intercept GET requests within the app's URL scope.
 * @param event Request event from a controlled page.
 */
function handleFetch(event: FetchEvent): void {
  const { request } = event;
  if (request.method === 'GET' && request.url.startsWith(scope)) {
    event.respondWith(respond(request));
  }
}

self.addEventListener('install', install);
self.addEventListener('activate', activate);
self.addEventListener('fetch', handleFetch);
