import PocketBase from 'pocketbase'

const baseUrl = import.meta.env.VITE_POCKETBASE_URL
export const pb = baseUrl ? new PocketBase(baseUrl) : null

export const canUsePocketBase = () => Boolean(pb)

export async function fetchConsignments() {
  if (!pb) return null
  const records = await pb.collection('consignments').getFullList({ sort: 'deadline' })
  return Promise.all(records.map(async (record) => ({
    ...record,
    orders: await pb.collection('orders').getFullList({ filter: `consignment = "${record.id}"`, sort: 'deadline' }),
  })))
}

export async function saveOrderStatus(id, status) {
  if (pb) await pb.collection('orders').update(id, { status })
}

export async function createConsignment(data) {
  if (!pb) return null
  const consignment = await pb.collection('consignments').create({ customer: data.customer, deadline: data.deadline, archived: false })
  await Promise.all(data.orders.map((order) => pb.collection('orders').create({ ...order, consignment: consignment.id })))
  return consignment
}
