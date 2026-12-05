// R2 Perf T4 — scoped PocketBase realtime helpers.
//
// Rules encoded here:
// - One `consignments` subscription per mounted view; the caller passes the
//   current view and owns unsubscribe on unmount/view change.
// - `orders` subscriptions are created only for a drawer's lifetime.
// - Own optimistic writes suppress their echo for a short TTL.
// - Reconnecting triggers a single board refresh (coalesced).
//
// Fixtures/dev mode: pass a null client (PocketBase is not configured); every
// helper returns a no-op unsubscribe and no network/realtime work happens.

export const OPTIMISTIC_TTL_MS = 5000
export const RECONNECT_COOLDOWN_MS = 1000

function normalizeId(value) {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

export function createOptimisticIds({ ttlMs = OPTIMISTIC_TTL_MS, now = () => Date.now() } = {}) {
  const expiresAt = new Map()

  function prune() {
    const current = now()
    for (const [id, expires] of expiresAt) {
      if (expires <= current) expiresAt.delete(id)
    }
  }

  return {
    add(id) {
      if (!id) return
      expiresAt.set(id, now() + ttlMs)
    },
    delete(id) {
      expiresAt.delete(id)
    },
    has(id) {
      if (!id) return false
      const expires = expiresAt.get(id)
      if (expires == null) return false
      if (expires <= now()) {
        expiresAt.delete(id)
        return false
      }
      return true
    },
    clear() {
      expiresAt.clear()
    },
    prune,
    get size() {
      prune()
      return expiresAt.size
    },
  }
}

export function shouldApplyEvent(event, optimisticIds) {
  const id = normalizeId(event?.record?.id ?? event?.id)
  if (!id || !optimisticIds) return true
  if (typeof optimisticIds.has === 'function') return !optimisticIds.has(id)
  if (Array.isArray(optimisticIds)) return !optimisticIds.includes(id)
  return true
}

function subscribeCollection(pbClient, collection, topic, handler) {
  if (!pbClient || typeof pbClient.collection !== 'function') return () => {}

  const service = pbClient.collection(collection)
  if (!service || typeof service.subscribe !== 'function') return () => {}

  let active = true
  let unsubscribe = null
  let pending

  try {
    pending = service.subscribe(topic, handler)
  } catch {
    return () => {}
  }

  Promise.resolve(pending)
    .then((fn) => {
      if (!active) {
        try {
          fn?.()
        } catch {
          // Unsubscribing after unmount is best-effort.
        }
        return
      }
      unsubscribe = fn
    })
    .catch(() => {
      // Realtime is an enhancement; a failed subscription must not break views.
    })

  return () => {
    active = false
    if (unsubscribe) {
      const fn = unsubscribe
      unsubscribe = null
      try {
        fn()
      } catch {
        // Best-effort cleanup.
      }
    }
  }
}

export function subscribeConsignments({ view, onUpdate } = {}, pbClient) {
  if (!view || typeof onUpdate !== 'function') return () => {}
  return subscribeCollection(pbClient, 'consignments', '*', (event) => onUpdate(event, view))
}

export function subscribeOrders(consignmentId, handler, pbClient) {
  if (!consignmentId || typeof handler !== 'function') return () => {}
  return subscribeCollection(pbClient, 'orders', '*', (event) => {
    const related = normalizeId(event?.record?.consignment)
    // Orders without a relation are unassigned; they are not part of a drawer.
    if (!related || related !== consignmentId) return
    handler(event)
  })
}

// The PocketBase SDK already reconnects its SSE stream; when the browser comes
// back online we reconcile once. Rapid online events are coalesced so a flaky
// connection cannot trigger a burst of board refreshes.
export function subscribeReconnect(
  onReconnect,
  { target, cooldownMs = RECONNECT_COOLDOWN_MS, now = () => Date.now() } = {}
) {
  if (typeof onReconnect !== 'function') return () => {}

  const bridge = target ?? (typeof window !== 'undefined' ? window : null)
  let active = true
  let lastFired = null

  function fire() {
    if (!active) return
    const current = now()
    if (lastFired !== null && current - lastFired < cooldownMs) return
    lastFired = current
    onReconnect()
  }

  bridge?.addEventListener?.('online', fire)

  return () => {
    active = false
    bridge?.removeEventListener?.('online', fire)
  }
}
