import { pb, canUsePocketBase } from '../pocketbase'
import { ARCHIVE_PAGE_SIZE, paginateArchiveList } from './archivePaging'
import { keysFor, matchCustomer, normalizeName, normalizePhone } from './customers'
import { detachOrderPatch, reorderedPositions } from './editing'
import { prepareFilesForUpload, validateCaption } from './photos'

function relationId(value) {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function filterValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function orderPosition(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

// Stable `position, created` ordering for every order list.
function compareOrders(a, b) {
  const positionDelta = orderPosition(a?.position) - orderPosition(b?.position)
  if (positionDelta !== 0) return positionDelta
  const createdA = String(a?.created ?? '')
  const createdB = String(b?.created ?? '')
  if (createdA < createdB) return -1
  if (createdA > createdB) return 1
  return 0
}

function sortOrders(orders) {
  return [...orders].sort(compareOrders)
}

// Fixtures/dev mode keeps photo captions in memory only (no PocketBase).
const fixturePhotoStore = new Map()
let fixturePhotoSequence = 0

function fixturePhotosFor(orderId) {
  if (!fixturePhotoStore.has(orderId)) fixturePhotoStore.set(orderId, new Map())
  return fixturePhotoStore.get(orderId)
}

function mapPhotoRow(row) {
  return {
    id: row.id,
    filename: row.filename ?? '',
    caption: row.caption ?? '',
    sort: orderPosition(row.sort),
  }
}

function photoFilenames(order) {
  const value = order?.photos
  if (Array.isArray(value)) return value.filter(Boolean)
  return value ? [value] : []
}

export function mapCustomer(c) {
  return {
    id: c.id,
    name: c.name ?? '',
    phone: c.phone ?? '',
    phoneKey: c.phoneKey ?? normalizePhone(c.phone),
    nameKey: c.nameKey ?? normalizeName(c.name),
    profileText: c.profileText ?? '',
  }
}

export function mapOrder(o) {
  return {
    id: o.id,
    title: o.title,
    note: o.note ?? '',
    status: o.status,
    deadline: o.deadline || null,
    consignment: relationId(o.consignment),
    photos: o.photos ?? [],
    position: orderPosition(o.position),
  }
}

export function mapConsignment(c, orders) {
  return {
    id: c.id,
    customer: c.customer,
    created: c.created ?? null,
    customerRecord: relationId(c.customerRecord),
    profileText: c.profileText ?? '',
    consignmentText: c.consignmentText ?? '',
    deadline: c.deadline,
    archived: c.archived,
    readyAt: c.ready_at ?? null,
    archivedAt: c.archived_at ?? null,
    orders: sortOrders(orders.filter((o) => relationId(o.consignment) === c.id)).map(mapOrder),
  }
}

export async function listActiveConsignments() {
  if (!canUsePocketBase()) return null
  const consignments = await pb
    .collection('consignments')
    .getFullList({ filter: 'archived = false', sort: 'deadline', requestKey: 'consignments-active-list' })

  if (consignments.length === 0) return []

  const orderFilter = `(${consignments.map((c) => `consignment.id = "${c.id}"`).join(' || ')})`
  const orders = await pb
    .collection('orders')
    .getFullList({ filter: orderFilter, sort: 'position,created', requestKey: 'orders-for-active' })
  return consignments.map((c) => mapConsignment(c, orders))
}

export async function listCustomers() {
  if (!canUsePocketBase()) return null
  const rows = await pb
    .collection('customers')
    .getFullList({ sort: 'name', requestKey: 'customers-search-list' })
  return rows.map(mapCustomer)
}

// T3 — the archive is unbounded data, so it is fetched one page at a time.
// Returns `{ items, total, page, perPage }`; the total drives the header count
// while only the loaded rows feed the client-side filters.
export async function listArchivedConsignments({
  page = 1,
  perPage = ARCHIVE_PAGE_SIZE,
  fixtures,
} = {}) {
  if (!canUsePocketBase()) {
    return fixtures === undefined ? null : paginateArchiveList(fixtures, { page, perPage })
  }

  const safePage = Math.max(1, Math.floor(Number(page) || 1))
  const safePerPage = Math.max(1, Math.floor(Number(perPage) || ARCHIVE_PAGE_SIZE))
  const requestSuffix = `${safePage}-${safePerPage}`

  const result = await pb.collection('consignments').getList(safePage, safePerPage, {
    filter: 'archived = true',
    sort: '-archived_at',
    requestKey: `consignments-archived-page-${requestSuffix}`,
  })
  const consignments = result?.items ?? []
  const total = typeof result?.totalItems === 'number' ? result.totalItems : consignments.length

  if (consignments.length === 0) {
    return { items: [], total, page: safePage, perPage: safePerPage }
  }

  const orderFilter = `(${consignments.map((c) => `consignment.id = "${c.id}"`).join(' || ')})`
  const orders = await pb.collection('orders').getFullList({
    filter: orderFilter,
    sort: 'position,created',
    requestKey: `orders-for-archived-page-${requestSuffix}`,
  })

  return {
    items: consignments.map((c) => mapConsignment(c, orders)),
    total,
    page: safePage,
    perPage: safePerPage,
  }
}

// T3 — page-aware deep-link fallback. A search target can be archived yet not
// present on the loaded pages; resolve that single id without fetching the
// whole archive. Returns null for active records.
export async function getArchivedConsignmentsById(id) {
  if (!canUsePocketBase()) return null
  const detail = await getConsignmentDetail(id)
  return detail?.archived ? detail : null
}

export async function countArchivedConsignments() {
  if (!canUsePocketBase()) return 0
  const page = await pb.collection('consignments').getList(1, 1, {
    filter: 'archived = true',
    fields: 'id',
    requestKey: 'consignments-archived-count',
  })
  return page.totalItems ?? 0
}

export async function setConsignmentReadyAt(id, isoOrNull) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('consignments').update(id, { ready_at: isoOrNull ?? null })
  return mapConsignment(updated, [])
}

export async function archiveConsignment(id, nowIso = new Date().toISOString()) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('consignments').update(id, {
    archived: true,
    archived_at: nowIso,
  })
  return mapConsignment(updated, [])
}

export async function restoreConsignment(id) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('consignments').update(id, {
    archived: false,
    archived_at: null,
  })
  return mapConsignment(updated, [])
}

export async function updateOrderStatus(orderId, status) {
  if (!canUsePocketBase()) return
  await pb.collection('orders').update(orderId, { status })
}

// E3 — in-place editing helpers. All are fixtures-safe (no PocketBase calls
// when the client is not configured) and only PATCH the fields provided.

export async function updateConsignment(id, patch = {}) {
  if (!canUsePocketBase()) return null
  const payload = {}

  if (patch.customer !== undefined) payload.customer = String(patch.customer ?? '').trim()
  if (patch.deadline !== undefined) payload.deadline = patch.deadline || null
  if (patch.consignmentText !== undefined) {
    payload.consignmentText = String(patch.consignmentText ?? '').trim()
  }
  if (patch.profileText !== undefined) payload.profileText = String(patch.profileText ?? '').trim()

  const hasCustomerRecord =
    patch.customerRecord !== undefined || patch.customerId !== undefined
  if (hasCustomerRecord) {
    const customerId = patch.customerRecord ?? patch.customerId
    if (customerId) {
      // Reassign: refresh the customer text + profile snapshot from the record.
      const customer = await pb.collection('customers').getOne(customerId)
      payload.customerRecord = customerId
      payload.customer = customer.name ?? ''
      payload.profileText = customer.profileText ?? ''
    } else {
      payload.customerRecord = null
    }
  }

  const updated = await pb.collection('consignments').update(id, payload)
  return mapConsignment(updated, [])
}

export async function updateOrder(id, patch = {}) {
  if (!canUsePocketBase()) return null
  const payload = {}

  if (patch.title !== undefined) payload.title = String(patch.title ?? '').trim()
  if (patch.note !== undefined) payload.note = String(patch.note ?? '').trim()
  if (patch.status !== undefined) payload.status = patch.status
  if (patch.deadline !== undefined) payload.deadline = patch.deadline || null
  if (patch.position !== undefined) payload.position = orderPosition(patch.position)

  const updated = await pb.collection('orders').update(id, payload)
  return mapOrder(updated)
}

export async function createOrderForConsignment(consignmentId, fields = {}) {
  if (!canUsePocketBase()) return null

  const existing = await pb.collection('orders').getFullList({
    filter: `consignment = "${filterValue(consignmentId)}"`,
    fields: 'position',
    sort: '-position',
    requestKey: `orders-max-position-${consignmentId}`,
  })
  const maxPosition = existing.length > 0 ? orderPosition(existing[0].position) : -1

  const created = await pb.collection('orders').create({
    title: String(fields.title ?? '').trim(),
    note: String(fields.note ?? '').trim(),
    status: fields.status ?? 'YET_TO_START',
    deadline: fields.deadline || null,
    consignment: consignmentId,
    position: maxPosition + 1,
  })
  return mapOrder(created)
}

// Detach to unassigned: clear the relation, never delete the order.
export async function removeOrderFromConsignment(id) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('orders').update(id, detachOrderPatch())
  return mapOrder(updated)
}

export async function reorderOrders(consignmentId, orderedIds) {
  if (!canUsePocketBase()) return null
  const positions = reorderedPositions(orderedIds)
  const updated = await Promise.all(
    positions.map(({ id, position }) =>
      pb.collection('orders').update(
        id,
        { position },
        { requestKey: `reorder-${consignmentId}-${id}` }
      )
    )
  )
  return updated.map(mapOrder)
}

export async function findCustomer({ name = '', phone = '' } = {}) {
  if (!canUsePocketBase()) return { status: 'none', customer: undefined, matches: [] }

  const { nameKey, phoneKey } = keysFor({ name, phone })
  if (!phoneKey && !nameKey) return { status: 'none', customer: undefined, matches: [] }

  const found = new Map()
  if (phoneKey) {
    const byPhone = await pb
      .collection('customers')
      .getFullList({ filter: `phoneKey = "${filterValue(phoneKey)}"` })
    for (const customer of byPhone) found.set(customer.id, mapCustomer(customer))
  }

  const hasPhoneMatch = [...found.values()].some(
    (customer) => normalizePhone(customer.phoneKey || customer.phone) === phoneKey
  )
  if (!hasPhoneMatch && nameKey) {
    const byName = await pb
      .collection('customers')
      .getFullList({ filter: `nameKey = "${filterValue(nameKey)}"` })
    for (const customer of byName) found.set(customer.id, mapCustomer(customer))
  }

  return matchCustomer([...found.values()], { name, phone })
}

export async function createCustomer({ name, phone = '', profileText = '' } = {}) {
  if (!canUsePocketBase()) return null
  const { nameKey, phoneKey } = keysFor({ name, phone })
  const created = await pb.collection('customers').create({
    name: String(name == null ? '' : name).trim(),
    phone: String(phone == null ? '' : phone).trim(),
    phoneKey,
    nameKey,
    profileText: String(profileText == null ? '' : profileText).trim(),
  })
  return mapCustomer(created)
}

export async function updateCustomer(id, patch = {}) {
  if (!canUsePocketBase()) return null
  const payload = {}
  if (patch.name !== undefined) {
    payload.name = String(patch.name ?? '').trim()
    payload.nameKey = normalizeName(payload.name)
  }
  if (patch.phone !== undefined) {
    payload.phone = String(patch.phone ?? '').trim()
    payload.phoneKey = normalizePhone(payload.phone)
  }
  if (patch.profileText !== undefined) {
    payload.profileText = String(patch.profileText ?? '').trim()
  }
  const updated = await pb.collection('customers').update(id, payload)
  return mapCustomer(updated)
}

export async function updateCustomerProfile(id, profileText) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('customers').update(id, {
    profileText: String(profileText == null ? '' : profileText).trim(),
  })
  return mapCustomer(updated)
}

export async function applyProfileToConsignment(consignmentId, customerId) {
  if (!canUsePocketBase()) return null
  const customer = await pb.collection('customers').getOne(customerId)
  const updated = await pb.collection('consignments').update(consignmentId, {
    customerRecord: customerId,
    profileText: customer.profileText ?? '',
  })
  return mapConsignment(updated, [])
}

export async function createConsignment({
  customer,
  deadline,
  orders,
  photos = [],
  customerId,
  profileText,
  consignmentText,
}) {
  if (!canUsePocketBase()) return null
  const payload = { customer, deadline, archived: false }
  if (customerId) payload.customerRecord = customerId
  if (profileText !== undefined) payload.profileText = profileText
  if (consignmentText !== undefined) payload.consignmentText = consignmentText
  const consignment = await pb.collection('consignments').create(payload)
  for (const [i, o] of orders.entries()) {
    const created = await pb.collection('orders').create({
      title: o.title,
      note: o.note ?? '',
      status: 'YET_TO_START',
      deadline: o.deadline || deadline,
      consignment: consignment.id,
    })
    const files = photos[i] ?? []
    if (files.length) await uploadOrderPhotos(created.id, files, [])
  }
  return consignment
}

export async function createOrder({ title, note, deadline, consignment = null }) {
  if (!canUsePocketBase()) return null
  const created = await pb.collection('orders').create({
    title,
    note: note ?? '',
    status: 'YET_TO_START',
    deadline: deadline || null,
    consignment,
  })
  return mapOrder(created)
}

export async function attachOrder(orderId, consignmentId) {
  if (!canUsePocketBase()) return null
  const updated = await pb.collection('orders').update(orderId, { consignment: consignmentId })
  return mapOrder(updated)
}

export async function listUnassignedOrders() {
  if (!canUsePocketBase()) return []
  const orders = await pb
    .collection('orders')
    .getFullList({ filter: 'consignment = ""', sort: 'created', requestKey: 'orders-unassigned' })
  return orders.map(mapOrder)
}

export async function getConsignmentDetail(id) {
  if (!canUsePocketBase()) return null
  const [consignment, orders] = await Promise.all([
    pb.collection('consignments').getOne(id, { requestKey: `consignment-detail-${id}` }),
    pb
      .collection('orders')
      .getFullList({ filter: `consignment = "${id}"`, sort: 'position,created', requestKey: `orders-detail-${id}` }),
  ])
  const detail = mapConsignment(consignment, orders)

  // Captions are merged as a parallel map so `photos` stays a filename array
  // and every existing consumer keeps working unchanged.
  if (detail.orders.length === 0) return detail

  const orderFilter = `(${detail.orders
    .map((order) => `order.id = "${filterValue(order.id)}"`)
    .join(' || ')})`
  const rows = await pb.collection('order_photos').getFullList({
    filter: orderFilter,
    sort: 'order,sort,created',
    requestKey: `order-photos-detail-${id}`,
  })

  const captionsByOrder = new Map()
  for (const row of rows) {
    const orderId = relationId(row.order)
    if (!orderId) continue
    if (!captionsByOrder.has(orderId)) captionsByOrder.set(orderId, {})
    captionsByOrder.get(orderId)[row.filename] = row.caption ?? ''
  }

  detail.orders = detail.orders.map((order) => ({
    ...order,
    photoMeta: captionsByOrder.get(order.id) ?? {},
  }))
  return detail
}

export function photoUrl(orderId, filename, thumb = false) {
  if (!pb || !filename) return null
  // Build through the SDK so a relative base (`VITE_POCKETBASE_URL=/` in Docker)
  // resolves against the page origin instead of producing `//api/files/...`.
  const path = `/api/files/orders/${encodeURIComponent(orderId)}/${encodeURIComponent(filename)}`
  const url = pb.buildURL(path)
  return thumb ? `${url}?thumb=80x80` : url
}

export async function listOrderPhotos(orderId) {
  if (!canUsePocketBase()) {
    const photos = fixturePhotoStore.get(orderId)
    if (!photos) return []
    return [...photos.values()]
      .sort((a, b) => orderPosition(a.sort) - orderPosition(b.sort))
      .map(mapPhotoRow)
  }
  const rows = await pb.collection('order_photos').getFullList({
    filter: `order = "${filterValue(orderId)}"`,
    sort: 'sort,created',
    requestKey: `order-photos-${orderId}`,
  })
  return rows.map(mapPhotoRow)
}

export async function upsertOrderPhotoMeta(orderId, filename, { caption } = {}) {
  const cleanCaption = validateCaption(caption)

  if (!canUsePocketBase()) {
    const photos = fixturePhotosFor(orderId)
    const existing = photos.get(filename)
    if (existing) {
      existing.caption = cleanCaption
      return mapPhotoRow(existing)
    }
    const maxSort = [...photos.values()].reduce(
      (max, row) => Math.max(max, orderPosition(row.sort)),
      -1
    )
    const row = {
      id: `fixture-photo-${++fixturePhotoSequence}`,
      order: orderId,
      filename,
      caption: cleanCaption,
      sort: maxSort + 1,
    }
    photos.set(filename, row)
    return mapPhotoRow(row)
  }

  const [order, rows] = await Promise.all([
    pb.collection('orders').getOne(orderId, { requestKey: `order-photos-order-${orderId}` }),
    pb.collection('order_photos').getFullList({
      filter: `order = "${filterValue(orderId)}"`,
      sort: 'sort,created',
      requestKey: `order-photos-upsert-${orderId}`,
    }),
  ])

  const currentFiles = new Set(photoFilenames(order))
  for (const row of rows) {
    if (currentFiles.has(row.filename)) continue
    // Orphan row: its file left `orders.photos` (delete/file update race).
    await pb.collection('order_photos').delete(row.id)
  }
  const liveRows = rows.filter((row) => currentFiles.has(row.filename))

  const existing = liveRows.find((row) => row.filename === filename)
  if (existing) {
    if ((existing.caption ?? '') === cleanCaption) return mapPhotoRow(existing)
    const updated = await pb.collection('order_photos').update(existing.id, {
      caption: cleanCaption,
    })
    return mapPhotoRow(updated)
  }

  const maxSort = liveRows.reduce(
    (max, row) => Math.max(max, orderPosition(row.sort)),
    -1
  )
  const created = await pb.collection('order_photos').create({
    order: orderId,
    filename,
    caption: cleanCaption,
    sort: maxSort + 1,
  })
  return mapPhotoRow(created)
}

export async function uploadOrderPhotos(orderId, files, existing = []) {
  if (!canUsePocketBase() || files.length === 0) return []
  // Compress on the shared upload path so the create modal, drawer, and order
  // modal all honour the 1.5 MB / 1600 px / JPEG 0.85 rule. The helper returns
  // the original file if compression fails, so uploads never stall.
  const prepared = await prepareFilesForUpload(files)
  const fd = new FormData()
  for (const name of existing) fd.append('photos', name)
  for (const f of prepared) fd.append('photos', f)
  const updated = await pb.collection('orders').update(orderId, fd)
  const uploaded = mapOrder(updated).photos

  const knownFiles = new Set(existing)
  const newFilenames = uploaded.filter((name) => !knownFiles.has(name))
  if (newFilenames.length > 0) {
    const rows = await pb.collection('order_photos').getFullList({
      filter: `order = "${filterValue(orderId)}"`,
      sort: 'sort,created',
      requestKey: `order-photos-upload-${orderId}`,
    })
    const knownRows = new Set(rows.map((row) => row.filename))
    let maxSort = rows.reduce((max, row) => Math.max(max, orderPosition(row.sort)), -1)

    for (const filename of newFilenames) {
      if (knownRows.has(filename)) continue
      await pb.collection('order_photos').create({
        order: orderId,
        filename,
        caption: '',
        sort: ++maxSort,
      })
      knownRows.add(filename)
    }
  }

  return uploaded
}

export async function deleteOrderPhoto(orderId, filename, existing = []) {
  const remaining = existing.filter((f) => f !== filename)

  if (!canUsePocketBase()) {
    const photos = fixturePhotoStore.get(orderId)
    if (photos) photos.delete(filename)
    return remaining
  }

  const updated = await pb.collection('orders').update(orderId, { photos: remaining })
  const kept = mapOrder(updated).photos

  try {
    const rows = await pb.collection('order_photos').getFullList({
      filter: `order = "${filterValue(orderId)}" && filename = "${filterValue(filename)}"`,
      requestKey: `order-photos-delete-${orderId}-${filename}`,
    })
    for (const row of rows) await pb.collection('order_photos').delete(row.id)
  } catch {
    // File update already succeeded; a leftover row is cleaned on next upsert.
  }

  return kept
}

export async function removeOrderPhoto(orderId, filename, existing = []) {
  if (!canUsePocketBase()) return []
  const remaining = existing.filter((f) => f !== filename)
  const updated = await pb.collection('orders').update(orderId, { photos: remaining })
  return mapOrder(updated).photos
}
