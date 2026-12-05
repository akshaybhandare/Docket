import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  listActiveConsignments: vi.fn(),
  getConsignmentDetail: vi.fn(),
  findCustomer: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  updateConsignment: vi.fn(),
  updateOrder: vi.fn(),
  createOrderForConsignment: vi.fn(),
  removeOrderFromConsignment: vi.fn(),
  reorderOrders: vi.fn(),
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
  updateOrder: state.updateOrder,
  createOrderForConsignment: state.createOrderForConsignment,
  removeOrderFromConsignment: state.removeOrderFromConsignment,
  reorderOrders: state.reorderOrders,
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
      {
        id: 'ord-2',
        title: 'Matching Pants',
        note: '',
        status: 'IN_PROGRESS',
        deadline: null,
        photos: [],
        position: 1,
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
  state.updateOrder.mockReset().mockResolvedValue({})
  state.createOrderForConsignment.mockReset().mockResolvedValue({ id: 'new-order' })
  state.removeOrderFromConsignment.mockReset().mockResolvedValue({})
  state.reorderOrders.mockReset().mockResolvedValue([])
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

describe('App in-place edit — E5 order batch (PocketBase)', () => {
  it('saves order edits, an added garment, a detach, and the final sequence in one batch', async () => {
    const saved = detail()
    saved.orders = [
      {
        id: 'ord-1',
        title: 'Silk Kurta Deluxe',
        note: 'Pintucks',
        status: 'FINISHED',
        deadline: '2099-02-02',
        photos: [],
        position: 0,
      },
      {
        id: 'new-order',
        title: 'Scarf',
        note: '',
        status: 'YET_TO_START',
        deadline: null,
        photos: [],
        position: 1,
      },
    ]
    const drawer = await openEdit()
    state.getConsignmentDetail.mockResolvedValue(saved)

    fireEvent.change(within(drawer).getByLabelText('Garment 1 title'), {
      target: { value: 'Silk Kurta Deluxe' },
    })
    fireEvent.change(within(drawer).getByLabelText('Garment 1 status'), {
      target: { value: 'FINISHED' },
    })
    fireEvent.change(within(drawer).getByLabelText('Garment 1 stitching notes'), {
      target: { value: 'Pintucks' },
    })
    fireEvent.change(within(drawer).getByLabelText('Garment 1 deadline'), {
      target: { value: '2099-02-02' },
    })

    fireEvent.click(within(drawer).getByRole('button', { name: 'Add garment' }))
    fireEvent.change(within(drawer).getByLabelText('Garment 3 title'), {
      target: { value: 'Scarf' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Move up Scarf' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Remove Matching Pants' }))

    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    // Optimistic board: new title is visible and the detached piece is gone.
    const row = screen.getByTestId('row-AT-201')
    expect(within(row).getByText('Silk Kurta Deluxe')).toBeInTheDocument()
    expect(within(row).queryByText('Matching Pants')).not.toBeInTheDocument()

    await waitFor(() =>
      expect(state.updateOrder).toHaveBeenCalledWith(
        'ord-1',
        expect.objectContaining({
          title: 'Silk Kurta Deluxe',
          note: 'Pintucks',
          status: 'FINISHED',
          deadline: '2099-02-02',
        })
      )
    )
    await waitFor(() =>
      expect(state.createOrderForConsignment).toHaveBeenCalledWith(
        'AT-201',
        expect.objectContaining({ title: 'Scarf', status: 'YET_TO_START' })
      )
    )
    await waitFor(() =>
      expect(state.removeOrderFromConsignment).toHaveBeenCalledWith('ord-2')
    )
    await waitFor(() =>
      expect(state.reorderOrders).toHaveBeenCalledWith('AT-201', ['ord-1', 'new-order'])
    )
    await waitFor(() =>
      expect(within(drawer).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    )
  })

  it('rolls back order edits and the detached order when the batch fails', async () => {
    state.updateOrder.mockRejectedValueOnce(new Error('network down'))
    const drawer = await openEdit()

    fireEvent.change(within(drawer).getByLabelText('Garment 1 title'), {
      target: { value: 'Broken Title' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Remove Matching Pants' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByTestId('toast')).toHaveTextContent(
        'Could not save changes to Test Client.'
      )
    )

    const row = screen.getByTestId('row-AT-201')
    expect(within(row).getByText('Silk Kurta')).toBeInTheDocument()
    expect(within(row).getByText('Matching Pants')).toBeInTheDocument()
    expect(screen.queryByTestId('unassigned-strip')).not.toBeInTheDocument()
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Could not save the changes.')
  })
})
