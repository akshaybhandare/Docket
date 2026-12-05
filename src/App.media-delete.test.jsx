import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// O-13B acceptance: removing a photo from the drawer must delete the
// `order_photos` metadata row as well as the file reference. The file-only
// `removeOrderPhoto` path left orphan rows behind (live repro: order
// 0itho6r25mu85rx still had 3 rows after photos = []).

const state = vi.hoisted(() => ({
  listActive: vi.fn(),
  getDetail: vi.fn(),
  deleteOrderPhoto: vi.fn(),
  removeOrderPhoto: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: state.listActive,
  listUnassignedOrders: vi.fn(async () => []),
  countArchivedConsignments: vi.fn(async () => 0),
  getConsignmentDetail: state.getDetail,
  photoUrl: vi.fn(() => ''),
  deleteOrderPhoto: state.deleteOrderPhoto,
  removeOrderPhoto: state.removeOrderPhoto,
  uploadOrderPhotos: vi.fn(async () => []),
  listOrderPhotos: vi.fn(async () => []),
  upsertOrderPhotoMeta: vi.fn(async () => ({})),
  updateOrderStatus: vi.fn(async () => ({})),
  setConsignmentReadyAt: vi.fn(async () => ({})),
  archiveConsignment: vi.fn(async () => ({})),
  restoreConsignment: vi.fn(async () => ({})),
  createCustomer: vi.fn(),
  createConsignment: vi.fn(),
  updateCustomerProfile: vi.fn(),
  findCustomer: vi.fn(),
  createOrder: vi.fn(),
  attachOrder: vi.fn(),
}))

import App from './App'

const photos = ['a.jpg', 'b.jpg']

const row = {
  id: 'AT-500',
  customer: 'Media Client',
  deadline: '2099-01-10',
  archived: false,
  readyAt: null,
  orders: [
    { id: 'ord1', title: 'Blouse', note: '', status: 'IN_PROGRESS', deadline: null, photos },
  ],
}

const detail = {
  ...row,
  orders: [
    {
      id: 'ord1',
      title: 'Blouse',
      note: '',
      status: 'IN_PROGRESS',
      deadline: null,
      photos,
      photoMeta: { 'a.jpg': '', 'b.jpg': '' },
    },
  ],
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  state.listActive.mockResolvedValue([row])
  state.getDetail.mockResolvedValue(detail)
  state.deleteOrderPhoto.mockResolvedValue(['b.jpg'])
  state.removeOrderPhoto.mockResolvedValue(['b.jpg'])
})

describe('O-13B drawer photo removal', () => {
  it('deletes the metadata row via deleteOrderPhoto rather than the file-only path', async () => {
    render(<App />)
    const boardRow = await screen.findByTestId('row-AT-500')
    fireEvent.click(within(boardRow).getByLabelText('Open details for Media Client'))

    await screen.findByTestId('detail-drawer')
    fireEvent.click(await screen.findByLabelText('Remove photo a.jpg'))

    await waitFor(() =>
      expect(state.deleteOrderPhoto).toHaveBeenCalledWith('ord1', 'a.jpg', photos)
    )
    expect(state.removeOrderPhoto).not.toHaveBeenCalled()
  })
})
