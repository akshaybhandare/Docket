import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  listActiveConsignments: vi.fn(),
  getConsignmentDetail: vi.fn(),
  findCustomer: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  updateConsignment: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: state.listActiveConsignments,
  listUnassignedOrders: vi.fn(async () => []),
  countArchivedConsignments: vi.fn(async () => 0),
  getConsignmentDetail: state.getConsignmentDetail,
  findCustomer: state.findCustomer,
  createCustomer: state.createCustomer,
  updateCustomer: state.updateCustomer,
  updateCustomerProfile: vi.fn(async () => ({})),
  updateConsignment: state.updateConsignment,
  updateOrder: vi.fn(async () => ({})),
  createOrderForConsignment: vi.fn(async () => ({ id: 'new-order' })),
  removeOrderFromConsignment: vi.fn(async () => ({})),
  reorderOrders: vi.fn(async () => []),
  updateOrderStatus: vi.fn(async () => ({})),
  setConsignmentReadyAt: vi.fn(async () => ({})),
  archiveConsignment: vi.fn(async () => ({})),
  restoreConsignment: vi.fn(async () => ({})),
  createConsignment: vi.fn(async () => ({ id: 'k1' })),
  createOrder: vi.fn(async () => ({ id: 'o1' })),
  attachOrder: vi.fn(async () => ({})),
  uploadOrderPhotos: vi.fn(async () => []),
  removeOrderPhoto: vi.fn(async () => []),
  applyProfileToConsignment: vi.fn(async () => ({})),
  photoUrl: () => null,
}))

import App from './App'

const board = [
  {
    id: 'AT-201',
    customer: 'Test Client',
    customerRecord: 'cust-1',
    profileText: 'Bust 36',
    consignmentText: 'Slim fit',
    deadline: '2099-01-10',
    archived: false,
    orders: [
      {
        id: 'ord-1',
        title: 'Silk Kurta',
        note: '',
        status: 'YET_TO_START',
        deadline: null,
        photos: [],
        position: 0,
      },
    ],
  },
]

const detail = () => JSON.parse(JSON.stringify(board[0]))

async function openEdit() {
  render(<App />)
  const row = await screen.findByTestId('row-AT-201')
  fireEvent.click(within(row).getByRole('button', { name: /Open details for/ }))
  const drawer = await screen.findByTestId('detail-drawer')
  await within(drawer).findByText('Silk Kurta')
  fireEvent.click(within(drawer).getByRole('button', { name: 'Edit' }))
  return drawer
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  state.listActiveConsignments.mockResolvedValue(JSON.parse(JSON.stringify(board)))
  state.getConsignmentDetail.mockResolvedValue(detail())
  state.findCustomer.mockResolvedValue({ status: 'none', customer: undefined, matches: [] })
  state.createCustomer.mockResolvedValue({ id: 'cu-new', name: 'New Client', profileText: 'Bust 36' })
  state.updateCustomer.mockResolvedValue({ id: 'cust-1' })
  state.updateConsignment.mockResolvedValue({
    id: 'AT-201',
    customer: 'New Client',
    customerRecord: 'cu-new',
    profileText: 'Bust 36',
    deadline: '2099-03-03',
    archived: false,
    consignmentText: 'Deep back',
  })
})

describe('App in-place edit — E4 optimistic save (PocketBase)', () => {
  it('applies the batch edit optimistically and persists it as a background save', async () => {
    let resolveSave
    state.updateConsignment.mockImplementation(
      () => new Promise((resolve) => { resolveSave = resolve })
    )
    const drawer = await openEdit()

    fireEvent.change(within(drawer).getByLabelText('Customer'), {
      target: { value: 'New Client' },
    })
    fireEvent.change(within(drawer).getByLabelText('Consignment deadline'), {
      target: { value: '2099-03-03' },
    })
    fireEvent.change(within(drawer).getByLabelText('THIS CONSIGNMENT'), {
      target: { value: 'Deep back' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    // Optimistic: the board reflects the edit before the background save settles.
    const row = screen.getByTestId('row-AT-201')
    expect(within(row).getByText('New Client')).toBeInTheDocument()

    await waitFor(() =>
      expect(state.updateConsignment).toHaveBeenCalledWith(
        'AT-201',
        expect.objectContaining({
          customer: 'New Client',
          deadline: '2099-03-03',
          consignmentText: 'Deep back',
          customerRecord: 'cu-new',
        })
      )
    )
    expect(state.createCustomer).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New Client', phone: '', profileText: 'Bust 36' })
    )

    resolveSave({ ...detail(), customer: 'New Client', deadline: '2099-03-03', consignmentText: 'Deep back' })
    await waitFor(() => expect(within(drawer).getByRole('button', { name: 'Edit' })).toBeInTheDocument())
  })

  it('rolls the board back and toasts when the background save fails', async () => {
    state.updateConsignment.mockRejectedValueOnce(new Error('network down'))
    const drawer = await openEdit()

    fireEvent.change(within(drawer).getByLabelText('Customer'), {
      target: { value: 'Broken Edit' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByTestId('toast')).toHaveTextContent(
        'Could not save changes to Test Client.'
      )
    )
    const row = screen.getByTestId('row-AT-201')
    expect(within(row).getByText('Test Client')).toBeInTheDocument()
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Could not save the changes.')
  })
})
