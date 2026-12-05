import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  listActive: vi.fn(),
  listUnassigned: vi.fn(),
  countArchived: vi.fn(),
  listArchived: vi.fn(),
  listCustomers: vi.fn(),
  getDetail: vi.fn(),
  updateOrderStatus: vi.fn(),
  archiveConsignment: vi.fn(),
  restoreConsignment: vi.fn(),
  setConsignmentReadyAt: vi.fn(),
}))

const subscriptions = vi.hoisted(() => ({
  consignments: [],
  orders: [],
  unsubscribes: [],
}))

const fakePb = vi.hoisted(() => {
  const makeService = (name) => ({
    subscribe: vi.fn((topic, callback) => {
      subscriptions[name].push({ topic, callback })
      const unsubscribe = vi.fn()
      subscriptions.unsubscribes.push(unsubscribe)
      return Promise.resolve(unsubscribe)
    }),
  })

  return {
    baseURL: 'http://localhost:8090',
    collection: vi.fn((name) => makeService(name)),
  }
})

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: fakePb,
}))

vi.mock('./lib/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    listActiveConsignments: mocks.listActive,
    listUnassignedOrders: mocks.listUnassigned,
    countArchivedConsignments: mocks.countArchived,
    listArchivedConsignments: mocks.listArchived,
    listCustomers: mocks.listCustomers,
    getConsignmentDetail: mocks.getDetail,
    updateOrderStatus: mocks.updateOrderStatus,
    archiveConsignment: mocks.archiveConsignment,
    restoreConsignment: mocks.restoreConsignment,
    setConsignmentReadyAt: mocks.setConsignmentReadyAt,
  }
})

import App from './App'

const activeConsignment = {
  id: 'AT-200',
  customer: 'Rhea Malhotra',
  customerRecord: 'c-rhea',
  profileText: '',
  consignmentText: '',
  deadline: '2099-01-10',
  archived: false,
  readyAt: null,
  archivedAt: null,
  orders: [
    { id: 'o-200', title: 'Kurta', note: '', status: 'IN_PROGRESS', deadline: null, photos: [] },
  ],
}

const readyConsignment = {
  id: 'AT-300',
  customer: 'Meera Kapoor',
  deadline: '2099-01-10',
  archived: false,
  readyAt: null,
  orders: [
    { id: 'o-300', title: 'Finished Blouse', note: '', status: 'FINISHED', deadline: null, photos: [] },
  ],
}

function rawConsignment(overrides = {}) {
  return {
    id: 'AT-200',
    customer: 'Rhea Malhotra',
    customerRecord: 'c-rhea',
    profileText: '',
    consignmentText: '',
    deadline: '2099-01-10',
    archived: false,
    ready_at: null,
    archived_at: null,
    ...overrides,
  }
}

async function mountApp() {
  render(<App />)
  await screen.findByTestId('row-AT-200')
  await waitFor(() => expect(subscriptions.consignments).toHaveLength(1))
  return subscriptions.consignments.at(-1)
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  subscriptions.consignments.length = 0
  subscriptions.orders.length = 0
  subscriptions.unsubscribes.length = 0

  mocks.listActive.mockResolvedValue([activeConsignment])
  mocks.listUnassigned.mockResolvedValue([])
  mocks.countArchived.mockResolvedValue(0)
  mocks.listArchived.mockResolvedValue({ items: [], total: 0, page: 1, perPage: 50 })
  mocks.listCustomers.mockResolvedValue([])
  mocks.getDetail.mockResolvedValue(activeConsignment)
  mocks.updateOrderStatus.mockResolvedValue({})
  mocks.archiveConsignment.mockResolvedValue({})
  mocks.restoreConsignment.mockResolvedValue({})
  mocks.setConsignmentReadyAt.mockResolvedValue({})
})

describe('scoped realtime wiring (T4)', () => {
  it('subscribes to consignments while a view is mounted and swaps the subscription on view change', async () => {
    await mountApp()
    expect(subscriptions.consignments[0].topic).toBe('*')

    const firstUnsubscribe = subscriptions.unsubscribes[0]
    fireEvent.click(
      within(screen.getByTestId('view-switch')).getByRole('button', { name: /Archive/ })
    )

    await waitFor(() => expect(firstUnsubscribe).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(subscriptions.consignments).toHaveLength(2))
    expect(subscriptions.consignments[1].topic).toBe('*')
  })

  it('applies another client’s create, update, and delete events to the board', async () => {
    const { callback } = await mountApp()

    act(() => {
      callback({
        action: 'update',
        record: rawConsignment({ customer: 'Rhea Updated' }),
      })
    })
    expect(await screen.findByText('Rhea Updated')).toBeInTheDocument()

    act(() => {
      callback({
        action: 'create',
        record: rawConsignment({
          id: 'AT-201',
          customer: 'Nisha Rao',
          deadline: '2099-01-12',
        }),
      })
    })
    expect(await screen.findByTestId('row-AT-201')).toBeInTheDocument()

    act(() => {
      callback({ action: 'delete', record: rawConsignment({ id: 'AT-201' }) })
    })
    await waitFor(() => expect(screen.queryByTestId('row-AT-201')).not.toBeInTheDocument())
  })

  it('subscribes to orders only while the drawer is open', async () => {
    await mountApp()
    expect(subscriptions.orders).toHaveLength(0)

    fireEvent.click(screen.getByTestId('row-AT-200'))
    const drawer = await screen.findByTestId('detail-drawer')
    expect(await within(drawer).findByText('#AT-200')).toBeInTheDocument()
    await waitFor(() => expect(subscriptions.orders).toHaveLength(1))
    expect(subscriptions.orders[0].topic).toBe('*')

    const ordersUnsubscribe = subscriptions.unsubscribes.at(-1)
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close drawer' }))
    await waitFor(() => expect(ordersUnsubscribe).toHaveBeenCalledTimes(1))
  })

  it('suppresses the echo of an own archive action', async () => {
    mocks.listActive.mockResolvedValue([readyConsignment])
    render(<App />)
    const readyRow = await screen.findByTestId('row-AT-300')
    await waitFor(() => expect(subscriptions.consignments).toHaveLength(1))

    fireEvent.click(within(readyRow).getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(screen.queryByTestId('row-AT-300')).not.toBeInTheDocument())

    const { callback } = subscriptions.consignments.at(-1)
    act(() => {
      callback({
        action: 'update',
        record: rawConsignment({
          id: 'AT-300',
          customer: 'Meera Kapoor',
          archived: false,
          archived_at: null,
        }),
      })
    })

    // If the echo were applied, the archived row would be re-added as active.
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.queryByTestId('row-AT-300')).not.toBeInTheDocument()
  })

  it('triggers one board refresh when the browser reconnects', async () => {
    await mountApp()
    await waitFor(() => expect(mocks.listActive).toHaveBeenCalledTimes(1))

    mocks.listActive.mockClear()
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(mocks.listActive).toHaveBeenCalledTimes(1))

    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(mocks.listActive).toHaveBeenCalledTimes(1)
  })
})
