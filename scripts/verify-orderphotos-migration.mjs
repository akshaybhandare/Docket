#!/usr/bin/env node
// Verifies the media migration (P1) without touching the repo's pb_data/.
//
// Flow: copy the pre-media migrations to a throwaway dir → seed legacy orders
// whose `photos` file field already holds filenames (written straight to the
// JSON column, exactly like PocketBase stores it) → apply the new migration →
// assert one `order_photos` row per filename with `sort` = array index →
// migrate down → assert only the collection is gone and every order's photos
// survive → migrate up again → assert the rows are recreated without
// duplicates.
//
// Usage: node scripts/verify-orderphotos-migration.mjs
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pbBin = join(root, 'pocketbase')
const newMigration = '1765000006000_orderphotos.js'

const seedMigration = '1765000004500_seed_legacy_orderphotos.js'
const verifyDownMigration = '1765000004600_verify_orderphotos_down.js'
const verifyUpMigration = '1765000009500_verify_orderphotos.js'

const temp = mkdtempSync(join(tmpdir(), 'st-orderphotos-verify-'))
const migrations = join(temp, 'migrations')
const data = join(temp, 'data')
mkdirSync(migrations, { recursive: true })

for (const file of readdirSync(join(root, 'pb_migrations'))
  .filter((f) => f.endsWith('.js') && f < newMigration)
  .sort()) {
  copyFileSync(join(root, 'pb_migrations', file), join(migrations, file))
}

writeFileSync(
  join(migrations, seedMigration),
  `migrate(
  (app) => {
    const consignments = app.findCollectionByNameOrId('consignments')
    const orders = app.findCollectionByNameOrId('orders')

    function addConsignment(customer, deadline) {
      const record = new Record(consignments)
      record.set('customer', customer)
      record.set('deadline', deadline + ' 00:00:00.000Z')
      app.save(record)
      return record
    }

    function addOrder(consignment, title, status, filenames) {
      const record = new Record(orders)
      record.set('title', title)
      record.set('status', status)
      if (consignment) record.set('consignment', consignment.id)
      app.save(record)
      // File fields are JSON arrays in SQLite; write the legacy filenames
      // directly so the migration has real photos to backfill (no physical
      // bytes are needed to prove the metadata mapping).
      app
        .db()
        .newQuery('UPDATE orders SET photos = {:photos} WHERE id = {:id}')
        .bind({ photos: JSON.stringify(filenames), id: record.id })
        .execute()
      return record
    }

    const alpha = addConsignment('Media Alpha', '2026-01-10')
    addOrder(alpha, 'Alpha Three', 'YET_TO_START', ['a1.jpg', 'a2.jpg', 'a3.jpg'])
    addOrder(alpha, 'Alpha One', 'IN_PROGRESS', ['only.jpg'])

    const beta = addConsignment('Media Beta', '2026-02-10')
    addOrder(beta, 'Beta One', 'FINISHED', ['b1.jpg'])

    // Order with no photos: must get no metadata rows.
    addOrder(null, 'Loose No Photos', 'YET_TO_START', [])
  },
  () => {}
)`
)

function migrateUp() {
  execFileSync(pbBin, ['migrate', 'up', '--dir', data, '--migrationsDir', migrations], {
    cwd: root,
    stdio: 'inherit',
  })
}

function migrateDown(count) {
  execFileSync(pbBin, ['migrate', 'down', String(count), '--dir', data, '--migrationsDir', migrations], {
    cwd: root,
    input: 'y\n',
    stdio: ['pipe', 'inherit', 'inherit'],
  })
}

const verifyUpBody = `migrate(
  (app) => {
    const failures = []
    const ok = (condition, message) => { if (!condition) failures.push(message) }

    let collection
    try {
      collection = app.findCollectionByNameOrId('order_photos')
    } catch {
      failures.push('order_photos collection missing after up')
    }

    if (collection) {
      const fieldNames = collection.fields.map((field) => field.name)
      for (const field of ['order', 'filename', 'caption', 'sort', 'created', 'updated']) {
        ok(fieldNames.indexOf(field) >= 0, field + ' field missing after up')
      }
      // PocketBase exposes public rules as a Go string wrapper; String() gives
      // the SQL text ('' / null both mean "public").
      ok(String(collection.listRule ?? '') === '', 'listRule is not public')
      ok(String(collection.viewRule ?? '') === '', 'viewRule is not public')
      ok(String(collection.createRule ?? '') === '', 'createRule is not public')
      ok(String(collection.updateRule ?? '') === '', 'updateRule is not public')
      ok(String(collection.deleteRule ?? '') === '', 'deleteRule is not public')
      const indexes = (collection.indexes || []).join(' ')
      ok(indexes.indexOf('idx_order_photos_order_filename') >= 0, 'unique order+filename index missing')
      ok(indexes.indexOf('idx_order_photos_order_sort') >= 0, 'order+sort index missing')
    }

    const orders = app.findAllRecords('orders')
    ok(orders.length === 4, 'expected 4 orders, got ' + orders.length)

    const expected = new Map()
    for (const order of orders) {
      const photos = order.get('photos')
      const names = Array.isArray(photos) ? photos.filter(Boolean) : photos ? [photos] : []
      names.forEach((filename, index) => expected.set(order.id + '\\u0000' + filename, { orderId: order.id, filename: filename, sort: index }))
    }
    ok(expected.size === 5, 'expected 5 legacy photo filenames, got ' + expected.size)

    const rows = app.findAllRecords('order_photos')
    ok(rows.length === expected.size, 'expected ' + expected.size + ' metadata rows, got ' + rows.length)

    const seen = new Set()
    for (const row of rows) {
      const orderId = row.getString('order')
      const filename = row.getString('filename')
      const key = orderId + '\\u0000' + filename
      ok(!seen.has(key), 'duplicate metadata row for ' + filename)
      seen.add(key)
      const want = expected.get(key)
      ok(want, 'unexpected metadata row ' + filename)
      if (want) {
        ok(row.getInt('sort') === want.sort, filename + ' sort expected ' + want.sort + ', got ' + row.getInt('sort'))
      }
      ok(row.getString('caption') === '', filename + ' caption should be empty')
    }
    for (const key of expected.keys()) {
      ok(seen.has(key), 'missing metadata row for ' + key.split('\\u0000')[1])
    }

    // Down/up later must not perturb the files themselves.
    const alpha = orders.find((record) => record.getString('title') === 'Alpha Three')
    const alphaPhotos = alpha ? alpha.get('photos') : []
    ok(Array.isArray(alphaPhotos) && alphaPhotos.join('|') === 'a1.jpg|a2.jpg|a3.jpg', 'Alpha Three photos changed by up: ' + JSON.stringify(alphaPhotos))

    if (failures.length > 0) {
      console.log('VERIFY_UP_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_UP_OK orders=4 photos=5 rows=5 sorts=index captions=empty rules=public indexes=2')
  },
  () => {}
)`

// Seed first (base migrations + legacy fixtures), before the media migration.
migrateUp()

copyFileSync(join(root, 'pb_migrations', newMigration), join(migrations, newMigration))
writeFileSync(join(migrations, verifyUpMigration), verifyUpBody)
migrateUp()

// Down must remove only `order_photos` and preserve every order + photo file.
migrateDown(2)

writeFileSync(
  join(migrations, verifyDownMigration),
  `migrate(
  (app) => {
    const failures = []
    const ok = (condition, message) => { if (!condition) failures.push(message) }

    let collection
    let collectionGone = false
    try {
      collection = app.findCollectionByNameOrId('order_photos')
    } catch {
      collectionGone = true
    }
    ok(collectionGone, 'order_photos collection still exists after down')

    const orders = app.findAllRecords('orders')
    ok(orders.length === 4, 'expected 4 orders after down, got ' + orders.length)
    const titles = orders.map((record) => record.getString('title')).sort().join('|')
    ok(
      titles === 'Alpha One|Alpha Three|Beta One|Loose No Photos',
      'order rows changed by down: ' + titles
    )

    const byTitle = new Map(orders.map((record) => [record.getString('title'), record]))
    function photosOf(title) {
      const record = byTitle.get(title)
      const photos = record ? record.get('photos') : []
      return Array.isArray(photos) ? photos.join('|') : String(photos)
    }
    ok(photosOf('Alpha Three') === 'a1.jpg|a2.jpg|a3.jpg', 'Alpha Three photos changed by down: ' + photosOf('Alpha Three'))
    ok(photosOf('Alpha One') === 'only.jpg', 'Alpha One photos changed by down: ' + photosOf('Alpha One'))
    ok(photosOf('Beta One') === 'b1.jpg', 'Beta One photos changed by down: ' + photosOf('Beta One'))
    ok(photosOf('Loose No Photos') === '', 'Loose No Photos gained a filename: ' + photosOf('Loose No Photos'))

    const consignments = app.findAllRecords('consignments')
    ok(consignments.length === 2, 'expected 2 consignments after down, got ' + consignments.length)

    if (failures.length > 0) {
      console.log('VERIFY_DOWN_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_DOWN_OK collection=absent orders=4 photos=preserved')
  },
  () => {}
)`
)

migrateUp()
console.log(`VERIFY_ORDERPHOTOS_OK temp=${temp} (up → down → up)`)
