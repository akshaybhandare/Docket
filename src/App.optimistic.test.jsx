import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { updateMock, listMock, createCustomerMock, createConsignmentMock } = vi.hoisted(() => ({
  updateMock: vi.fn(),
  listMock: vi.fn(),
  createCustomerMock: vi.fn(),
  createConsignmentMock: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: listMock,
  updateOrderStatus: updateMock,
  listUnassignedOrders: vi.fn(() => Promise.resolve([])),
  countArchivedConsignments: vi.fn(() => Promise.resolve(0)),
  listCustomers: vi.fn(() => Promise.resolve([])),
  createCustomer: createCustomerMock,
  createConsignment: createConsignmentMock,
  updateCustomerProfile: vi.fn(() => Promise.resolve({})),
  setConsignmentReadyAt: vi.fn(() => Promise.resolve({})),
}))

import App from './App'

const boardData = [
  {
    id: 'AT-201',
    customer: 'Test Client',
    deadline: '2099-01-10',
    archived: false,
    orders: [
      { id: 'ord-1', title: 'Silk Kurta', note: '', status: 'YET_TO_START', deadline: null },
      { id: 'ord-2', title: 'Matching Pants', note: '', status: 'IN_PROGRESS', deadline: null },
    ],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  listMock.mockResolvedValue(boardData)
  updateMock.mockResolvedValue({})
  createCustomerMock.mockResolvedValue({ id: 'cust-1' })
  createConsignmentMock.mockResolvedValue({ id: 'AT-999' })
})

describe('live board with PocketBase', () => {
  it('loads consignments on mount', async () => {
    render(<App />)
    expect(await screen.findByTestId('row-AT-201')).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledTimes(1)
  })

  it('optimistically moves an order and persists the new status', async () => {
    render(<App />)
    const row = await screen.findByTestId('row-AT-201')
    const zone = within(row).getByTestId('zone-IN_PROGRESS')

    fireEvent.click(within(row).getByLabelText('Advance Silk Kurta'))

    // optimistic: already in the in-progress lane before the promise settles
    expect(within(zone).getByText('Silk Kurta')).toBeInTheDocument()
    expect(updateMock).toHaveBeenCalledWith('ord-1', 'IN_PROGRESS')

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
  })

  it('reverts the move and shows an error toast when persisting fails', async () => {
    updateMock.mockRejectedValueOnce(new Error('network down'))
    render(<App />)
    const row = await screen.findByTestId('row-AT-201')

    fireEvent.click(within(row).getByLabelText('Advance Silk Kurta'))

    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent('Could not save the status for Silk Kurta.')
    })
    const startYet = within(row).getByTestId('zone-YET_TO_START')
    expect(within(startYet).getByText('Silk Kurta')).toBeInTheDocument()
  })

  it('toasts when a consignment becomes ready', async () => {
    render(<App />)
    const row = await screen.findByTestId('row-AT-201')

    fireEvent.click(within(row).getByLabelText('Advance Silk Kurta')) // YET → IN_PROGRESS
    fireEvent.click(within(row).getByLabelText('Advance Silk Kurta')) // IN_PROGRESS → FINISHED
    fireEvent.click(within(row).getByLabelText('Advance Matching Pants')) // IN_PROGRESS → FINISHED

    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent('Test Client (#AT-201) is now Ready for Pickup.')
    })
  })

  it('reverts only the failed order when two changes are in flight', async () => {
    updateMock.mockRejectedValueOnce(new Error('network down'))
    render(<App />)
    const row = await screen.findByTestId('row-AT-201')

    // ord-1: YET → IN_PROGRESS (will fail), ord-2: IN_PROGRESS → FINISHED (will succeed)
    fireEvent.click(within(row).getByLabelText('Advance Silk Kurta'))
    fireEvent.click(within(row).getByLabelText('Advance Matching Pants'))

    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent('Could not save the status for Silk Kurta.')
    })

    // failed order reverted to its original lane
    const startZone = within(row).getByTestId('zone-YET_TO_START')
    expect(within(startZone).getByText('Silk Kurta')).toBeInTheDocument()
    // concurrent successful change survives
    const finishedZone = within(row).getByTestId('zone-FINISHED')
    expect(within(finishedZone).getByText('Matching Pants')).toBeInTheDocument()
  })

  it('shows an error toast when the initial load keeps failing', async () => {
    listMock.mockRejectedValue(new Error('down'))
    render(<App />)
    await waitFor(() => {
      expect(screen.getByTestId('toast')).toHaveTextContent('Could not load the board.')
    })
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('retries a transient initial-load failure without a false error toast', async () => {
    listMock.mockRejectedValueOnce(new Error('aborted'))
    render(<App />)
    expect(await screen.findByTestId('row-AT-201')).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })

  it('saves a consignment without profile memory if the customers migration is missing', async () => {
    createCustomerMock.mockRejectedValueOnce(Object.assign(new Error('missing collection'), { status: 404 }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')
    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'No Profile Co' } })
    fireEvent.change(screen.getAllByLabelText('Garment title')[0], { target: { value: 'Shirt' } })

    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    await waitFor(() => expect(createConsignmentMock).toHaveBeenCalledTimes(1))
    const sent = createConsignmentMock.mock.calls[0][0]
    expect(sent.customerId).toBeUndefined()
    expect(sent.profileText).toBeUndefined()
    expect(sent.consignmentText).toBeUndefined()
    const toasts = screen.getAllByTestId('toast').map((t) => t.textContent).join(' | ')
    expect(toasts).toContain('saved without profile memory')
  })

  it('does not toast for a PocketBase auto-cancel abort', async () => {
    listMock.mockRejectedValueOnce(Object.assign(new Error('auto cancelled'), { isAbort: true }))
    render(<App />)
    expect(await screen.findByTestId('row-AT-201')).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })
})
