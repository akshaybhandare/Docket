import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyProfileToConsignment,
  archiveConsignment,
  countArchivedConsignments,
  createConsignment,
  createCustomer,
  createOrderForConsignment,
  deleteOrderPhoto,
  findCustomer,
  getArchivedConsignmentsById,
  getConsignmentDetail,
  listActiveConsignments,
  listArchivedConsignments,
  listCustomers,
  listOrderPhotos,
  mapConsignment,
  mapOrder,
  photoUrl,
  removeOrderFromConsignment,
  removeOrderPhoto,
  reorderOrders,
  restoreConsignment,
  setConsignmentReadyAt,
  updateConsignment,
  updateCustomer,
  updateCustomerProfile,
  updateOrder,
  uploadOrderPhotos,
  upsertOrderPhotoMeta,
} from './api'

const state = vi.hoisted(() => ({
  enabled: true,
  pbEnabled: true,
  baseURL: '/',
  consignmentsQuery: vi.fn(),
  consignmentsGetList: vi.fn(),
  consignmentsCreate: vi.fn(),
  consignmentsUpdate: vi.fn(),
  consignmentsGetOne: vi.fn(),
  customersQuery: vi.fn(),
  customersCreate: vi.fn(),
  customersUpdate: vi.fn(),
  customersGetOne: vi.fn(),
  ordersQuery: vi.fn(),
  ordersGetOne: vi.fn(),
  ordersUpdate: vi.fn(),
  ordersCreate: vi.fn(),
  photosQuery: vi.fn(),
  photosCreate: vi.fn(),
  photosUpdate: vi.fn(),
  photosDelete: vi.fn(),
}))

const {
  consignmentsQuery,
  consignmentsGetList,
  consignmentsCreate,
  consignmentsUpdate,
  consignmentsGetOne,
  customersQuery,
  customersCreate,
  customersUpdate,
  customersGetOne,
  ordersQuery,
  ordersGetOne,
  ordersUpdate,
  ordersCreate,
  photosQuery,
  photosCreate,
  photosUpdate,
  photosDelete,
} = state

vi.mock('../pocketbase', () => {
  // Mirrors the PocketBase SDK's `buildURL`: an absolute base is used verbatim,
  // a relative base (e.g. "/") resolves against the page origin. This is what
  // keeps Docker's `VITE_POCKETBASE_URL=/` same-origin instead of `//api/...`.
  const buildURL = (path) => {
    const base = state.baseURL
    const prefix = /^https?:\/\//.test(base)
      ? base
      : `${window.location.origin.replace(/\/$/, '')}${base}`
    const root = prefix.endsWith('/') ? prefix : `${prefix}/`
    return `${root}${path.replace(/^\//, '')}`
  }

  const client = {
    get baseURL() {
      return state.baseURL
    },
    buildURL,
    collection: (name) => {
      if (name === 'consignments') {
        return {
          getFullList: consignmentsQuery,
          getList: consignmentsGetList,
          getOne: consignmentsGetOne,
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
      if (name === 'order_photos') {
        return {
          getFullList: photosQuery,
          create: photosCreate,
          update: photosUpdate,
          delete: photosDelete,
        }
      }
      return {
        getFullList: ordersQuery,
        getOne: ordersGetOne,
        update: ordersUpdate,
        create: ordersCreate,
      }
    },
  }

  return {
    canUsePocketBase: () => state.enabled,
    get pb() {
      return state.pbEnabled ? client : null
    },
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  state.enabled = true
  state.pbEnabled = true
  state.baseURL = '/'
  photosQuery.mockResolvedValue([])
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

  it('maps the PocketBase created timestamp for newest-first sorting', () => {
    const mapped = mapConsignment({ ...consignment, created: '2026-12-05 10:00:00.000Z' }, [])
    expect(mapped.created).toBe('2026-12-05 10:00:00.000Z')
    expect(mapConsignment(consignment, []).created).toBeNull()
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
    expect(orderCall.sort).toBe('position,created')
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

describe('listOrderPhotos (P3)', () => {
  it('maps rows for an order with a distinct request key', async () => {
    photosQuery.mockResolvedValueOnce([
      { id: 'p2', order: 'o1', filename: 'back.jpg', caption: 'back', sort: 1 },
      { id: 'p1', order: 'o1', filename: 'front.jpg', caption: '', sort: 0 },
    ])

    const rows = await listOrderPhotos('o1')

    expect(photosQuery).toHaveBeenCalledWith({
      filter: 'order = "o1"',
      sort: 'sort,created',
      requestKey: 'order-photos-o1',
    })
    expect(rows).toEqual([
      { id: 'p2', filename: 'back.jpg', caption: 'back', sort: 1 },
      { id: 'p1', filename: 'front.jpg', caption: '', sort: 0 },
    ])
  })

  it('uses distinct request keys for concurrent order reads (R-032)', async () => {
    await Promise.all([listOrderPhotos('o1'), listOrderPhotos('o2')])

    expect(photosQuery.mock.calls.map((call) => call[0].requestKey)).toEqual([
      'order-photos-o1',
      'order-photos-o2',
    ])
  })

  it('returns an empty list without touching PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await listOrderPhotos('fixture-empty')).toEqual([])
    expect(photosQuery).not.toHaveBeenCalled()
  })
})

describe('upsertOrderPhotoMeta (P3)', () => {
  it('updates an existing caption and deletes orphan rows for the order', async () => {
    ordersGetOne.mockResolvedValue({ id: 'o1', photos: ['front.jpg'] })
    photosQuery.mockResolvedValueOnce([
      { id: 'p1', order: 'o1', filename: 'front.jpg', caption: '', sort: 0 },
      { id: 'p2', order: 'o1', filename: 'gone.jpg', caption: 'stale', sort: 1 },
    ])
    photosUpdate.mockResolvedValueOnce({
      id: 'p1',
      order: 'o1',
      filename: 'front.jpg',
      caption: 'front detail',
      sort: 0,
    })

    const row = await upsertOrderPhotoMeta('o1', 'front.jpg', { caption: '  front detail  ' })

    expect(ordersGetOne).toHaveBeenCalledWith('o1', {
      requestKey: 'order-photos-order-o1',
    })
    expect(photosQuery).toHaveBeenCalledWith({
      filter: 'order = "o1"',
      sort: 'sort,created',
      requestKey: 'order-photos-upsert-o1',
    })
    expect(photosDelete).toHaveBeenCalledWith('p2')
    expect(photosUpdate).toHaveBeenCalledWith('p1', { caption: 'front detail' })
    expect(photosCreate).not.toHaveBeenCalled()
    expect(row).toEqual({ id: 'p1', filename: 'front.jpg', caption: 'front detail', sort: 0 })
  })

  it('creates a missing row after the current max sort', async () => {
    ordersGetOne.mockResolvedValue({ id: 'o1', photos: ['front.jpg', 'back.jpg'] })
    photosQuery.mockResolvedValueOnce([
      { id: 'p1', order: 'o1', filename: 'front.jpg', caption: '', sort: 4 },
    ])
    photosCreate.mockResolvedValueOnce({
      id: 'p9',
      order: 'o1',
      filename: 'back.jpg',
      caption: 'back view',
      sort: 5,
    })

    const row = await upsertOrderPhotoMeta('o1', 'back.jpg', { caption: ' back view ' })

    expect(photosCreate).toHaveBeenCalledWith({
      order: 'o1',
      filename: 'back.jpg',
      caption: 'back view',
      sort: 5,
    })
    expect(row).toEqual({ id: 'p9', filename: 'back.jpg', caption: 'back view', sort: 5 })
  })

  it('keeps an in-memory caption store in fixtures/dev mode', async () => {
    state.enabled = false

    const created = await upsertOrderPhotoMeta('fixture-order', 'front.jpg', {
      caption: '  front detail  ',
    })
    expect(created).toMatchObject({ filename: 'front.jpg', caption: 'front detail', sort: 0 })

    const updated = await upsertOrderPhotoMeta('fixture-order', 'front.jpg', { caption: 'back' })
    expect(updated).toMatchObject({ id: created.id, filename: 'front.jpg', caption: 'back', sort: 0 })

    expect(await listOrderPhotos('fixture-order')).toEqual([
      { id: created.id, filename: 'front.jpg', caption: 'back', sort: 0 },
    ])
    expect(photosQuery).not.toHaveBeenCalled()
    expect(photosCreate).not.toHaveBeenCalled()
    expect(photosUpdate).not.toHaveBeenCalled()
  })
})

describe('deleteOrderPhoto (P3)', () => {
  it('removes the file first, then its metadata row, and returns the remaining files', async () => {
    ordersUpdate.mockResolvedValueOnce({ id: 'o1', photos: ['keep.jpg'] })
    photosQuery.mockResolvedValueOnce([
      { id: 'p2', order: 'o1', filename: 'gone.jpg', caption: '', sort: 1 },
    ])

    const remaining = await deleteOrderPhoto('o1', 'gone.jpg', ['keep.jpg', 'gone.jpg'])

    expect(ordersUpdate).toHaveBeenCalledWith('o1', { photos: ['keep.jpg'] })
    expect(photosQuery).toHaveBeenCalledWith({
      filter: 'order = "o1" && filename = "gone.jpg"',
      requestKey: 'order-photos-delete-o1-gone.jpg',
    })
    expect(photosDelete).toHaveBeenCalledWith('p2')
    expect(remaining).toEqual(['keep.jpg'])
  })

  it('tolerates a metadata row that is already gone', async () => {
    ordersUpdate.mockResolvedValueOnce({ id: 'o1', photos: [] })
    photosQuery.mockResolvedValueOnce([])

    expect(await deleteOrderPhoto('o1', 'only.jpg', ['only.jpg'])).toEqual([])
    expect(photosDelete).not.toHaveBeenCalled()
  })

  it('removes the fixture caption and returns remaining files without PocketBase', async () => {
    state.enabled = false
    await upsertOrderPhotoMeta('fixture-delete', 'a.jpg', { caption: 'a' })

    const remaining = await deleteOrderPhoto('fixture-delete', 'a.jpg', ['a.jpg'])

    expect(remaining).toEqual([])
    expect(await listOrderPhotos('fixture-delete')).toEqual([])
    expect(ordersUpdate).not.toHaveBeenCalled()
    expect(photosDelete).not.toHaveBeenCalled()
  })
})

describe('uploadOrderPhotos (P3)', () => {
  it('uploads the files then creates metadata rows appended after the max sort', async () => {
    ordersUpdate.mockResolvedValueOnce({
      id: 'o1',
      photos: ['old.jpg', 'new1.jpg', 'new2.jpg'],
    })
    photosQuery.mockResolvedValueOnce([
      { id: 'p1', order: 'o1', filename: 'old.jpg', caption: '', sort: 2 },
    ])
    photosCreate.mockImplementation(async (data) => ({ id: `p-${data.filename}`, ...data }))

    const photos = await uploadOrderPhotos(
      'o1',
      [{ name: 'new1.jpg' }, { name: 'new2.jpg' }],
      ['old.jpg']
    )

    expect(photos).toEqual(['old.jpg', 'new1.jpg', 'new2.jpg'])
    expect(photosCreate).toHaveBeenNthCalledWith(1, {
      order: 'o1',
      filename: 'new1.jpg',
      caption: '',
      sort: 3,
    })
    expect(photosCreate).toHaveBeenNthCalledWith(2, {
      order: 'o1',
      filename: 'new2.jpg',
      caption: '',
      sort: 4,
    })
  })
})

describe('getConsignmentDetail photo metadata merge (P3)', () => {
  it('keeps photos as filenames and adds a photoMeta caption map per order', async () => {
    consignmentsGetOne.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
    })
    ordersQuery.mockResolvedValue([
      {
        id: 'o1',
        title: 'Blouse',
        status: 'YET_TO_START',
        consignment: 'c1',
        position: 0,
        photos: ['front.jpg', 'back.jpg'],
      },
    ])
    photosQuery.mockResolvedValueOnce([
      { id: 'p1', order: 'o1', filename: 'front.jpg', caption: 'front detail', sort: 0 },
      { id: 'p2', order: 'o1', filename: 'back.jpg', caption: '', sort: 1 },
    ])

    const detail = await getConsignmentDetail('c1')

    expect(photosQuery).toHaveBeenCalledWith({
      filter: '(order.id = "o1")',
      sort: 'order,sort,created',
      requestKey: 'order-photos-detail-c1',
    })
    expect(detail.orders[0].photos).toEqual(['front.jpg', 'back.jpg'])
    expect(detail.orders[0].photoMeta).toEqual({
      'front.jpg': 'front detail',
      'back.jpg': '',
    })
  })

  it('skips the photo query when the consignment has no orders', async () => {
    consignmentsGetOne.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
    })
    ordersQuery.mockResolvedValue([])

    const detail = await getConsignmentDetail('c1')

    expect(detail.orders).toEqual([])
    expect(photosQuery).not.toHaveBeenCalled()
  })
})

describe('listCustomers (S3)', () => {
  it('lists and maps customer records for search', async () => {
    customersQuery.mockResolvedValueOnce([
      { id: 'c1', name: 'Rhea Malhotra', phone: '98765 43210', profileText: 'silks' },
    ])

    const rows = await listCustomers()

    expect(customersQuery).toHaveBeenCalledWith({
      sort: 'name',
      requestKey: 'customers-search-list',
    })
    expect(rows).toEqual([
      {
        id: 'c1',
        name: 'Rhea Malhotra',
        phone: '98765 43210',
        phoneKey: '9876543210',
        nameKey: 'rhea malhotra',
        profileText: 'silks',
      },
    ])
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await listCustomers()).toBeNull()
    expect(customersQuery).not.toHaveBeenCalled()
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

describe('updateCustomer (E4)', () => {
  it('patches the phone and normalizes its key', async () => {
    customersUpdate.mockImplementation(async (id, data) => ({ id, name: 'Meera', ...data }))

    const updated = await updateCustomer('c1', { phone: ' +91 98765 43210 ' })

    expect(customersUpdate).toHaveBeenCalledWith('c1', {
      phone: '+91 98765 43210',
      phoneKey: '919876543210',
    })
    expect(updated.phone).toBe('+91 98765 43210')
  })

  it('patches a name and normalizes its key', async () => {
    customersUpdate.mockImplementation(async (id, data) => ({ id, phone: '', ...data }))

    await updateCustomer('c1', { name: '  Meera   Kapoor  ' })

    expect(customersUpdate).toHaveBeenCalledWith('c1', {
      name: 'Meera   Kapoor',
      nameKey: 'meera kapoor',
    })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await updateCustomer('c1', { phone: '123' })).toBeNull()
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

describe('listArchivedConsignments (T3 paging)', () => {
  it('fetches one page of archived consignments with a total and loads their orders', async () => {
    consignmentsGetList.mockResolvedValue({
      page: 2,
      perPage: 50,
      totalItems: 120,
      items: [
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
      ],
    })
    ordersQuery.mockResolvedValue([
      { id: 'o1', title: 'Blouse', status: 'FINISHED', consignment: 'c1' },
      { id: 'o2', title: 'Kurta', status: 'FINISHED', consignment: 'c2' },
    ])

    const result = await listArchivedConsignments({ page: 2, perPage: 50 })

    expect(consignmentsGetList).toHaveBeenCalledWith(2, 50, {
      filter: 'archived = true',
      sort: '-archived_at',
      requestKey: 'consignments-archived-page-2-50',
    })
    const orderCall = ordersQuery.mock.calls[0][0]
    expect(orderCall.filter).toContain('consignment.id = "c2"')
    expect(orderCall.filter).toContain('consignment.id = "c1"')
    expect(orderCall.sort).toBe('position,created')
    expect(orderCall.requestKey).toBe('orders-for-archived-page-2-50')
    expect(result.page).toBe(2)
    expect(result.perPage).toBe(50)
    expect(result.total).toBe(120)
    expect(result.items.map((c) => c.id)).toEqual(['c2', 'c1'])
    expect(result.items[0].archivedAt).toBe('2026-12-05 10:00:00.000Z')
    expect(result.items[0].orders.map((o) => o.id)).toEqual(['o2'])
    expect(consignmentsQuery).not.toHaveBeenCalled()
  })

  it('returns an empty page with the total and skips the orders query', async () => {
    consignmentsGetList.mockResolvedValue({ page: 3, perPage: 50, totalItems: 120, items: [] })
    expect(await listArchivedConsignments({ page: 3 })).toEqual({
      items: [],
      total: 120,
      page: 3,
      perPage: 50,
    })
    expect(ordersQuery).not.toHaveBeenCalled()
  })

  it('uses page-specific request keys so sibling pages never auto-cancel (R-032)', async () => {
    consignmentsGetList.mockResolvedValue({ page: 1, perPage: 50, totalItems: 0, items: [] })

    await Promise.all([
      listArchivedConsignments({ page: 1, perPage: 50 }),
      listArchivedConsignments({ page: 2, perPage: 50 }),
    ])

    expect(consignmentsGetList.mock.calls.map((call) => call[2].requestKey)).toEqual([
      'consignments-archived-page-1-50',
      'consignments-archived-page-2-50',
    ])
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await listArchivedConsignments()).toBeNull()
    expect(consignmentsGetList).not.toHaveBeenCalled()
    expect(ordersQuery).not.toHaveBeenCalled()
  })

  it('slices the fixtures session archived list by page and reports the total', async () => {
    state.enabled = false
    const fixtures = Array.from({ length: 60 }, (_, index) => ({
      id: `AT-${index + 1}`,
      customer: `Customer ${index + 1}`,
      archived: true,
    }))

    const page = await listArchivedConsignments({ page: 2, perPage: 50, fixtures })

    expect(page.total).toBe(60)
    expect(page.page).toBe(2)
    expect(page.items).toHaveLength(10)
    expect(page.items[0].id).toBe('AT-51')
    expect(consignmentsGetList).not.toHaveBeenCalled()
  })
})

describe('getArchivedConsignmentsById (T3 deep-link fallback)', () => {
  it('returns the full archived detail for an id that is not on a loaded page', async () => {
    consignmentsGetOne.mockResolvedValue({
      id: 'c9',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: true,
    })
    ordersQuery.mockResolvedValue([
      { id: 'o9', title: 'Kurta', status: 'FINISHED', consignment: 'c9' },
    ])
    photosQuery.mockResolvedValueOnce([])

    const detail = await getArchivedConsignmentsById('c9')

    expect(consignmentsGetOne).toHaveBeenCalledWith('c9', { requestKey: 'consignment-detail-c9' })
    expect(detail).toMatchObject({ id: 'c9', archived: true })
    expect(detail.orders.map((o) => o.id)).toEqual(['o9'])
  })

  it('returns null when the id resolves to an active consignment', async () => {
    consignmentsGetOne.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
    })
    ordersQuery.mockResolvedValue([])

    expect(await getArchivedConsignmentsById('c1')).toBeNull()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await getArchivedConsignmentsById('c1')).toBeNull()
    expect(consignmentsGetOne).not.toHaveBeenCalled()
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

describe('orders.position mapping and sorting (E3)', () => {
  it('maps position on an order and defaults it to 0 when absent', () => {
    expect(mapOrder({ id: 'o1', title: 't', status: 's', position: 3 }).position).toBe(3)
    expect(mapOrder({ id: 'o2', title: 't', status: 's' }).position).toBe(0)
  })

  it('sorts a consignment order list by position then created', () => {
    const mapped = mapConsignment(
      { id: 'c1', customer: 'Meera', deadline: '2026-12-20', archived: false },
      [
        { id: 'o1', title: 'A', status: 's', consignment: 'c1', position: 2, created: '2026-01-01 00:00:00.000Z' },
        { id: 'o2', title: 'B', status: 's', consignment: 'c1', position: 0, created: '2026-01-03 00:00:00.000Z' },
        { id: 'o3', title: 'C', status: 's', consignment: 'c1', position: 0, created: '2026-01-02 00:00:00.000Z' },
      ]
    )

    expect(mapped.orders.map((o) => o.id)).toEqual(['o3', 'o2', 'o1'])
  })

  it('keeps historical (created) order when positions are tied at 0', () => {
    const mapped = mapConsignment(
      { id: 'c1', customer: 'Meera', deadline: '2026-12-20', archived: false },
      [
        { id: 'o1', title: 'A', status: 's', consignment: 'c1', created: '2026-01-03 00:00:00.000Z' },
        { id: 'o2', title: 'B', status: 's', consignment: 'c1', created: '2026-01-01 00:00:00.000Z' },
      ]
    )

    expect(mapped.orders.map((o) => o.id)).toEqual(['o2', 'o1'])
  })
})

describe('getConsignmentDetail (E3)', () => {
  it('fetches the detail with distinct request keys and sorts by position, created', async () => {
    consignmentsGetOne.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-20',
      archived: false,
    })
    ordersQuery.mockResolvedValue([
      { id: 'o2', title: 'Second', status: 's', consignment: 'c1', position: 1 },
      { id: 'o1', title: 'First', status: 's', consignment: 'c1', position: 0 },
    ])

    const detail = await getConsignmentDetail('c1')

    expect(consignmentsGetOne).toHaveBeenCalledWith('c1', { requestKey: 'consignment-detail-c1' })
    const orderCall = ordersQuery.mock.calls[0][0]
    expect(orderCall.sort).toBe('position,created')
    expect(orderCall.requestKey).toBe('orders-detail-c1')
    expect(detail.orders.map((o) => o.id)).toEqual(['o1', 'o2'])
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await getConsignmentDetail('c1')).toBeNull()
    expect(consignmentsGetOne).not.toHaveBeenCalled()
    expect(ordersQuery).not.toHaveBeenCalled()
  })
})

describe('updateConsignment (E3)', () => {
  it('patches the batch deadline and trimmed consignment text', async () => {
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Meera',
      deadline: '2026-12-21',
      archived: false,
      consignmentText: 'Slim fit',
    })

    const mapped = await updateConsignment('c1', {
      deadline: '2026-12-21',
      consignmentText: '  Slim fit  ',
    })

    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', {
      deadline: '2026-12-21',
      consignmentText: 'Slim fit',
    })
    expect(mapped.deadline).toBe('2026-12-21')
    expect(mapped.consignmentText).toBe('Slim fit')
  })

  it('reassigns the customer and refreshes the profile snapshot', async () => {
    customersGetOne.mockResolvedValue({ id: 'cu2', name: 'Rhea Malhotra', profileText: 'Bust 34' })
    consignmentsUpdate.mockResolvedValue({
      id: 'c1',
      customer: 'Rhea Malhotra',
      customerRecord: 'cu2',
      profileText: 'Bust 34',
      deadline: '2026-12-20',
      archived: false,
    })

    const mapped = await updateConsignment('c1', { customerRecord: 'cu2' })

    expect(customersGetOne).toHaveBeenCalledWith('cu2')
    expect(consignmentsUpdate).toHaveBeenCalledWith('c1', {
      customerRecord: 'cu2',
      customer: 'Rhea Malhotra',
      profileText: 'Bust 34',
    })
    expect(mapped.customerRecord).toBe('cu2')
    expect(mapped.profileText).toBe('Bust 34')
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await updateConsignment('c1', { deadline: '2026-12-21' })).toBeNull()
    expect(consignmentsUpdate).not.toHaveBeenCalled()
    expect(customersGetOne).not.toHaveBeenCalled()
  })
})

describe('updateOrder (E3)', () => {
  it('patches title, note, status, deadline, and position only', async () => {
    ordersUpdate.mockResolvedValue({
      id: 'o1',
      title: 'Kurta',
      note: 'pintucks',
      status: 'FINISHED',
      deadline: '2026-12-22',
      position: 3,
      consignment: 'c1',
      photos: [],
    })

    const mapped = await updateOrder('o1', {
      title: '  Kurta  ',
      note: '  pintucks  ',
      status: 'FINISHED',
      deadline: '2026-12-22',
      position: 3,
      consignment: 'ignored',
      id: 'ignored',
    })

    expect(ordersUpdate).toHaveBeenCalledWith('o1', {
      title: 'Kurta',
      note: 'pintucks',
      status: 'FINISHED',
      deadline: '2026-12-22',
      position: 3,
    })
    expect(mapped.position).toBe(3)
    expect(mapped.status).toBe('FINISHED')
  })

  it('clears an empty deadline with null', async () => {
    ordersUpdate.mockResolvedValue({ id: 'o1', title: 't', status: 's', deadline: null })

    await updateOrder('o1', { deadline: '' })

    expect(ordersUpdate).toHaveBeenCalledWith('o1', { deadline: null })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await updateOrder('o1', { title: 'Kurta' })).toBeNull()
    expect(ordersUpdate).not.toHaveBeenCalled()
  })
})

describe('createOrderForConsignment (E3)', () => {
  it('appends at max(position)+1 and defaults status', async () => {
    ordersQuery.mockResolvedValue([{ position: 5 }])
    ordersCreate.mockImplementation(async (data) => ({ id: 'new', photos: [], ...data }))

    const mapped = await createOrderForConsignment('c1', {
      title: '  Dupatta  ',
      note: '  scallop edge  ',
      deadline: '2026-12-24',
    })

    expect(ordersQuery).toHaveBeenCalledWith({
      filter: 'consignment = "c1"',
      fields: 'position',
      sort: '-position',
      requestKey: 'orders-max-position-c1',
    })
    expect(ordersCreate).toHaveBeenCalledWith({
      title: 'Dupatta',
      note: 'scallop edge',
      status: 'YET_TO_START',
      deadline: '2026-12-24',
      consignment: 'c1',
      position: 6,
    })
    expect(mapped).toMatchObject({ id: 'new', position: 6, consignment: 'c1' })
  })

  it('starts the first garment at position 0', async () => {
    ordersQuery.mockResolvedValue([])
    ordersCreate.mockImplementation(async (data) => ({ id: 'new', photos: [], ...data }))

    await createOrderForConsignment('c1', { title: 'Blouse' })

    expect(ordersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Blouse', position: 0, status: 'YET_TO_START', deadline: null })
    )
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await createOrderForConsignment('c1', { title: 'Blouse' })).toBeNull()
    expect(ordersQuery).not.toHaveBeenCalled()
    expect(ordersCreate).not.toHaveBeenCalled()
  })
})

describe('removeOrderFromConsignment (E3)', () => {
  it('clears the consignment relation instead of deleting the order', async () => {
    ordersUpdate.mockResolvedValue({
      id: 'o1',
      title: 'Kurta',
      status: 'FINISHED',
      consignment: null,
      photos: [],
    })

    const mapped = await removeOrderFromConsignment('o1')

    expect(ordersUpdate).toHaveBeenCalledWith('o1', { consignment: null })
    expect(mapped.consignment).toBeNull()
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await removeOrderFromConsignment('o1')).toBeNull()
    expect(ordersUpdate).not.toHaveBeenCalled()
  })
})

describe('reorderOrders (E3)', () => {
  it('persists gap-free positions in the given order', async () => {
    ordersUpdate.mockImplementation(async (id, data) => ({ id, title: 't', status: 's', ...data }))

    const result = await reorderOrders('c1', ['o3', 'o1', 'o2'])

    expect(ordersUpdate).toHaveBeenNthCalledWith(1, 'o3', { position: 0 }, { requestKey: 'reorder-c1-o3' })
    expect(ordersUpdate).toHaveBeenNthCalledWith(2, 'o1', { position: 1 }, { requestKey: 'reorder-c1-o1' })
    expect(ordersUpdate).toHaveBeenNthCalledWith(3, 'o2', { position: 2 }, { requestKey: 'reorder-c1-o2' })
    expect(result.map((o) => o.id)).toEqual(['o3', 'o1', 'o2'])
    expect(result.map((o) => o.position)).toEqual([0, 1, 2])
  })

  it('drops duplicate ids so positions never collide', async () => {
    ordersUpdate.mockImplementation(async (id, data) => ({ id, title: 't', status: 's', ...data }))

    await reorderOrders('c1', ['o1', 'o1', 'o2'])

    expect(ordersUpdate).toHaveBeenCalledTimes(2)
    expect(ordersUpdate).toHaveBeenNthCalledWith(1, 'o1', { position: 0 }, { requestKey: 'reorder-c1-o1' })
    expect(ordersUpdate).toHaveBeenNthCalledWith(2, 'o2', { position: 1 }, { requestKey: 'reorder-c1-o2' })
  })

  it('does not touch PocketBase in fixtures/dev mode', async () => {
    state.enabled = false
    expect(await reorderOrders('c1', ['o1'])).toBeNull()
    expect(ordersUpdate).not.toHaveBeenCalled()
  })
})

describe('photoUrl (R-042 same-origin photo URLs)', () => {
  it('resolves a relative "/" base to a same-origin path, never protocol-relative', () => {
    state.baseURL = '/'

    const url = photoUrl('order_123', 'piece.jpg')

    expect(url.startsWith('//api/')).toBe(false)
    expect(url).toBe(`${window.location.origin}/api/files/orders/order_123/piece.jpg`)
  })

  it('keeps the 80x80 thumbnail query with a relative base', () => {
    state.baseURL = '/'

    expect(photoUrl('order_123', 'piece.jpg', true)).toBe(
      `${window.location.origin}/api/files/orders/order_123/piece.jpg?thumb=80x80`
    )
  })

  it('keeps an absolute base absolute and preserves the thumbnail query', () => {
    state.baseURL = 'http://127.0.0.1:8090'

    expect(photoUrl('order_123', 'piece.jpg', true)).toBe(
      'http://127.0.0.1:8090/api/files/orders/order_123/piece.jpg?thumb=80x80'
    )
  })

  it('URL-encodes the order id and filename path segments', () => {
    state.baseURL = '/'

    expect(photoUrl('order/1', 'piece 1.jpg')).toBe(
      `${window.location.origin}/api/files/orders/order%2F1/piece%201.jpg`
    )
  })

  it('returns null without PocketBase or without a filename', () => {
    expect(photoUrl('order_123', '')).toBeNull()

    state.pbEnabled = false
    expect(photoUrl('order_123', 'piece.jpg')).toBeNull()
  })
})
