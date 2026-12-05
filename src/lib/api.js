import { pb, canUsePocketBase } from '../pocketbase'

function relationId(value) {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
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
  }
}

export function mapConsignment(c, orders) {
  return {
    id: c.id,
    customer: c.customer,
    deadline: c.deadline,
    archived: c.archived,
    orders: orders.filter((o) => relationId(o.consignment) === c.id).map(mapOrder),
  }
}

export async function listActiveConsignments() {
  if (!canUsePocketBase()) return null
  const consignments = await pb
    .collection('consignments')
    .getFullList({ filter: 'archived = false', sort: 'deadline' })

  if (consignments.length === 0) return []

  const orderFilter = `(${consignments.map((c) => `consignment.id = "${c.id}"`).join(' || ')})`
  const orders = await pb.collection('orders').getFullList({ filter: orderFilter, sort: 'created' })
  return consignments.map((c) => mapConsignment(c, orders))
}

export async function updateOrderStatus(orderId, status) {
  if (!canUsePocketBase()) return
  await pb.collection('orders').update(orderId, { status })
}

export async function createConsignment({ customer, deadline, orders, photos = [] }) {
  if (!canUsePocketBase()) return null
  const consignment = await pb.collection('consignments').create({ customer, deadline, archived: false })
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
  const orders = await pb.collection('orders').getFullList({ filter: 'consignment = ""', sort: 'created' })
  return orders.map(mapOrder)
}

export async function getConsignmentDetail(id) {
  if (!canUsePocketBase()) return null
  const [consignment, orders] = await Promise.all([
    pb.collection('consignments').getOne(id),
    pb.collection('orders').getFullList({ filter: `consignment = "${id}"`, sort: 'created' }),
  ])
  return mapConsignment(consignment, orders)
}

export function photoUrl(orderId, filename, thumb = false) {
  if (!pb || !filename) return null
  const q = thumb ? '?thumb=80x80' : ''
  return `${pb.baseURL}/api/files/orders/${orderId}/${filename}${q}`
}

export async function uploadOrderPhotos(orderId, files, existing = []) {
  if (!canUsePocketBase() || files.length === 0) return []
  const fd = new FormData()
  for (const name of existing) fd.append('photos', name)
  for (const f of files) fd.append('photos', f)
  const updated = await pb.collection('orders').update(orderId, fd)
  return mapOrder(updated).photos
}

export async function removeOrderPhoto(orderId, filename, existing = []) {
  if (!canUsePocketBase()) return []
  const remaining = existing.filter((f) => f !== filename)
  const updated = await pb.collection('orders').update(orderId, { photos: remaining })
  return mapOrder(updated).photos
}
