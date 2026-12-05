import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mapConsignment, mapOrder, listActiveConsignments, removeOrderPhoto } from './api'

const { consignmentsQuery, ordersQuery, ordersUpdate } = vi.hoisted(() => ({
  consignmentsQuery: vi.fn(),
  ordersQuery: vi.fn(),
  ordersUpdate: vi.fn(),
}))

vi.mock('../pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: {
    collection: (name) => ({
      getFullList: name === 'consignments' ? consignmentsQuery : ordersQuery,
      update: ordersUpdate,
    }),
  },
}))

describe('mapOrder (PocketBase wire format → app state)', () => {
  it('maps relation as a plain string (verified: maxSelect 1 returns string)', () => {
    const mapped = mapOrder({
      id: 'o1',
      title: 'Kurta',
      note: 'pintucks',
      status: 'YET_TO_START',
      deadline: null,
      consignment: 'c9',
      photos: ['a.png'],
    })
    expect(mapped.consignment).toBe('c9')
    expect(mapped.photos).toEqual(['a.png'])
  })

  it('normalizes relation returned as an array (maxSelect > 1 shape)', () => {
    expect(mapOrder({ id: 'o1', title: 't', status: 'FINISHED', consignment: ['c1'] }).consignment).toBe('c1')
    expect(mapOrder({ id: 'o2', title: 't', status: 'FINISHED', consignment: [] }).consignment).toBeNull()
  })

  it('defaults missing note, deadline, and photos', () => {
    const mapped = mapOrder({ id: 'o1', title: 'Kurta', status: 'FINISHED', consignment: null })
    expect(mapped).toMatchObject({ note: '', deadline: null, photos: [], consignment: null })
  })

  it('keeps a falsy-but-present deadline as null only when empty', () => {
    expect(mapOrder({ id: 'o', title: 't', status: 's', deadline: '2026-12-20' }).deadline).toBe('2026-12-20')
  })
})

describe('mapConsignment', () => {
  const consignment = { id: 'c1', customer: 'Meera', deadline: '2026-12-20', archived: false }

  it('groups only orders whose relation points at this consignment', () => {
    const orders = [
      { id: 'o1', title: 'A', status: 'FINISHED', consignment: 'c1' },
      { id: 'o2', title: 'B', status: 'YET_TO_START', consignment: 'c2' },
      { id: 'o3', title: 'C', status: 'IN_PROGRESS', consignment: 'c1' },
    ]
    const mapped = mapConsignment(consignment, orders)
    expect(mapped.orders.map((o) => o.id)).toEqual(['o1', 'o3'])
    expect(mapped.customer).toBe('Meera')
    expect(mapped.archived).toBe(false)
  })

  it('returns an empty order list when nothing matches', () => {
    expect(mapConsignment(consignment, []).orders).toEqual([])
  })
})

describe('listActiveConsignments (query shape)', () => {
  it('fetches orders filtered to active consignment ids only', async () => {
    consignmentsQuery.mockResolvedValue([
      { id: 'c1', customer: 'A', deadline: '2026-12-20', archived: false },
      { id: 'c2', customer: 'B', deadline: '2026-12-21', archived: false },
    ])
    ordersQuery.mockResolvedValue([])

    await listActiveConsignments()

    expect(consignmentsQuery).toHaveBeenCalledWith({ filter: 'archived = false', sort: 'deadline' })
    const orderCall = ordersQuery.mock.calls[0][0]
    expect(orderCall.filter).toContain('consignment.id = "c1"')
    expect(orderCall.filter).toContain('consignment.id = "c2"')
    expect(orderCall.sort).toBe('created')
  })

  it('skips the orders query entirely when no active consignments exist', async () => {
    consignmentsQuery.mockResolvedValue([])
    const result = await listActiveConsignments()
    expect(result).toEqual([])
    expect(ordersQuery).not.toHaveBeenCalled()
  })
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('removeOrderPhoto (R-016)', () => {
  it('keeps the remaining filenames and clears the field with an empty list', async () => {
    ordersUpdate.mockResolvedValueOnce({ id: 'o1', photos: ['keep.png'] })
    const kept = await removeOrderPhoto('o1', 'gone.png', ['keep.png', 'gone.png'])
    expect(ordersUpdate).toHaveBeenCalledWith('o1', { photos: ['keep.png'] })
    expect(kept).toEqual(['keep.png'])

    ordersUpdate.mockResolvedValueOnce({ id: 'o1', photos: [] })
    const cleared = await removeOrderPhoto('o1', 'last.png', ['last.png'])
    expect(ordersUpdate).toHaveBeenCalledWith('o1', { photos: [] })
    expect(cleared).toEqual([])
  })
})
