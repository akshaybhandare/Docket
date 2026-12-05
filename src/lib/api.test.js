import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyProfileToConsignment,
  archiveConsignment,
  countArchivedConsignments,
  createConsignment,
  createCustomer,
  findCustomer,
  listActiveConsignments,
  listArchivedConsignments,
  mapConsignment,
  mapOrder,
  removeOrderPhoto,
  restoreConsignment,
  setConsignmentReadyAt,
  updateCustomerProfile,
} from './api'

const state = vi.hoisted(() => ({
  enabled: true,
  consignmentsQuery: vi.fn(),
  consignmentsGetList: vi.fn(),
  consignmentsCreate: vi.fn(),
  consignmentsUpdate: vi.fn(),
  customersQuery: vi.fn(),
  customersCreate: vi.fn(),
  customersUpdate: vi.fn(),
  customersGetOne: vi.fn(),
  ordersQuery: vi.fn(),
  ordersUpdate: vi.fn(),
  ordersCreate: vi.fn(),
}))

const {
  consignmentsQuery,
  consignmentsGetList,
  consignmentsCreate,
  consignmentsUpdate,
  customersQuery,
  customersCreate,
  customersUpdate,
  customersGetOne,
  ordersQuery,
  ordersUpdate,
  ordersCreate,
} = state

vi.mock('../pocketbase', () => ({
  canUsePocketBase: () => state.enabled,
  pb: {
    collection: (name) => {
      if (name === 'consignments') {
        return {
          getFullList: consignmentsQuery,
          getList: consignmentsGetList,
          create: consignmentsCreate,
          update: consignmentsUpdate,
        }
      }
      if (name === 'customers') {
        return {
          getFullList: customersQuery,
          create: customersCreate,
          update: customersUpdate,
          getOne: customersGetOne,
        }
      }
      return {
        getFullList: ordersQuery,
        update: ordersUpdate,
        create: ordersCreate,
      }
    },
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  state.enabled = true
})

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

  it('defaults the customer link and free-text blocks', () => {
    expect(mapConsignment(consignment, [])).toMatchObject({
      customerRecord: null,
      profileText: '',
      consignmentText: '',
    })
  })

  it('maps the customer relation and snapshotted text when present', () => {
    const mapped = mapConsignment(
      { ...consignment, customerRecord: 'cu1', profileText: 'Bust 36', consignmentText: 'Slim fit' },
      []
    )
    expect(mapped.customerRecord).toBe('cu1')
    expect(mapped.profileText).toBe('Bust 36')
    expect(mapped.consignmentText).toBe('Slim fit')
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

    expect(consignmentsQuery).toHaveBeenCalledWith({
      filter: 'archived = false',
      sort: 'deadline',
      requestKey: 'consignments-active-list',
    })
    const orderCall = ordersQuery.mock.calls[0][0]
    expect(orderCall.filter).toContain('consignment.id = "c1"')
    expect(orderCall.filter).toContain('consignment.id = "c2"')
    expect(orderCall.sort).toBe('created')
    expect(orderCall.requestKey).toBe('orders-for-active')
  })

  it('skips the orders query entirely when no active consignments exist', async () => {
    consignmentsQuery.mockResolvedValue([])
    const result = await listActiveConsignments()
    expect(result).toEqual([])
    expect(ordersQuery).not.toHaveBeenCalled()
  })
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

describe('findCustomer (C3)', () => {
  it('queries the phoneKey index first and returns a phone match', async () => {
    customersQuery.mockResolvedValueOnce([
      {
        id: 'c1',
        name: 'Meera Kapoor',
        phone: '+91 90000 00000',
        phoneKey: '919000000000',
        nameKey: 'meera kapoor',
        profileText: 'Bust 36',
      },
    ])

    const result = await findCustomer({ name: 'Meera Kapoor', phone: '+91 90000 00000' })

    expect(customersQuery).toHaveBeenCalledTimes(1)
    expect(customersQuery.mock.calls[0][0].filter).toContain('phoneKey = "919000000000"')
    expect(result.status).toBe('phone')
    expect(result.customer).toMatchObject({ id: 'c1', profileText: 'Bust 36' })
  })

  it('falls back to the nameKey index when the phone has no match', async () => {
    customersQuery.mockResolvedValueOnce([])
    customersQuery.mockResolvedValueOnce([
      { id: 'c3', name: 'Rhea Malhotra', phone: '', phoneKey: '', nameKey: 'rhea malhotra', profileText: 'notes' },
    ])

    const result = await findCustomer({ name: '  Rhea   Malhotra ', phone: '555 0100' })

    expect(customersQuery).toHaveBeenCalledTimes(2)
    expect(customersQuery.mock.calls[1][0].filter).toContain('nameKey = "rhea malhotra"')
    expect(result.status).toBe('name')
    expect(result.customer.id).toBe('c3')
  })

  it('returns ambiguous instead of silently picking a colliding name', async () => {
    customersQuery.mockResolvedValueOnce([
      { id: 'c1', name: 'Meera Kapoor', phoneKey: '919000000000', nameKey: 'meera kapoor', profileText: 'a' },
      { id: 'c2', name: 'Meera Kapoor', phoneKey: '919111111111', nameKey: 'meera kapoor', profileText: 'b' },
    ])

    const result = await findCustomer({ name: 'Meera Kapoor' })

    expect(customersQuery).toHaveBeenCalledTimes(1)
    expect(result.status).toBe('ambiguous')
    expect(result.matches).toHaveLength(2)
  })

  it('escapes quotes and backslashes in filter values', async () => {
    customersQuery.mockResolvedValueOnce([])
    await findCustomer({ name: 'A"B\\C' })
    expect(customersQuery.mock.calls[0][0].filter).toBe('nameKey = "a\\"b\\\\c"')
  })

  it('returns none without querying when both keys are empty', async () => {
    const result = await findCustomer({ name: '   ', phone: '' })
    expect(result.status).toBe('none')
    expect(customersQuery).not.toHaveBeenCalled()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    const result = await findCustomer({ name: 'Meera', phone: '123' })
    expect(result).toEqual({ status: 'none', customer: undefined, matches: [] })
    expect(customersQuery).not.toHaveBeenCalled()
  })
})

describe('createCustomer (C3)', () => {
  it('normalizes keys and trims free text on save', async () => {
    customersCreate.mockImplementation(async (data) => ({ id: 'c9', ...data }))

    const created = await createCustomer({
      name: '  Meera  Kapoor ',
      phone: '+91 98765 43210',
      profileText: '  Bust 36  ',
    })

    expect(customersCreate).toHaveBeenCalledWith({
      name: 'Meera  Kapoor',
      phone: '+91 98765 43210',
      phoneKey: '919876543210',
      nameKey: 'meera kapoor',
      profileText: 'Bust 36',
    })
    expect(created).toMatchObject({ id: 'c9', nameKey: 'meera kapoor' })
  })

  it('stores empty strings for omitted optional fields', async () => {
    customersCreate.mockImplementation(async (data) => ({ id: 'c10', ...data }))
    await createCustomer({ name: 'Rhea' })
    expect(customersCreate).toHaveBeenCalledWith({
      name: 'Rhea',
      phone: '',
      phoneKey: '',
      nameKey: 'rhea',
      profileText: '',
    })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await createCustomer({ name: 'Meera' })).toBeNull()
    expect(customersCreate).not.toHaveBeenCalled()
  })
})

describe('updateCustomerProfile (C3)', () => {
  it('trims the profile text and updates the customer', async () => {
    customersUpdate.mockImplementation(async (id, data) => ({ id, name: 'Meera', ...data }))

    const updated = await updateCustomerProfile('c1', '  new notes  ')

    expect(customersUpdate).toHaveBeenCalledWith('c1', { profileText: 'new notes' })
    expect(updated).toMatchObject({ id: 'c1', profileText: 'new notes' })
  })

  it('stores empty text as an empty string', async () => {
    customersUpdate.mockResolvedValue({ id: 'c1', profileText: '' })
    await updateCustomerProfile('c1', '   ')
    expect(customersUpdate).toHaveBeenCalledWith('c1', { profileText: '' })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await updateCustomerProfile('c1', 'text')).toBeNull()
    expect(customersUpdate).not.toHaveBeenCalled()
  })
})

describe('applyProfileToConsignment (C3)', () => {
  it('copies the current profile into the consignment and links it', async () => {
    customersGetOne.mockResolvedValue({ id: 'c1', name: 'Meera', profileText: 'Bust 36' })
    consignmentsUpdate.mockResolvedValue({
      id: 'k1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
      customerRecord: 'c1',
      profileText: 'Bust 36',
      consignmentText: 'Slim fit',
    })

    const result = await applyProfileToConsignment('k1', 'c1')

    expect(customersGetOne).toHaveBeenCalledWith('c1')
    expect(consignmentsUpdate).toHaveBeenCalledWith('k1', {
      customerRecord: 'c1',
      profileText: 'Bust 36',
    })
    expect(result).toMatchObject({
      id: 'k1',
      customerRecord: 'c1',
      profileText: 'Bust 36',
      consignmentText: 'Slim fit',
    })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await applyProfileToConsignment('k1', 'c1')).toBeNull()
    expect(customersGetOne).not.toHaveBeenCalled()
    expect(consignmentsUpdate).not.toHaveBeenCalled()
  })
})

describe('createConsignment (C3 extension, Slice 1 compatible)', () => {
  it('keeps the Slice 1 payload when no customer fields are provided', async () => {
    consignmentsCreate.mockResolvedValue({ id: 'k1', customer: 'Meera', deadline: '2026-12-20' })
    ordersCreate.mockResolvedValue({ id: 'o1', photos: [] })

    await createConsignment({
      customer: 'Meera',
      deadline: '2026-12-20',
      orders: [{ title: 'Blouse' }],
    })

    expect(consignmentsCreate).toHaveBeenCalledWith({
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
    })
    expect(ordersCreate).toHaveBeenCalledWith({
      title: 'Blouse',
      note: '',
      status: 'YET_TO_START',
      deadline: '2026-12-20',
      consignment: 'k1',
    })
  })

  it('writes the customer link and both free-text blocks when provided', async () => {
    consignmentsCreate.mockResolvedValue({ id: 'k2', customer: 'Meera', deadline: '2026-12-21' })

    await createConsignment({
      customer: 'Meera',
      deadline: '2026-12-21',
      orders: [],
      customerId: 'c1',
      profileText: 'Bust 36',
      consignmentText: 'Slim fit',
    })

    expect(consignmentsCreate).toHaveBeenCalledWith({
      customer: 'Meera',
      deadline: '2026-12-21',
      archived: false,
      customerRecord: 'c1',
      profileText: 'Bust 36',
      consignmentText: 'Slim fit',
    })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    const result = await createConsignment({
      customer: 'Meera',
      deadline: '2026-12-20',
      orders: [{ title: 'Blouse' }],
    })
    expect(result).toBeNull()
    expect(consignmentsCreate).not.toHaveBeenCalled()
    expect(ordersCreate).not.toHaveBeenCalled()
  })
})

describe('mapConsignment lifecycle timestamps (L3)', () => {
  const base = { id: 'c1', customer: 'Meera', deadline: '2026-12-20', archived: false }

  it('defaults readyAt and archivedAt to null when the fields are absent', () => {
    expect(mapConsignment(base, [])).toMatchObject({ readyAt: null, archivedAt: null })
  })

  it('maps ready_at and archived_at from the PocketBase wire format', () => {
    const mapped = mapConsignment(
      {
        ...base,
        ready_at: '2026-12-04 10:00:00.000Z',
        archived_at: '2026-12-05 10:00:00.000Z',
      },
      []
    )
    expect(mapped.readyAt).toBe('2026-12-04 10:00:00.000Z')
    expect(mapped.archivedAt).toBe('2026-12-05 10:00:00.000Z')
  })
})

describe('setConsignmentReadyAt (L3)', () => {
  it('persists the ready timestamp and returns the mapped consignment', async () => {
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
      ready_at: '2026-12-05T10:00:00.000Z',
    })

    const mapped = await setConsignmentReadyAt('c1', '2026-12-05T10:00:00.000Z')

    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', { ready_at: '2026-12-05T10:00:00.000Z' })
    expect(mapped.readyAt).toBe('2026-12-05T10:00:00.000Z')
  })

  it('clears the ready timestamp with null when work moves back', async () => {
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
      ready_at: null,
    })

    const mapped = await setConsignmentReadyAt('c1', null)

    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', { ready_at: null })
    expect(mapped.readyAt).toBeNull()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await setConsignmentReadyAt('c1', '2026-12-05T10:00:00.000Z')).toBeNull()
    expect(consignmentsUpdate).not.toHaveBeenCalled()
  })
})

describe('archiveConsignment (L3)', () => {
  it('sets archived true and archived_at, returning the mapped consignment', async () => {
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: true,
      archived_at: '2026-12-05T10:00:00.000Z',
    })

    const mapped = await archiveConsignment('c1', '2026-12-05T10:00:00.000Z')

    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', {
      archived: true,
      archived_at: '2026-12-05T10:00:00.000Z',
    })
    expect(mapped.archived).toBe(true)
    expect(mapped.archivedAt).toBe('2026-12-05T10:00:00.000Z')
  })

  it('defaults archived_at to the current time when omitted', async () => {
    consignmentsUpdate.mockImplementation(async (id, data) => ({
      id,
      customer: 'Meera',
      deadline: '2026-12-20',
      ...data,
    }))

    await archiveConsignment('c1')

    const payload = consignmentsUpdate.mock.calls[0][1]
    expect(payload.archived).toBe(true)
    expect(typeof payload.archived_at).toBe('string')
    expect(Number.isNaN(Date.parse(payload.archived_at))).toBe(false)
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await archiveConsignment('c1')).toBeNull()
    expect(consignmentsUpdate).not.toHaveBeenCalled()
  })
})

describe('restoreConsignment (L3)', () => {
  it('clears archived and archived_at without touching order statuses', async () => {
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
      archived_at: null,
    })

    const mapped = await restoreConsignment('c1')

    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', { archived: false, archived_at: null })
    expect(mapped.archived).toBe(false)
    expect(mapped.archivedAt).toBeNull()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await restoreConsignment('c1')).toBeNull()
    expect(consignmentsUpdate).not.toHaveBeenCalled()
  })
})

describe('listArchivedConsignments (L3)', () => {
  it('fetches archived=true sorted by newest archived_at and loads their orders', async () => {
    consignmentsQuery.mockResolvedValue([
      {
        id: 'c2',
        customer: 'Archived B',
        deadline: '2026-12-21',
        archived: true,
        archived_at: '2026-12-05 10:00:00.000Z',
      },
      {
        id: 'c1',
        customer: 'Archived A',
        deadline: '2026-12-20',
        archived: true,
        archived_at: '2026-12-04 10:00:00.000Z',
      },
    ])
    ordersQuery.mockResolvedValue([
      { id: 'o1', title: 'Blouse', status: 'FINISHED', consignment: 'c1' },
      { id: 'o2', title: 'Kurta', status: 'FINISHED', consignment: 'c2' },
    ])

    const result = await listArchivedConsignments()

    expect(consignmentsQuery).toHaveBeenCalledWith({
      filter: 'archived = true',
      sort: '-archived_at',
      requestKey: 'consignments-archived-list',
    })
    const orderCall = ordersQuery.mock.calls[0][0]
    expect(orderCall.filter).toContain('consignment.id = "c2"')
    expect(orderCall.filter).toContain('consignment.id = "c1"')
    expect(orderCall.sort).toBe('created')
    expect(orderCall.requestKey).toBe('orders-for-archived')
    expect(result.map((c) => c.id)).toEqual(['c2', 'c1'])
    expect(result[0].archivedAt).toBe('2026-12-05 10:00:00.000Z')
    expect(result[0].orders.map((o) => o.id)).toEqual(['o2'])
  })

  it('returns an empty list and skips the orders query when nothing is archived', async () => {
    consignmentsQuery.mockResolvedValue([])
    expect(await listArchivedConsignments()).toEqual([])
    expect(ordersQuery).not.toHaveBeenCalled()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await listArchivedConsignments()).toBeNull()
    expect(consignmentsQuery).not.toHaveBeenCalled()
    expect(ordersQuery).not.toHaveBeenCalled()
  })
})

describe('countArchivedConsignments (L6)', () => {
  it('asks only for the archived total via a 1-item page', async () => {
    consignmentsGetList.mockResolvedValue({ totalItems: 3, items: [{ id: 'x' }] })

    expect(await countArchivedConsignments()).toBe(3)
    expect(consignmentsGetList).toHaveBeenCalledWith(1, 1, {
      filter: 'archived = true',
      fields: 'id',
      requestKey: 'consignments-archived-count',
    })
    expect(consignmentsQuery).not.toHaveBeenCalled()
  })

  it('returns 0 without touching PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await countArchivedConsignments()).toBe(0)
    expect(consignmentsGetList).not.toHaveBeenCalled()
  })

  it('uses distinct request keys for concurrent collection reads (SDK auto-cancel)', async () => {
    consignmentsQuery.mockResolvedValue([])
    consignmentsGetList.mockResolvedValue({ totalItems: 0, items: [] })

    await Promise.all([listActiveConsignments(), countArchivedConsignments()])

    expect(consignmentsQuery.mock.calls[0][0].requestKey).toBe('consignments-active-list')
    expect(consignmentsGetList.mock.calls[0][2].requestKey).toBe('consignments-archived-count')
  })
})
