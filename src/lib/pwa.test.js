import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CACHE_LIMIT,
  SHELL_CACHE,
  createOfflineTracker,
  createSWRegistration,
  shouldRegisterSW,
} from './pwa'

function eventTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, fn) {
      const set = listeners.get(type) ?? new Set()
      set.add(fn)
      listeners.set(type, set)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    emit(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event)
    },
    count(type) {
      return listeners.get(type)?.size ?? 0
    },
  }
}

function makeWorker(state = 'installing') {
  const target = eventTarget()
  const worker = {
    state,
    postMessage: vi.fn(),
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    setState(next) {
      worker.state = next
      target.emit('statechange', { target: worker })
    },
  }
  return worker
}

function installServiceWorker({ controller = { id: 'existing' } } = {}) {
  const target = eventTarget()
  const registration = {
    installing: null,
    waiting: null,
    active: null,
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
  }
  const register = vi.fn(async () => registration)
  const container = {
    controller,
    register,
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
  }
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: container,
  })
  return { container, registration, register, emit: target.emit }
}

function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value })
}

beforeEach(() => {
  setOnLine(true)
})

afterEach(() => {
  vi.restoreAllMocks()
  delete navigator.serviceWorker
  setOnLine(true)
})

describe('pwa constants', () => {
  it('exposes the versioned shell cache and entry cap that public/sw.js mirrors', () => {
    expect(SHELL_CACHE).toBe('docket-shell-v1')
    expect(CACHE_LIMIT).toBe(60)
  })
})

describe('shouldRegisterSW', () => {
  it('registers only in production builds', () => {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {} })
    expect(shouldRegisterSW({ PROD: true })).toBe(true)
    expect(shouldRegisterSW({ PROD: false })).toBe(false)
    expect(shouldRegisterSW({ DEV: true, PROD: false })).toBe(false)
    expect(shouldRegisterSW(undefined)).toBe(false)
  })

  it('does not register when service workers are unavailable', () => {
    delete navigator.serviceWorker
    expect(shouldRegisterSW({ PROD: true })).toBe(false)
  })
})

describe('createSWRegistration', () => {
  it('registers /sw.js and reports an installed worker over an existing controller as an update', async () => {
    const { container, registration, register, emit } = installServiceWorker()
    const onUpdate = vi.fn()
    const onInstalled = vi.fn()
    const handle = await createSWRegistration({ onUpdate, onInstalled, container, reload: vi.fn() })

    expect(register).toHaveBeenCalledWith('/sw.js')

    const worker = makeWorker('installing')
    registration.installing = worker
    emit('updatefound')
    expect(onUpdate).not.toHaveBeenCalled()

    worker.setState('installed')

    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith(worker)
    expect(onInstalled).not.toHaveBeenCalled()

    handle.dispose()
  })

  it('reports the first install separately when no controller exists', async () => {
    const { container, registration, emit } = installServiceWorker({ controller: null })
    const onUpdate = vi.fn()
    const onInstalled = vi.fn()
    const handle = await createSWRegistration({ onUpdate, onInstalled, container, reload: vi.fn() })

    const worker = makeWorker('installing')
    registration.installing = worker
    emit('updatefound')
    worker.setState('installed')

    expect(onInstalled).toHaveBeenCalledWith(worker)
    expect(onUpdate).not.toHaveBeenCalled()

    handle.dispose()
  })

  it('reports an already-waiting worker as an update on registration', async () => {
    const { container, registration } = installServiceWorker()
    const worker = makeWorker('installed')
    registration.waiting = worker
    const onUpdate = vi.fn()

    const handle = await createSWRegistration({
      onUpdate,
      onInstalled: vi.fn(),
      container,
      reload: vi.fn(),
    })

    expect(onUpdate).toHaveBeenCalledWith(worker)
    handle.dispose()
  })

  it('applies an update via SKIP_WAITING and reloads once on controllerchange', async () => {
    const { container, emit } = installServiceWorker()
    const reload = vi.fn()
    const handle = await createSWRegistration({
      onUpdate: vi.fn(),
      onInstalled: vi.fn(),
      container,
      reload,
    })
    const worker = makeWorker('installed')

    handle.applyUpdate(worker)
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(reload).not.toHaveBeenCalled()

    emit('controllerchange')
    emit('controllerchange')

    expect(reload).toHaveBeenCalledTimes(1)
    handle.dispose()
  })

  it('does not reload on a first-install controllerchange', async () => {
    const { container, emit } = installServiceWorker({ controller: null })
    const reload = vi.fn()
    const handle = await createSWRegistration({
      onUpdate: vi.fn(),
      onInstalled: vi.fn(),
      container,
      reload,
    })

    emit('controllerchange')

    expect(reload).not.toHaveBeenCalled()
    handle.dispose()
  })

  it('stops listening after dispose', async () => {
    const { container, emit } = installServiceWorker()
    const reload = vi.fn()
    const handle = await createSWRegistration({
      onUpdate: vi.fn(),
      onInstalled: vi.fn(),
      container,
      reload,
    })
    const worker = makeWorker('installed')

    handle.dispose()
    handle.applyUpdate(worker)
    emit('controllerchange')

    expect(reload).not.toHaveBeenCalled()
    expect(container.removeEventListener).toBeTypeOf('function')
  })
})

describe('createOfflineTracker', () => {
  it('starts from navigator.onLine and reports transitions', () => {
    const onChange = vi.fn()
    setOnLine(true)

    const dispose = createOfflineTracker({ onChange })

    expect(onChange).toHaveBeenCalledWith(true)

    setOnLine(false)
    window.dispatchEvent(new Event('offline'))
    expect(onChange).toHaveBeenLastCalledWith(false)

    setOnLine(true)
    window.dispatchEvent(new Event('online'))
    expect(onChange).toHaveBeenLastCalledWith(true)

    expect(onChange).toHaveBeenCalledTimes(3)
    dispose()
  })

  it('removes its listeners when disposed', () => {
    const onChange = vi.fn()
    const dispose = createOfflineTracker({ onChange })
    onChange.mockClear()

    dispose()
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))

    expect(onChange).not.toHaveBeenCalled()
  })
})
