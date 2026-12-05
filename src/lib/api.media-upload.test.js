import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  order: [],
  ordersUpdate: vi.fn(),
  photosQuery: vi.fn(),
  photosCreate: vi.fn(),
  prepareFilesForUpload: vi.fn(async (files) => {
    state.order.push('compress')
    return files
  }),
}))

vi.mock('./photos', () => ({
  validateCaption: (text) => (text == null ? '' : String(text).trim()),
  prepareFilesForUpload: state.prepareFilesForUpload,
}))

vi.mock('../pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: {
    collection: (name) => {
      if (name === 'orders') return { update: state.ordersUpdate }
      if (name === 'order_photos') {
        return { getFullList: state.photosQuery, create: state.photosCreate }
      }
      return {}
    },
  },
}))

import { uploadOrderPhotos } from './api'

beforeEach(() => {
  state.order.length = 0
  state.ordersUpdate.mockReset()
  state.photosQuery.mockReset()
  state.photosCreate.mockReset()
  state.prepareFilesForUpload.mockClear()
})

describe('uploadOrderPhotos compression pipeline (P4)', () => {
  it('runs every upload through prepareFilesForUpload before the PocketBase update', async () => {
    const file = new File(['x'], 'phone.jpg', { type: 'image/jpeg' })
    state.ordersUpdate.mockImplementation(async (id) => {
      state.order.push('upload')
      return { id, photos: ['phone.jpg'] }
    })
    state.photosQuery.mockResolvedValueOnce([])
    state.photosCreate.mockResolvedValueOnce({
      id: 'p1',
      order: 'o1',
      filename: 'phone.jpg',
      caption: '',
      sort: 0,
    })

    await uploadOrderPhotos('o1', [file], [])

    expect(state.prepareFilesForUpload).toHaveBeenCalledTimes(1)
    expect(state.prepareFilesForUpload).toHaveBeenCalledWith([file])
    expect(state.order).toEqual(['compress', 'upload'])
  })

  it('still sends existing filenames unchanged alongside the prepared files', async () => {
    const file = new File(['x'], 'new.jpg', { type: 'image/jpeg' })
    state.ordersUpdate.mockImplementation(async (id, body) => {
      expect(body.getAll('photos')).toEqual(['old.jpg', file])
      return { id, photos: ['old.jpg', 'new.jpg'] }
    })
    state.photosQuery.mockResolvedValueOnce([])
    state.photosCreate.mockResolvedValueOnce({
      id: 'p1',
      order: 'o1',
      filename: 'new.jpg',
      caption: '',
      sort: 0,
    })

    await uploadOrderPhotos('o1', [file], ['old.jpg'])

    expect(state.prepareFilesForUpload).toHaveBeenCalledWith([file])
  })

  it('does not run the compression pipeline when there is nothing to upload', async () => {
    expect(await uploadOrderPhotos('o1', [], ['old.jpg'])).toEqual([])
    expect(state.prepareFilesForUpload).not.toHaveBeenCalled()
    expect(state.ordersUpdate).not.toHaveBeenCalled()
  })
})
