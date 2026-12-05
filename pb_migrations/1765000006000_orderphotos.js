// P1 — additive `order_photos` metadata collection.
//
// Files stay on `orders.photos`; these rows only carry caption/sort keyed by
// (order, filename). The up migration backfills one row per existing photo
// filename with `sort` = its current array index. The down migration removes
// only the collection — photo files on `orders` are never touched.

function hasField(collection, name) {
  try {
    return Boolean(collection.fields.getByName(name))
  } catch {
    return false
  }
}

function photoFilenames(record) {
  const value = record.get('photos')
  if (Array.isArray(value)) return value.filter(Boolean)
  return value ? [value] : []
}

migrate(
  (app) => {
    const orders = app.findCollectionByNameOrId('orders')

    let orderPhotos
    try {
      orderPhotos = app.findCollectionByNameOrId('order_photos')
    } catch {
      orderPhotos = new Collection({
        name: 'order_photos',
        type: 'base',
        fields: [
          {
            name: 'order',
            type: 'relation',
            collectionId: orders.id,
            maxSelect: 1,
            required: true,
            cascadeDelete: false,
          },
          { name: 'filename', type: 'text', required: true, min: 1, max: 255 },
          { name: 'caption', type: 'text', max: 500 },
          { name: 'sort', type: 'number', min: 0, onlyInt: true, defaultValue: 0 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false, hidden: false, system: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false, system: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_order_photos_order_filename ON order_photos ("order", filename)',
          'CREATE INDEX idx_order_photos_order_sort ON order_photos ("order", sort)',
        ],
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
      })
      app.save(orderPhotos)
    }

    if (!hasField(orderPhotos, 'caption')) {
      orderPhotos.fields.add(new Field({ name: 'caption', type: 'text', max: 500 }))
      app.save(orderPhotos)
    }

    // Guarded backfill: existing (order, filename) pairs are skipped, so a
    // forced re-run cannot duplicate rows.
    const seen = new Set()
    for (const row of app.findAllRecords('order_photos')) {
      seen.add(`${row.getString('order')}\u0000${row.getString('filename')}`)
    }

    let created = 0
    for (const order of app.findAllRecords('orders')) {
      for (const [index, filename] of photoFilenames(order).entries()) {
        const key = `${order.id}\u0000${filename}`
        if (seen.has(key)) continue
        const row = new Record(orderPhotos)
        row.set('order', order.id)
        row.set('filename', filename)
        row.set('caption', '')
        row.set('sort', index)
        app.save(row)
        seen.add(key)
        created++
      }
    }

    console.log(`order_photos backfill: ${created} metadata rows created`)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('order_photos'))
    } catch {
      // collection already absent
    }
  }
)
