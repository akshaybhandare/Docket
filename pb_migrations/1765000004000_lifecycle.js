function hasField(collection, name) {
  try {
    return Boolean(collection.fields.getByName(name))
  } catch {
    return false
  }
}

function pbNow() {
  // PocketBase stores dates as "YYYY-MM-DD HH:mm:ss.sssZ".
  return new Date().toISOString().replace('T', ' ')
}

migrate(
  (app) => {
    const consignments = app.findCollectionByNameOrId('consignments')

    const added = []
    if (!hasField(consignments, 'ready_at')) {
      added.push(new Field({ name: 'ready_at', type: 'date' }))
    }
    if (!hasField(consignments, 'archived_at')) {
      added.push(new Field({ name: 'archived_at', type: 'date' }))
    }
    if (added.length > 0) {
      consignments.fields.add(...added)
      app.save(consignments)
    }

    // Guarded backfill: only fill missing timestamps, so re-running is safe.
    const ordersByConsignment = new Map()
    for (const order of app.findAllRecords('orders')) {
      const key = order.getString('consignment')
      if (!key) continue
      if (!ordersByConsignment.has(key)) ordersByConsignment.set(key, [])
      ordersByConsignment.get(key).push(order)
    }

    const nowIso = pbNow()
    let archivedBackfilled = 0
    let readyBackfilled = 0

    for (const consignment of app.findAllRecords('consignments')) {
      let changed = false
      const fallback = consignment.getString('updated') || nowIso

      if (consignment.getBool('archived') && !consignment.getString('archived_at')) {
        consignment.set('archived_at', fallback)
        changed = true
        archivedBackfilled++
      }

      const orders = ordersByConsignment.get(consignment.id) || []
      const allFinished =
        orders.length > 0 && orders.every((order) => order.getString('status') === 'FINISHED')
      if (allFinished && !consignment.getString('ready_at')) {
        consignment.set('ready_at', fallback)
        changed = true
        readyBackfilled++
      }

      if (changed) app.save(consignment)
    }

    console.log(
      `lifecycle backfill: ${archivedBackfilled} archived_at, ${readyBackfilled} ready_at`
    )
  },
  (app) => {
    try {
      const consignments = app.findCollectionByNameOrId('consignments')
      for (const field of ['ready_at', 'archived_at']) {
        try {
          consignments.fields.removeByName(field)
        } catch {
          // field already absent
        }
      }
      app.save(consignments)
    } catch {
      // consignments collection missing — nothing to roll back
    }
  }
)
