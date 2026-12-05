#!/usr/bin/env node
// Verifies the lifecycle migration (L1) without touching the repo's pb_data/.
//
// Flow: copy the pre-lifecycle migrations to a throwaway dir → seed legacy
// consignments/orders (archived, all-finished, in-progress, empty) → apply the
// new migration → assert ready_at/archived_at backfill → migrate down → assert
// only the two new fields are gone → migrate up again.
//
// Usage: node scripts/verify-lifecycle-migration.mjs
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pbBin = join(root, 'pocketbase')
const newMigration = '1765000004000_lifecycle.js'

const seedMigration = '1765000003500_seed_legacy.js'
const verifyMigration = '1765000009000_verify_lifecycle.js'

const temp = mkdtempSync(join(tmpdir(), 'st-lifecycle-verify-'))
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

    function addConsignment(customer, deadline, archived) {
      const record = new Record(consignments)
      record.set('customer', customer)
      record.set('deadline', deadline + ' 00:00:00.000Z')
      record.set('archived', archived)
      app.save(record)
      return record
    }

    function addOrder(consignment, title, status) {
      const record = new Record(orders)
      record.set('title', title)
      record.set('status', status)
      record.set('consignment', consignment.id)
      app.save(record)
    }

    // 1. Archived row (not ready on purpose) → archived_at only.
    const archived = addConsignment('Archived Customer', '2026-12-10', true)
    addOrder(archived, 'Archived Blouse', 'YET_TO_START')

    // 2. Active row whose orders are all FINISHED → ready_at only.
    const finished = addConsignment('Finished Customer', '2026-12-11', false)
    addOrder(finished, 'Finished Kurta', 'FINISHED')
    addOrder(finished, 'Finished Salwar', 'FINISHED')

    // 3. Active in-progress row → neither timestamp.
    const inProgress = addConsignment('Working Customer', '2026-12-12', false)
    addOrder(inProgress, 'Working Blouse', 'FINISHED')
    addOrder(inProgress, 'Working Kurta', 'IN_PROGRESS')

    // 4. Active row with zero orders → not ready (total = 0).
    addConsignment('Empty Customer', '2026-12-13', false)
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

    const consignments = app.findAllRecords('consignments')
    const fields = app.findCollectionByNameOrId('consignments').fields.map((field) => field.name)
    ok(fields.indexOf('ready_at') >= 0, 'ready_at field missing after up')
    ok(fields.indexOf('archived_at') >= 0, 'archived_at field missing after up')
    for (const field of ['customer', 'deadline', 'archived']) {
      ok(fields.indexOf(field) >= 0, field + ' was removed by up')
    }
    ok(consignments.length === 4, 'expected 4 consignments, got ' + consignments.length)

    const byCustomer = new Map(consignments.map((record) => [record.getString('customer'), record]))
    const archived = byCustomer.get('Archived Customer')
    const finished = byCustomer.get('Finished Customer')
    const working = byCustomer.get('Working Customer')
    const empty = byCustomer.get('Empty Customer')

    ok(archived && archived.getString('archived_at'), 'archived row missing archived_at')
    ok(archived && !archived.getString('ready_at'), 'archived row should not have ready_at')
    ok(finished && finished.getString('ready_at'), 'all-finished row missing ready_at')
    ok(finished && !finished.getString('archived_at'), 'all-finished row should not have archived_at')
    ok(working && !working.getString('ready_at'), 'in-progress row should not have ready_at')
    ok(working && !working.getString('archived_at'), 'in-progress row should not have archived_at')
    ok(empty && !empty.getString('ready_at'), 'zero-order row should not have ready_at (total=0)')

    ok(archived && archived.getBool('archived') === true, 'archived flag changed')
    ok(finished && finished.getBool('archived') === false, 'finished archived flag changed')
    ok(working && working.getBool('archived') === false, 'working archived flag changed')

    const orders = app.findAllRecords('orders')
    ok(orders.length === 5, 'expected 5 orders, got ' + orders.length)
    const statuses = orders.map((order) => order.getString('status')).sort().join('|')
    ok(statuses === 'FINISHED|FINISHED|FINISHED|IN_PROGRESS|YET_TO_START', 'order statuses changed: ' + statuses)

    if (failures.length > 0) {
      console.log('VERIFY_UP_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_UP_OK consignments=4 orders=5 archived_at=set ready_at=set in_progress=clean empty=clean')
  },
  () => {}
)`

// Seed first (base migrations + legacy fixtures), before the lifecycle migration.
migrateUp()

copyFileSync(join(root, 'pb_migrations', newMigration), join(migrations, newMigration))
writeFileSync(join(migrations, verifyMigration), verifyUpBody)
migrateUp()

// Down must remove only the two new fields and preserve every row + status.
migrateDown(2)

writeFileSync(
  join(migrations, '1765000003502_verify_down.js'),
  `migrate(
  (app) => {
    const failures = []
    const ok = (condition, message) => { if (!condition) failures.push(message) }

    const fields = app.findCollectionByNameOrId('consignments').fields.map((field) => field.name)
    for (const field of ['ready_at', 'archived_at']) {
      ok(fields.indexOf(field) < 0, field + ' still exists after down')
    }
    for (const field of ['customer', 'deadline', 'archived']) {
      ok(fields.indexOf(field) >= 0, field + ' was removed by down')
    }

    const consignments = app.findAllRecords('consignments')
    ok(consignments.length === 4, 'expected 4 consignments after down, got ' + consignments.length)
    const names = consignments.map((record) => record.getString('customer')).sort().join('|')
    ok(
      names === 'Archived Customer|Empty Customer|Finished Customer|Working Customer',
      'consignment rows changed by down: ' + names
    )
    const archived = consignments.find((record) => record.getString('customer') === 'Archived Customer')
    ok(archived && archived.getBool('archived') === true, 'archived flag changed by down')

    const orderCount = app.findAllRecords('orders').length
    ok(orderCount === 5, 'expected 5 orders after down, got ' + orderCount)

    if (failures.length > 0) {
      console.log('VERIFY_DOWN_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_DOWN_OK consignments=4 orders=5 newFields=absent archivedFlag=preserved')
  },
  () => {}
)`
)

migrateUp()
console.log(`VERIFY_LIFECYCLE_OK temp=${temp} (up → down → up)`)
