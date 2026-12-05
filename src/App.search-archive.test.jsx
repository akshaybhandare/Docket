import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  listActive: vi.fn(),
  listUnassigned: vi.fn(),
  countArchived: vi.fn(),
  listArchived: vi.fn(),
  listCustomers: vi.fn(),
  getDetail: vi.fn(),
  findCustomer: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: mocks.listActive,
  listUnassignedOrders: mocks.listUnassigned,
  countArchivedConsignments: mocks.countArchived,
  listArchivedConsignments: mocks.listArchived,
  listCustomers: mocks.listCustomers,
  getConsignmentDetail: mocks.getDetail,
  findCustomer: mocks.findCustomer,
  updateOrderStatus: vi.fn(),
  setConsignmentReadyAt: vi.fn(),
  archiveConsignment: vi.fn(),
  restoreConsignment: vi.fn(),
  createCustomer: vi.fn(),
  createConsignment: vi.fn(),
  updateCustomerProfile: vi.fn(),
  updateCustomer: vi.fn(),
  uploadOrderPhotos: vi.fn(),
  deleteOrderPhoto: vi.fn(),
  removeOrderPhoto: vi.fn(),
  applyProfileToConsignment: vi.fn(),
  createOrder: vi.fn(),
  attachOrder: vi.fn(),
  listOrderPhotos: vi.fn(() => Promise.resolve([])),
  upsertOrderPhotoMeta: vi.fn(),
  updateConsignment: vi.fn(),
  updateOrder: vi.fn(),
  createOrderForConsignment: vi.fn(),
  removeOrderFromConsignment: vi.fn(),
  reorderOrders: vi.fn(),
}))

import App from './App'

const activeConsignment = {
  id: 'AT-200',
  customer: 'Rhea Malhotra',
  customerRecord: 'c-rhea',
  profileText: '',
  consignmentText: '',
  deadline: '2099-01-10',
  archived: false,
  orders: [
    { id: 'o-200', title: 'Kurta', note: '', status: 'IN_PROGRESS', deadline: null, photos: [] },
  ],
}

const archivedConsignment = {
  id: 'AT-090',
  customer: 'Rhea Malhotra',
  customerRecord: 'c-rhea',
  profileText: '',
  consignmentText: 'zari repair finished',
  deadline: '2026-01-10',
  archived: true,
  archivedAt: '2026-01-05T10:00:00.000Z',
  orders: [
    { id: 'o-090', title: 'Zari Blouse', note: '', status: 'FINISHED', deadline: null, photos: [] },
  ],
}

const customerRecords = [
  {
    id: 'c-rhea',
    name: 'Rhea Malhotra',
    phone: '98765 43210',
    profileText: 'prefers zari',
  },
  {
    id: 'c-nisha',
    name: 'Nisha Rao',
    phone: '99999 11111',
    profileText: 'linen only',
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mocks.listActive.mockResolvedValue([activeConsignment])
  mocks.listUnassigned.mockResolvedValue([])
  mocks.countArchived.mockResolvedValue(1)
  mocks.listArchived.mockResolvedValue({
    items: [archivedConsignment],
    total: 1,
    page: 1,
    perPage: 50,
  })
  mocks.listCustomers.mockResolvedValue(customerRecords)
  mocks.getDetail.mockResolvedValue(archivedConsignment)
  mocks.findCustomer.mockResolvedValue({ status: 'matched', customer: customerRecords[1], matches: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

async function waitForArchivedLoad() {
  const dialog = await screen.findByRole('dialog', { name: 'Search' })
  await waitFor(() => expect(mocks.listArchived).toHaveBeenCalledTimes(1))
  // Let the resolved promise paint the loaded groups.
  await waitFor(() =>
    expect(within(dialog).getByRole('status')).not.toHaveTextContent('Loading archived records')
  )
}

describe('lazy search data (S3)', () => {
  it('fetches archived consignments and customer records on first open and reuses them', async () => {
    render(<App />)
    await screen.findByTestId('row-AT-200')

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    await waitForArchivedLoad()

    expect(mocks.listCustomers).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'k', metaKey: true })

    await screen.findByRole('dialog', { name: 'Search' })
    expect(mocks.listArchived).toHaveBeenCalledTimes(1)
    expect(mocks.listCustomers).toHaveBeenCalledTimes(1)
  })

  it('shows the palette loading state while the first fetch is pending', async () => {
    let resolveArchive
    mocks.listArchived.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveArchive = resolve
        })
    )

    render(<App />)
    await screen.findByTestId('row-AT-200')

    fireEvent.keyDown(window, { key: 'k', metaKey: true })

    const dialog = await screen.findByRole('dialog', { name: 'Search' })
    expect(within(dialog).getByRole('status')).toHaveTextContent('Loading archived records')

    await act(async () => {
      resolveArchive({ items: [archivedConsignment], total: 1, page: 1, perPage: 50 })
    })

    await waitFor(() =>
      expect(within(dialog).getByRole('status')).not.toHaveTextContent('Loading archived records')
    )
  })

  it('switches to the archive view and opens the archived detail for an archived result', async () => {
    render(<App />)
    await screen.findByTestId('row-AT-200')

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    await waitForArchivedLoad()

    const input = screen.getByRole('combobox', { name: 'Search' })
    fireEvent.change(input, { target: { value: 'AT-090' } })
    await waitFor(() =>
      expect(within(screen.getByRole('dialog', { name: 'Search' })).getByRole('status')).toHaveTextContent(
        '1 result'
      )
    )
    fireEvent.keyDown(input, { key: 'Enter' })

    const viewSwitch = screen.getByTestId('view-switch')
    await waitFor(() =>
      expect(within(viewSwitch).getByRole('button', { name: /Archive/ })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    )

    const drawer = await screen.findByTestId('detail-drawer')
    expect(await within(drawer).findByText('#AT-090')).toBeInTheDocument()
    expect(within(drawer).getByText('Rhea Malhotra')).toBeInTheDocument()
  })

  it('opens the create modal with the customer preselected when they have no consignments', async () => {
    render(<App />)
    await screen.findByTestId('row-AT-200')

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    await waitForArchivedLoad()

    const input = screen.getByRole('combobox', { name: 'Search' })
    fireEvent.change(input, { target: { value: 'Nisha' } })
    await waitFor(() =>
      expect(within(screen.getByRole('dialog', { name: 'Search' })).getByRole('status')).toHaveTextContent(
        '1 result'
      )
    )
    fireEvent.keyDown(input, { key: 'Enter' })

    const modal = await screen.findByTestId('create-modal')
    expect(within(modal).getByDisplayValue('Nisha Rao')).toBeInTheDocument()
    expect(within(modal).getByDisplayValue('99999 11111')).toBeInTheDocument()
    expect(within(modal).getByText(/Matched Nisha Rao/)).toBeInTheDocument()
  })
})
