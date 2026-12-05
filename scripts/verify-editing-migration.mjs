#!/usr/bin/env node
// Verifies the editing migration (E1) without touching the repo's pb_data/.
//
// Flow: copy the pre-editing migrations to a throwaway dir → seed legacy
// orders with deliberately scrambled insertion order (but known `created`
// values) → apply the new migration → assert per-consignment positions were
// backfilled from `created` (not insertion order) → migrate down → assert only
// `position` is gone and every order/relation survives → migrate up again.
//
// Usage: node scripts/verify-editing-migration.mjs
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pbBin = join(root, 'pocketbase')
const newMigration = '1765000005000_editing.js'

const seedMigration = '1765000004500_seed_legacy_editing.js'
const verifyDownMigration = '1765000004600_verify_editing_down.js'
const verifyUpMigration = '1765000009500_verify_editing.js'

const temp = mkdtempSync(join(tmpdir(), 'st-editing-verify-'))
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

    function addOrder(consignment, title, status, created) {
      const record = new Record(orders)
      record.set('title', title)
      record.set('status', status)
      if (consignment) record.set('consignment', consignment.id)
      app.save(record)
      // Force a deterministic timestamp so the backfill order is provable.
      // The autodate onCreate value cannot be overridden through the record
      // API, so set it directly and keep insertion order deliberately scrambled.
      app
        .db()
        .newQuery('UPDATE orders SET created = {:created} WHERE id = {:id}')
        .bind({ created, id: record.id })
        .execute()
      return record
    }

    // Consignment A: inserted Third, First, Second — the backfill must use
    // \`created\`, giving First=0, Second=1, Third=2.
    const alpha = addConsignment('Editing Alpha', '2026-01-10')
    addOrder(alpha, 'Alpha Third', 'YET_TO_START', '2026-01-03 00:00:00.000Z')
    addOrder(alpha, 'Alpha First', 'IN_PROGRESS', '2026-01-01 00:00:00.000Z')
    addOrder(alpha, 'Alpha Second', 'FINISHED', '2026-01-02 00:00:00.000Z')

    // Consignment B: inserted Second then First — backfill First=0, Second=1.
    const beta = addConsignment('Editing Beta', '2026-02-10')
    addOrder(beta, 'Beta Second', 'FINISHED', '2026-02-02 00:00:00.000Z')
    addOrder(beta, 'Beta First', 'YET_TO_START', '2026-02-01 00:00:00.000Z')

    // Unassigned order: position should stay 0 and it must not disturb groups.
    addOrder(null, 'Loose Garment', 'YET_TO_START', '2026-01-15 00:00:00.000Z')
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

    const fieldNames = app.findCollectionByNameOrId('orders').fields.map((field) => field.name)
    ok(fieldNames.indexOf('position') >= 0, 'position field missing after up')
    for (const field of ['title', 'note', 'status', 'deadline', 'consignment', 'photos']) {
      ok(fieldNames.indexOf(field) >= 0, field + ' was removed by up')
    }

    const orders = app.findAllRecords('orders')
    ok(orders.length === 6, 'expected 6 orders, got ' + orders.length)
    const byTitle = new Map(orders.map((record) => [record.getString('title'), record]))

    function expectPosition(title, expected, consignmentId) {
      const record = byTitle.get(title)
      ok(record, 'missing order ' + title)
      if (!record) return
      ok(record.getInt('position') === expected, title + ' position expected ' + expected + ', got ' + record.getInt('position'))
      if (consignmentId) {
        ok(record.getString('consignment') === consignmentId, title + ' consignment relation changed')
      }
    }

    const consignments = app.findAllRecords('consignments')
    ok(consignments.length === 2, 'expected 2 consignments, got ' + consignments.length)
    const alpha = consignments.find((record) => record.getString('customer') === 'Editing Alpha')
    const beta = consignments.find((record) => record.getString('customer') === 'Editing Beta')
    ok(alpha && beta, 'seeded consignments missing')

    expectPosition('Alpha First', 0, alpha && alpha.id)
    expectPosition('Alpha Second', 1, alpha && alpha.id)
    expectPosition('Alpha Third', 2, alpha && alpha.id)
    expectPosition('Beta First', 0, beta && beta.id)
    expectPosition('Beta Second', 1, beta && beta.id)

    const loose = byTitle.get('Loose Garment')
    ok(loose && loose.getInt('position') === 0, 'unassigned order position should be 0')
    ok(loose && loose.getString('consignment') === '', 'unassigned order gained a consignment')

    // Historical order must be preserved, not rewritten.
    ok(byTitle.get('Alpha First').getString('created') === '2026-01-01 00:00:00.000Z', 'created changed for Alpha First')
    ok(byTitle.get('Alpha Third').getString('created') === '2026-01-03 00:00:00.000Z', 'created changed for Alpha Third')
    ok(byTitle.get('Alpha Third').getString('status') === 'YET_TO_START', 'status changed for Alpha Third')

    if (failures.length > 0) {
      console.log('VERIFY_UP_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_UP_OK consignments=2 orders=6 positions=per-created unassigned=0')
  },
  () => {}
)`

// Seed first (base migrations + legacy fixtures), before the editing migration.
migrateUp()

copyFileSync(join(root, 'pb_migrations', newMigration), join(migrations, newMigration))
writeFileSync(join(migrations, verifyUpMigration), verifyUpBody)
migrateUp()

// Down must remove only `position` and preserve every row + relation.
migrateDown(2)

writeFileSync(
  join(migrations, verifyDownMigration),
  `migrate(
  (app) => {
    const failures = []
    const ok = (condition, message) => { if (!condition) failures.push(message) }

    const fieldNames = app.findCollectionByNameOrId('orders').fields.map((field) => field.name)
    ok(fieldNames.indexOf('position') < 0, 'position still exists after down')
    for (const field of ['title', 'note', 'status', 'deadline', 'consignment', 'photos']) {
      ok(fieldNames.indexOf(field) >= 0, field + ' was removed by down')
    }

    const orders = app.findAllRecords('orders')
    ok(orders.length === 6, 'expected 6 orders after down, got ' + orders.length)
    const titles = orders.map((record) => record.getString('title')).sort().join('|')
    ok(
      titles === 'Alpha First|Alpha Second|Alpha Third|Beta First|Beta Second|Loose Garment',
      'order rows changed by down: ' + titles
    )

    const consignments = app.findAllRecords('consignments')
    ok(consignments.length === 2, 'expected 2 consignments after down, got ' + consignments.length)
    const alpha = consignments.find((record) => record.getString('customer') === 'Editing Alpha')
    const grouped = orders.filter((record) => record.getString('consignment') === (alpha && alpha.id))
    ok(grouped.length === 3, 'consignment relations changed by down, got ' + grouped.length)
    const loose = orders.find((record) => record.getString('title') === 'Loose Garment')
    ok(loose && loose.getString('consignment') === '', 'unassigned relation changed by down')

    if (failures.length > 0) {
      console.log('VERIFY_DOWN_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_DOWN_OK consignments=2 orders=6 position=absent relations=preserved')
  },
  () => {}
)`
)

migrateUp()
console.log(`VERIFY_EDITING_OK temp=${temp} (up → down → up)`)
