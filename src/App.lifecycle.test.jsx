import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  listActive: vi.fn(),
  listUnassigned: vi.fn(),
  updateOrderStatus: vi.fn(),
  setConsignmentReadyAt: vi.fn(),
  archiveConsignment: vi.fn(),
  restoreConsignment: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: mocks.listActive,
  listUnassignedOrders: mocks.listUnassigned,
  countArchivedConsignments: vi.fn(() => Promise.resolve(0)),
  updateOrderStatus: mocks.updateOrderStatus,
  setConsignmentReadyAt: mocks.setConsignmentReadyAt,
  archiveConsignment: mocks.archiveConsignment,
  restoreConsignment: mocks.restoreConsignment,
  createCustomer: vi.fn(),
  createConsignment: vi.fn(),
  updateCustomerProfile: vi.fn(),
  findCustomer: vi.fn(),
  getConsignmentDetail: vi.fn(),
  uploadOrderPhotos: vi.fn(),
  removeOrderPhoto: vi.fn(),
  applyProfileToConsignment: vi.fn(),
  createOrder: vi.fn(),
  attachOrder: vi.fn(),
}))

import App from './App'

const readyRow = {
  id: 'AT-300',
  customer: 'Meera Kapoor',
  deadline: '2099-01-10',
  archived: false,
  readyAt: null,
  orders: [
    { id: 'o-1', title: 'Finished Blouse', note: '', status: 'FINISHED', deadline: null, photos: [] },
  ],
}

const inProgressRow = {
  id: 'AT-301',
  customer: 'Rhea Malhotra',
  deadline: '2099-01-12',
  archived: false,
  readyAt: null,
  orders: [
    { id: 'o-2', title: 'Kurta', note: '', status: 'FINISHED', deadline: null, photos: [] },
    { id: 'o-3', title: 'Palazzo', note: '', status: 'IN_PROGRESS', deadline: null, photos: [] },
  ],
}

const makeDataTransfer = () => ({
  effectAllowed: '',
  dropEffect: '',
  setData: vi.fn(),
  getData: vi.fn(),
})

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mocks.listActive.mockResolvedValue([readyRow, inProgressRow])
  mocks.listUnassigned.mockResolvedValue([])
  mocks.updateOrderStatus.mockResolvedValue({})
  mocks.setConsignmentReadyAt.mockResolvedValue({})
  mocks.archiveConsignment.mockResolvedValue({})
  mocks.restoreConsignment.mockResolvedValue({})
})

describe('ready-row archive (L5)', () => {
  it('shows Archive on a ready row but never on a non-ready row', async () => {
    render(<App />)

    const ready = await screen.findByTestId('row-AT-300')
    expect(within(ready).getByRole('button', { name: 'Archive' })).toBeInTheDocument()

    const active = screen.getByTestId('row-AT-301')
    expect(within(active).queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  })

  it('removes an archived row, toasts with Undo, and restores the row on Undo', async () => {
    const user = userEvent.setup()
    render(<App />)

    const ready = await screen.findByTestId('row-AT-300')
    await user.click(within(ready).getByRole('button', { name: 'Archive' }))

    await waitFor(() => expect(screen.queryByTestId('row-AT-300')).not.toBeInTheDocument())
    expect(mocks.archiveConsignment).toHaveBeenCalledWith('AT-300', expect.any(String))

    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Archived Meera Kapoor.')

    await user.click(within(toast).getByRole('button', { name: 'Undo' }))

    await waitFor(() => expect(screen.getByTestId('row-AT-300')).toBeInTheDocument())
    expect(mocks.restoreConsignment).toHaveBeenCalledWith('AT-300')
  })

  it('sets ready_at when the last piece finishes and clears it when moved back', async () => {
    render(<App />)

    const row = await screen.findByTestId('row-AT-301')
    fireEvent.click(within(row).getByLabelText('Advance Palazzo'))

    await waitFor(() =>
      expect(mocks.setConsignmentReadyAt).toHaveBeenCalledWith('AT-301', expect.any(String))
    )
    expect(mocks.updateOrderStatus).toHaveBeenCalledWith('o-3', 'FINISHED')

    const dt = makeDataTransfer()
    const card = within(row).getByTestId('order-o-2')
    const zone = within(row).getByTestId('zone-YET_TO_START')
    fireEvent.dragStart(card, { dataTransfer: dt })
    fireEvent.dragOver(zone, { dataTransfer: dt })
    fireEvent.drop(zone, { dataTransfer: dt })
    fireEvent.dragEnd(card, { dataTransfer: dt })

    await waitFor(() =>
      expect(mocks.setConsignmentReadyAt).toHaveBeenLastCalledWith('AT-301', null)
    )
  })
})
