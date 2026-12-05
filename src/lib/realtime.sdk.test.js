// R-038 regression: a view swap must reattach the consignments listener even
// when the topic key does not change (`consignments/*` -> `consignments/*`).
//
// The PocketBase JS SDK 0.29.0 `RealtimeService` only calls
// `addAllSubscriptionListeners()` from `sendSubscriptions()` when
// `hasUnsentSubscriptions()` is true, and that check compares topic *keys*.
// Mocking the SDK with call-count assertions cannot catch the attach failure, so
// this test drives the real `RealtimeService` with a minimal fake `EventSource`
// that mirrors the SDK's transport contract.

import { RealtimeService } from 'pocketbase'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeConsignments } from './realtime'

let originalEventSource

class FakeEventSource {
  static instances = []

  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closed = false
    FakeEventSource.instances.push(this)
  }

  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type).add(callback)
  }

  removeEventListener(type, callback) {
    this.listeners.get(type)?.delete(callback)
  }

  close() {
    this.closed = true
  }

  listenerCount(topic) {
    return this.listeners.get(topic)?.size ?? 0
  }

  // Emulate the server's `PB_CONNECT` handshake: it supplies the client id the
  // SDK uses to replay/subscribe topics.
  connect(clientId) {
    for (const callback of [...(this.listeners.get('PB_CONNECT') ?? [])]) {
      callback({ lastEventId: clientId })
    }
  }

  // Emulate the server pushing a realtime record event for a topic.
  deliver(topic, payload) {
    for (const callback of [...(this.listeners.get(topic) ?? [])]) {
      callback({ data: JSON.stringify(payload) })
    }
  }
}

function makeSdkClient() {
  const client = {
    buildURL: (path) => `http://localhost${path}`,
    cancelRequest: vi.fn(),
    send: vi.fn(() => Promise.resolve({})),
    // Mirror the SDK's collection.service delegation to the realtime service.
    collection: (name) => ({
      subscribe: (topic, callback, options) =>
        client.realtime.subscribe(`${name}/${topic}`, callback, options),
      unsubscribe: (topic) =>
        topic
          ? client.realtime.unsubscribe(`${name}/${topic}`)
          : client.realtime.unsubscribeByPrefix(name),
    }),
  }
  client.realtime = new RealtimeService(client)

  return { client }
}

async function waitFor(predicate, { timeout = 1000, interval = 5 } = {}) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (predicate()) return
    // A macrotask lets the SDK's queued microtasks (submit/connect) flush.
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
  throw new Error('waitFor timed out')
}

beforeEach(() => {
  originalEventSource = globalThis.EventSource
  globalThis.EventSource = FakeEventSource
  FakeEventSource.instances = []
})

afterEach(() => {
  globalThis.EventSource = originalEventSource
  FakeEventSource.instances = []
})

describe('consignments realtime after a same-topic view swap (R-038)', () => {
  it('delivers the next incoming event to the NEW handler after Board -> Archive -> Board', async () => {
    const { client } = makeSdkClient()

    // Initial Board mount: connect and attach the first handler.
    const firstHandler = vi.fn()
    const unsubscribeFirst = subscribeConsignments(
      { view: 'board', onUpdate: firstHandler },
      client
    )

    await waitFor(() => FakeEventSource.instances.length === 1)
    const firstSource = FakeEventSource.instances[0]
    firstSource.connect('client-1')
    await waitFor(() => firstSource.listenerCount('consignments/*') === 1)

    firstSource.deliver('consignments/*', { action: 'update', record: { id: 'AT-1' } })
    expect(firstHandler).toHaveBeenCalledTimes(1)

    // Swap the view: the old handler is torn down and a new handler subscribes
    // to the SAME topic key, exactly as the App's view-bound effect does.
    unsubscribeFirst()
    const secondHandler = vi.fn()
    const unsubscribeSecond = subscribeConsignments(
      { view: 'archive', onUpdate: secondHandler },
      client
    )

    // On the current (buggy) code the SDK stays "connected", the topic key set
    // is unchanged and the new listener is never attached, so no second
    // EventSource is created. On the fixed code the clean re-subscribe drops the
    // old topic and reconnects. Wait briefly for the reconnect rather than
    // failing on the timeout, so the assertion below fails with the real reason.
    await waitFor(() => FakeEventSource.instances.length >= 2, { timeout: 100 }).catch(() => {})
    const secondSource = FakeEventSource.instances.at(-1)
    if (secondSource !== firstSource) {
      secondSource.connect('client-2')
      await waitFor(() => secondSource.listenerCount('consignments/*') === 1)
    }

    secondSource.deliver('consignments/*', { action: 'create', record: { id: 'AT-2' } })

    expect(secondHandler).toHaveBeenCalledWith(
      { action: 'create', record: { id: 'AT-2' } },
      'archive'
    )
    expect(firstHandler).toHaveBeenCalledTimes(1)

    await unsubscribeSecond()
  })
})
