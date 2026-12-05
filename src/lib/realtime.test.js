import { describe, expect, it, vi } from 'vitest'
import {
  OPTIMISTIC_TTL_MS,
  createOptimisticIds,
  shouldApplyEvent,
  subscribeConsignments,
  subscribeOrders,
  subscribeReconnect,
} from './realtime'

function deferred() {
  let resolve
  const promise = new Promise((r) => {
    resolve = r
  })
  return { promise, resolve }
}

async function settle() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function fakeClient({ subscribeResult } = {}) {
  const services = new Map()
  const client = {
    collection: vi.fn((name) => {
      if (!services.has(name)) {
        services.set(name, {
          subscribe: vi.fn(
            subscribeResult ??
              (() => {
                const unsubscribe = vi.fn()
                return Promise.resolve(unsubscribe)
              })
          ),
        })
      }
      return services.get(name)
    }),
  }
  return { client, services }
}

describe('createOptimisticIds', () => {
  it('suppresses ids until their ttl expires', () => {
    let now = 1000
    const ids = createOptimisticIds({ ttlMs: 5000, now: () => now })

    ids.add('o1')
    expect(ids.has('o1')).toBe(true)

    now = 5999
    expect(ids.has('o1')).toBe(true)

    now = 6000
    expect(ids.has('o1')).toBe(false)
    expect(ids.size).toBe(0)
  })

  it('allows explicit deletion and ignores empty ids', () => {
    const ids = createOptimisticIds()
    ids.add('')
    expect(ids.size).toBe(0)

    ids.add('o1')
    ids.delete('o1')
    expect(ids.has('o1')).toBe(false)
    expect(OPTIMISTIC_TTL_MS).toBe(5000)
  })
})

describe('shouldApplyEvent', () => {
  it('skips echoes of own optimistic ids', () => {
    const ids = createOptimisticIds()
    ids.add('c1')
    expect(shouldApplyEvent({ action: 'update', record: { id: 'c1' } }, ids)).toBe(false)
  })

  it('applies events for other records', () => {
    const ids = createOptimisticIds()
    ids.add('c1')
    expect(shouldApplyEvent({ action: 'update', record: { id: 'c2' } }, ids)).toBe(true)
  })

  it('accepts arrays and sets as well as the tracker', () => {
    expect(shouldApplyEvent({ record: { id: 'x' } }, ['x'])).toBe(false)
    expect(shouldApplyEvent({ record: { id: 'x' } }, new Set(['x']))).toBe(false)
    expect(shouldApplyEvent({ record: { id: 'y' } }, ['x'])).toBe(true)
  })

  it('applies events without a record id', () => {
    expect(shouldApplyEvent({ action: 'update' }, createOptimisticIds())).toBe(true)
    expect(shouldApplyEvent(null, createOptimisticIds())).toBe(true)
  })
})

describe('subscribeConsignments', () => {
  it('subscribes to the consignments collection for the mounted view and unsubscribes on cleanup', async () => {
    const { client, services } = fakeClient()
    const onUpdate = vi.fn()

    const unsubscribe = subscribeConsignments({ view: 'board', onUpdate }, client)
    const service = services.get('consignments')

    expect(service.subscribe).toHaveBeenCalledTimes(1)
    expect(service.subscribe.mock.calls[0][0]).toBe('*')
    expect(service.subscribe.mock.calls[0][1]).toEqual(expect.any(Function))

    const handler = service.subscribe.mock.calls[0][1]
    handler({ action: 'update', record: { id: 'c1' } })
    expect(onUpdate).toHaveBeenCalledWith({ action: 'update', record: { id: 'c1' } }, 'board')

    unsubscribe()
    const unsub = await service.subscribe.mock.results[0].value
    expect(unsub).toHaveBeenCalledTimes(1)
  })

  it('unsubscribes immediately if the component unmounts before subscribe resolves', async () => {
    const pending = deferred()
    const { client, services } = fakeClient({
      subscribeResult: () => pending.promise,
    })

    const unsubscribe = subscribeConsignments({ view: 'archive', onUpdate: vi.fn() }, client)
    unsubscribe()

    const unsub = vi.fn()
    pending.resolve(unsub)
    await pending.promise
    await Promise.resolve()

    expect(unsub).toHaveBeenCalledTimes(1)
    expect(services.get('consignments').subscribe).toHaveBeenCalledTimes(1)
  })

  it('waits for the SDK teardown before the next view subscribes (serialized swap)', async () => {
    let hold = null
    const subscribe = vi.fn(() => Promise.resolve(vi.fn()))
    const unsubscribe = vi.fn(() => (hold ? hold.promise : Promise.resolve()))
    const service = { subscribe, unsubscribe }
    const client = { collection: vi.fn(() => service) }

    const unsubscribeBoard = subscribeConsignments(
      { view: 'board', onUpdate: vi.fn() },
      client
    )
    await settle()
    expect(subscribe).toHaveBeenCalledTimes(1)

    // Hold the SDK teardown; the Archive subscribe must not reach the SDK yet.
    hold = deferred()
    const teardown = unsubscribeBoard()
    subscribeConsignments({ view: 'archive', onUpdate: vi.fn() }, client)
    await settle()
    expect(subscribe).toHaveBeenCalledTimes(1)

    hold.resolve()
    await teardown
    await settle()
    expect(subscribe).toHaveBeenCalledTimes(2)
  })

  it('resolves the returned unsubscribe only after the SDK unsubscribe settles', async () => {
    const gate = deferred()
    const sdkUnsubscribe = vi.fn(() => gate.promise)
    const service = {
      subscribe: vi.fn(() => Promise.resolve(sdkUnsubscribe)),
      unsubscribe: vi.fn(() => Promise.resolve()),
    }
    const client = { collection: vi.fn(() => service) }

    const unsubscribe = subscribeConsignments({ view: 'board', onUpdate: vi.fn() }, client)
    await settle()
    expect(sdkUnsubscribe).not.toHaveBeenCalled()

    const teardown = unsubscribe()
    await settle()
    expect(sdkUnsubscribe).toHaveBeenCalledTimes(1)

    let resolved = false
    teardown.then(() => {
      resolved = true
    })
    await settle()
    expect(resolved).toBe(false)

    gate.resolve()
    await teardown
    expect(resolved).toBe(true)
  })

  it('is a no-op without a PocketBase client (fixtures/dev mode)', () => {
    expect(() => subscribeConsignments({ view: 'board', onUpdate: vi.fn() }, null)()).not.toThrow()
  })

  it('does not subscribe without a view or handler', () => {
    const { client, services } = fakeClient()
    subscribeConsignments({ onUpdate: vi.fn() }, client)()
    subscribeConsignments({ view: 'board' }, client)()
    expect(services.get('consignments')).toBeUndefined()
  })
})

describe('subscribeOrders (drawer lifetime)', () => {
  it('subscribes to orders and only forwards events for the open consignment', async () => {
    const { client, services } = fakeClient()
    const handler = vi.fn()

    const unsubscribe = subscribeOrders('c1', handler, client)
    const service = services.get('orders')
    expect(service.subscribe).toHaveBeenCalledTimes(1)

    const cb = service.subscribe.mock.calls[0][1]
    cb({ action: 'update', record: { id: 'o1', consignment: 'c1' } })
    cb({ action: 'update', record: { id: 'o2', consignment: 'c2' } })
    cb({ action: 'update', record: { id: 'o3', consignment: ['c1'] } })

    expect(handler).toHaveBeenCalledTimes(2)
    expect(handler.mock.calls[0][0].record.id).toBe('o1')
    expect(handler.mock.calls[1][0].record.id).toBe('o3')

    unsubscribe()
    const unsub = await service.subscribe.mock.results[0].value
    expect(unsub).toHaveBeenCalledTimes(1)
  })

  it('is a no-op without a consignment id or client', () => {
    const { client, services } = fakeClient()
    subscribeOrders(null, vi.fn(), client)()
    subscribeOrders('c1', vi.fn(), null)()
    expect(services.get('orders')).toBeUndefined()
  })
})

describe('subscribeReconnect', () => {
  it('refreshes once on a reconnection and coalesces rapid events', () => {
    const target = new EventTarget()
    let now = 0
    const onReconnect = vi.fn()

    const unsubscribe = subscribeReconnect(onReconnect, {
      target,
      cooldownMs: 1000,
      now: () => now,
    })

    target.dispatchEvent(new Event('online'))
    now = 500
    target.dispatchEvent(new Event('online'))
    expect(onReconnect).toHaveBeenCalledTimes(1)

    now = 1500
    target.dispatchEvent(new Event('online'))
    expect(onReconnect).toHaveBeenCalledTimes(2)

    unsubscribe()
    target.dispatchEvent(new Event('online'))
    expect(onReconnect).toHaveBeenCalledTimes(2)
  })

  it('is a no-op without a callback', () => {
    expect(() => subscribeReconnect(null)()).not.toThrow()
  })
})
