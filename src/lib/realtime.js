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

// R-038: the SDK only reattaches EventSource listeners when the *set* of
// non-empty topic keys changes (`hasUnsentSubscriptions()` compares keys, not
// listeners). A view swap keeps the key `consignments/*`, so the new handler is
// pushed but never attached. Serialize swaps per client and drop the topic
// before subscribing again so the key set really changes and the SDK reconnects.
const swapChains = new WeakMap()

function queueSwap(pbClient, task) {
  const previous = swapChains.get(pbClient)
  let run

  if (previous) {
    run = previous.then(task, task)
  } else {
    // Run the first task immediately so an unchanged call stays synchronous up
    // to its first await (keeps the SDK call observable without a tick).
    try {
      run = Promise.resolve(task())
    } catch (error) {
      run = Promise.reject(error)
    }
  }

  swapChains.set(
    pbClient,
    run.then(
      () => undefined,
      () => undefined
    )
  )
  return run
}

function subscribeViewCollection(pbClient, collection, topic, handler) {
  const service = pbClient.collection(collection)
  if (!service || typeof service.subscribe !== 'function') return () => Promise.resolve()

  let active = true
  let sdkUnsubscribe = null

  const install = queueSwap(pbClient, async () => {
    // Force the SDK to drop the previous same-topic listener *and* its
    // `lastSentSubscriptions` key set; without this the next subscribe is a
    // no-op at the EventSource level.
    if (typeof service.unsubscribe === 'function') {
      try {
        await service.unsubscribe(topic)
      } catch {
        // Realtime is an enhancement; keep trying to subscribe.
      }
    }
    if (!active) return

    let fn
    try {
      fn = await service.subscribe(topic, handler)
    } catch {
      return
    }

    if (!active) {
      // Unmounted while the SDK was connecting: undo the late subscription.
      try {
        await fn?.()
      } catch {
        // Best-effort cleanup.
      }
      return
    }
    sdkUnsubscribe = fn
  })
  install.catch(() => {
    // Realtime is an enhancement; a failed subscription must not break views.
  })

  return () => {
    active = false
    // Queue teardown behind any in-flight install so a subsequent view cannot
    // subscribe before this unsubscribe has reached the SDK.
    return queueSwap(pbClient, async () => {
      const fn = sdkUnsubscribe
      sdkUnsubscribe = null
      if (fn) {
        try {
          await fn()
        } catch {
          // Best-effort cleanup.
        }
      }
      if (typeof service.unsubscribe === 'function') {
        try {
          await service.unsubscribe(topic)
        } catch {
          // Best-effort cleanup.
        }
      }
    })
  }
}

export function subscribeConsignments({ view, onUpdate } = {}, pbClient) {
  if (!view || typeof onUpdate !== 'function') return () => Promise.resolve()
  if (!pbClient || typeof pbClient.collection !== 'function') return () => Promise.resolve()

  return subscribeViewCollection(pbClient, 'consignments', '*', (event) => onUpdate(event, view))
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
