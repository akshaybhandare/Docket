// Docket service worker — hand-rolled, zero-dependency, no build step.
//
// Keep these constants in sync with src/lib/pwa.js:
//   SHELL_CACHE → the versioned shell cache name
//   CACHE_LIMIT → same-origin static entry cap, LRU-trimmed on write
const SHELL_CACHE = 'docket-shell-v1'
const CACHE_LIMIT = 60
const SHELL_URL = '/index.html'

self.addEventListener('install', () => {
  // The shell is cached on the first successful navigation; activating early
  // is user-initiated (see the SKIP_WAITING message below).
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith('docket-shell-') && name !== SHELL_CACHE)
          .map((name) => caches.delete(name))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // PocketBase data is always network-only — never cached, never replayed.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return

  // Cross-origin (fonts CDN, PocketBase file URLs): pass through, never cache.
  if (url.origin !== self.location.origin) return

  // Non-GET requests are never cached.
  if (request.method !== 'GET') return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(event, request))
    return
  }

  event.respondWith(cacheFirst(event, request))
})

async function networkFirstNavigation(event, request) {
  const cache = await caches.open(SHELL_CACHE)
  try {
    const response = await fetch(request)
    if (response.ok) {
      // Cache the SPA shell on the first successful navigation, regardless of
      // which route was requested.
      event.waitUntil(cache.put(SHELL_URL, response.clone()).catch(() => {}))
    }
    return response
  } catch (error) {
    const cached = (await cache.match(SHELL_URL)) ?? (await cache.match(request))
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(event, request) {
  const cache = await caches.open(SHELL_CACHE)
  const cached = await cache.match(request)

  if (cached) {
    // Stale-while-revalidate: keep serving instantly, refresh in the background.
    event.waitUntil(revalidate(cache, request))
    return cached
  }

  const response = await fetch(request)
  if (response.ok) {
    event.waitUntil(
      (async () => {
        await cache.put(request, response.clone())
        await trimCache(cache)
      })().catch(() => {})
    )
  }
  return response
}

async function revalidate(cache, request) {
  try {
    const response = await fetch(request)
    if (!response.ok) return
    await cache.put(request, response.clone())
    await trimCache(cache)
  } catch {
    // Offline: the cached copy already served the request.
  }
}

async function trimCache(cache) {
  const keys = await cache.keys()
  const excess = keys.length - CACHE_LIMIT
  if (excess <= 0) return
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)))
}
