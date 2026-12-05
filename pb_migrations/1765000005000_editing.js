// E1 — additive `orders.position` for stable, explicit garment ordering.
//
// Backfill is per consignment from `created` ascending (0,1,2…). Unassigned
// orders (no consignment relation) keep the default 0; they are ordered by
// `created` on the unassigned strip. Down removes only `position`.

function hasField(collection, name) {
  try {
    return Boolean(collection.fields.getByName(name))
  } catch {
    return false
  }
}

function compareCreated(a, b) {
  const ac = a.getString('created') || ''
  const bc = b.getString('created') || ''
  if (ac < bc) return -1
  if (ac > bc) return 1
  // Deterministic tie-break so identical timestamps still backfill stably.
  return String(a.id).localeCompare(String(b.id))
}

migrate(
  (app) => {
    const orders = app.findCollectionByNameOrId('orders')

    if (!hasField(orders, 'position')) {
      orders.fields.add(new Field({ name: 'position', type: 'number', min: 0, onlyInt: true }))
      app.save(orders)
    }

    const byConsignment = new Map()
    for (const order of app.findAllRecords('orders')) {
      const key = order.getString('consignment')
      if (!key) continue
      if (!byConsignment.has(key)) byConsignment.set(key, [])
      byConsignment.get(key).push(order)
    }

    let updated = 0
    for (const list of byConsignment.values()) {
      list.sort(compareCreated)
      for (const [position, order] of list.entries()) {
        if (order.getInt('position') !== position) {
          order.set('position', position)
          app.save(order)
          updated++
        }
      }
    }

    console.log(
      `editing backfill: ${updated} order positions across ${byConsignment.size} consignments`
    )
  },
  (app) => {
    try {
      const orders = app.findCollectionByNameOrId('orders')
      try {
        orders.fields.removeByName('position')
      } catch {
        // field already absent
      }
      app.save(orders)
    } catch {
      // orders collection missing — nothing to roll back
    }
  }
)
