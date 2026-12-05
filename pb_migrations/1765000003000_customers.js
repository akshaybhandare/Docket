function normalizeName(value) {
  return String(value == null ? '' : value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function hasField(collection, name) {
  try {
    return Boolean(collection.fields.getByName(name))
  } catch {
    return false
  }
}

migrate(
  (app) => {
    let customers
    try {
      customers = app.findCollectionByNameOrId('customers')
    } catch {
      customers = new Collection({
        name: 'customers',
        type: 'base',
        fields: [
          { name: 'name', type: 'text', required: true, min: 1, max: 200 },
          { name: 'phone', type: 'text', max: 40 },
          { name: 'phoneKey', type: 'text', max: 40 },
          { name: 'nameKey', type: 'text', max: 200 },
          { name: 'profileText', type: 'text', max: 20000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false, hidden: false, system: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false, system: false },
        ],
        indexes: [
          'CREATE INDEX idx_customers_phoneKey ON customers (phoneKey)',
          'CREATE INDEX idx_customers_nameKey ON customers (nameKey)',
        ],
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
      })
      app.save(customers)
    }

    const consignments = app.findCollectionByNameOrId('consignments')
    const added = []
    if (!hasField(consignments, 'customerRecord')) {
      added.push(
        new Field({ name: 'customerRecord', type: 'relation', collectionId: customers.id, maxSelect: 1, cascadeDelete: false })
      )
    }
    if (!hasField(consignments, 'profileText')) {
      added.push(new Field({ name: 'profileText', type: 'text', max: 20000 }))
    }
    if (!hasField(consignments, 'consignmentText')) {
      added.push(new Field({ name: 'consignmentText', type: 'text', max: 20000 }))
    }
    if (added.length > 0) {
      consignments.fields.add(...added)
      app.save(consignments)
    }

    // Backfill: one customer per normalized existing customer name, then link
    // every consignment. Guarded so re-running the up migration is safe.
    const byNameKey = new Map()
    for (const customer of app.findAllRecords('customers')) {
      const key = customer.getString('nameKey')
      if (key) byNameKey.set(key, customer)
    }

    let created = 0
    let linked = 0
    for (const consignment of app.findAllRecords('consignments')) {
      if (consignment.getString('customerRecord')) continue

      const raw = consignment.getString('customer')
      const displayName = String(raw == null ? '' : raw).trim() || 'Unknown customer'
      const nameKey = normalizeName(displayName)

      let customer = byNameKey.get(nameKey)
      if (!customer) {
        customer = new Record(customers)
        customer.set('name', displayName)
        customer.set('phone', '')
        customer.set('phoneKey', '')
        customer.set('nameKey', nameKey)
        customer.set('profileText', '')
        app.save(customer)
        byNameKey.set(nameKey, customer)
        created++
      }

      consignment.set('customerRecord', customer.id)
      if (!consignment.getString('profileText')) consignment.set('profileText', '')
      app.save(consignment)
      linked++
    }

    console.log(`customers backfill: ${created} created, ${linked} linked, ${byNameKey.size} name keys`)
  },
  (app) => {
    try {
      const consignments = app.findCollectionByNameOrId('consignments')
      for (const field of ['customerRecord', 'profileText', 'consignmentText']) {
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

    try {
      app.delete(app.findCollectionByNameOrId('customers'))
    } catch {
      // customers collection already removed
    }
  }
)
