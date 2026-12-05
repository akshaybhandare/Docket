// PWA helpers — registration gating, update detection, offline transitions.
//
// PROD-only by design: the service worker is never registered in dev. All
// window/navigator access is guarded so this module is safe to import in jsdom.
//
// Keep these constants in sync with public/sw.js (plain-JS worker, no imports):
//   SHELL_CACHE → the versioned shell cache name
//   CACHE_LIMIT → same-origin static entry cap, LRU-trimmed on write
export const SHELL_CACHE = 'docket-shell-v1'
export const CACHE_LIMIT = 60

export const SW_URL = '/sw.js'

function getServiceWorkerContainer() {
  if (typeof navigator === 'undefined') return null
  return navigator.serviceWorker ?? null
}

function defaultReload() {
  if (typeof window !== 'undefined') window.location.reload()
}

export function shouldRegisterSW(env) {
  return Boolean(env?.PROD) && Boolean(getServiceWorkerContainer())
}

function notifyInstalled(worker, { controller, onUpdate, onInstalled, isDisposed }) {
  if (isDisposed() || !worker || worker.state !== 'installed') return
  if (controller) onUpdate?.(worker)
  else onInstalled?.(worker)
}

export async function createSWRegistration({
  onUpdate,
  onInstalled,
  container = getServiceWorkerContainer(),
  reload = defaultReload,
} = {}) {
  if (!container?.register) {
    return { registration: null, applyUpdate: () => false, dispose: () => {} }
  }

  const registration = await container.register(SW_URL)
  let disposed = false
  let reloadRequested = false
  let reloaded = false

  const isDisposed = () => disposed
  const wiredWorkers = new WeakSet()

  function wireWorker(worker) {
    if (!worker || wiredWorkers.has(worker)) return
    wiredWorkers.add(worker)

    const onStateChange = () => {
      if (worker.state !== 'installed') return
      worker.removeEventListener?.('statechange', onStateChange)
      notifyInstalled(worker, {
        controller: container.controller,
        onUpdate,
        onInstalled,
        isDisposed,
      })
    }

    worker.addEventListener?.('statechange', onStateChange)
    // `updatefound` can fire after the worker already reached `installed`.
    if (worker.state === 'installed') onStateChange()
  }

  function onUpdateFound() {
    wireWorker(registration.installing ?? registration.waiting)
  }

  function onControllerChange() {
    if (disposed || !reloadRequested || reloaded) return
    reloaded = true
    reload()
  }

  registration.addEventListener?.('updatefound', onUpdateFound)
  container.addEventListener?.('controllerchange', onControllerChange)

  // Already waiting when this page loaded (e.g. update found mid-session).
  const waiting = registration.waiting ?? registration.installing
  if (registration.waiting) wireWorker(registration.waiting)

  return {
    registration,
    applyUpdate(worker = registration.waiting ?? waiting) {
      if (!worker || typeof worker.postMessage !== 'function') return false
      reloadRequested = true
      worker.postMessage({ type: 'SKIP_WAITING' })
      return true
    },
    dispose() {
      if (disposed) return
      disposed = true
      registration.removeEventListener?.('updatefound', onUpdateFound)
      container.removeEventListener?.('controllerchange', onControllerChange)
    },
  }
}

export function createOfflineTracker({ onChange } = {}) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return () => {}
  }

  const emit = () => onChange?.(navigator.onLine !== false)
  const onOnline = () => emit()
  const onOffline = () => emit()

  emit()
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  return () => {
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}
