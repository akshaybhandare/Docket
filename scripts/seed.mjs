import PocketBase from 'pocketbase'

const baseUrl = process.env.VITE_POCKETBASE_URL || 'http://127.0.0.1:8090'
const pb = new PocketBase(baseUrl)

function offset(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const seed = [
  {
    customer: 'Meera Kapoor',
    deadline: offset(-3),
    orders: [
      { title: 'Zari Silk Blouse', note: 'Deep V neckline, gold zari border on sleeves, padded cups', status: 'IN_PROGRESS', deadline: offset(-3) },
      { title: 'Anarkali Suit', note: 'Floor length, mint lining, side zip', status: 'YET_TO_START', deadline: offset(-1) },
    ],
  },
  {
    customer: 'Rhea Malhotra',
    deadline: offset(2),
    orders: [
      { title: 'Lehenga Skirt', note: 'Heavy gota work on hem, petticoat included', status: 'IN_PROGRESS' },
      { title: 'Dupatta', note: 'Scallop edge, match lehenga thread', status: 'YET_TO_START' },
      { title: 'Choli Blouse', note: 'Sweetheart neck, back tie', status: 'FINISHED' },
    ],
  },
  {
    customer: 'Ayesha Rahman',
    deadline: offset(7),
    orders: [
      { title: 'Kurta Set', note: 'Cotton, mandarin collar, pintucks down front', status: 'FINISHED' },
      { title: 'Palazzo', note: 'Wide leg, elastic waist', status: 'FINISHED' },
    ],
  },
  {
    customer: 'Devika Nair',
    deadline: offset(13),
    orders: [
      { title: 'Bridal Blouse', note: 'Boat neck, sheer back with button placket, dori', status: 'YET_TO_START', deadline: offset(10) },
      { title: 'Saree Petticoat', note: '6 panels, drawstring', status: 'YET_TO_START' },
    ],
  },
  {
    customer: 'Fatima Sheikh',
    deadline: offset(1),
    orders: [
      { title: 'Sharara Set', note: 'Gold tissue, knee-length kurta, gota trim', status: 'IN_PROGRESS' },
      { title: 'Organza Jacket', note: 'Cape style, lined sleeves', status: 'YET_TO_START', deadline: offset(1) },
    ],
  },
  {
    customer: 'Kavya Iyer',
    deadline: offset(21),
    orders: [
      { title: 'Office Kurta', note: 'Black cotton, three-quarter sleeves, side slits', status: 'FINISHED' },
      { title: 'Straight Pants', note: 'Elastic back, pockets', status: 'FINISHED' },
      { title: 'Dupatta', note: 'Chiffon, pin-tuck border', status: 'FINISHED' },
    ],
  },
]

const existing = await pb.collection('consignments').getFullList()
if (existing.length > 0) {
  console.log(`Board already has ${existing.length} consignments — nothing to seed. (Delete them first to re-seed.)`)
  process.exit(0)
}

let consignments = 0
let orders = 0
for (const c of seed) {
  const rec = await pb.collection('consignments').create({
    customer: c.customer,
    deadline: c.deadline,
    archived: false,
  })
  consignments++
  for (const o of c.orders) {
    await pb.collection('orders').create({
      title: o.title,
      note: o.note,
      status: o.status,
      deadline: o.deadline || null,
      consignment: rec.id,
    })
    orders++
  }
}

console.log(`Seeded ${consignments} consignments with ${orders} orders into ${baseUrl}`)
