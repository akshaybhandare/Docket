#!/usr/bin/env node
// Verifies the customers migration (C1) without touching the repo's pb_data/.
//
// Flow: copy the pre-customers migrations to a throwaway dir → seed legacy
// consignments (including repeated / whitespace-variant names) → apply the new
// migration → assert links, dedupe, keys, indexes, and public read rules.
//
// Usage: node scripts/verify-customers-migration.mjs
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pbBin = join(root, 'pocketbase')
const newMigration = '1765000003000_customers.js'

const seedMigration = '1765000002500_seed_legacy.js'
const verifyMigration = '1765000009000_verify_customers.js'

const temp = mkdtempSync(join(tmpdir(), 'st-customers-verify-'))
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
    const collection = app.findCollectionByNameOrId('consignments')
    const rows = [
      ['Meera Kapoor', '2026-12-20'],
      ['Meera  Kapoor', '2026-12-21'],
      ['Rhea Malhotra', '2026-12-22'],
      ['Meera Kapoor', '2026-12-23'],
    ]
    for (const [name, deadline] of rows) {
      const record = new Record(collection)
      record.set('customer', name)
      record.set('deadline', deadline + ' 00:00:00.000Z')
      record.set('archived', false)
      app.save(record)
    }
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

migrateUp()

copyFileSync(join(root, 'pb_migrations', newMigration), join(migrations, newMigration))

writeFileSync(
  join(migrations, verifyMigration),
  `migrate(
  (app) => {
    const failures = []
    const consignments = app.findAllRecords('consignments')
    const customers = app.findAllRecords('customers')
    const customerIds = new Set(customers.map((c) => c.id))

    if (consignments.length !== 4) failures.push('expected 4 consignments, got ' + consignments.length)
    if (customers.length !== 2) failures.push('expected 2 deduped customers, got ' + customers.length)

    for (const consignment of consignments) {
      const link = consignment.getString('customerRecord')
      if (!link) failures.push('consignment ' + consignment.id + ' has no customerRecord')
      else if (!customerIds.has(link)) failures.push('consignment ' + consignment.id + ' points at a missing customer')
      if (consignment.getString('profileText') !== '') {
        failures.push('consignment ' + consignment.id + ' should snapshot an empty profile')
      }
    }

    const originals = consignments.map((c) => c.getString('customer')).sort()
    const expectedOriginals = ['Meera  Kapoor', 'Meera Kapoor', 'Meera Kapoor', 'Rhea Malhotra']
    if (JSON.stringify(originals) !== JSON.stringify(expectedOriginals)) {
      failures.push('customer text was not preserved: ' + JSON.stringify(originals))
    }

    const nameKeys = customers.map((c) => c.getString('nameKey')).sort()
    if (JSON.stringify(nameKeys) !== JSON.stringify(['meera kapoor', 'rhea malhotra'])) {
      failures.push('unexpected nameKeys: ' + JSON.stringify(nameKeys))
    }

    const meera = customers.find((c) => c.getString('nameKey') === 'meera kapoor')
    if (!meera) failures.push('meera customer missing')
    else {
      if (meera.getString('name') !== 'Meera Kapoor') failures.push('meera name not trimmed/first-seen: ' + meera.getString('name'))
      if (meera.getString('phone') !== '') failures.push('meera phone should be empty')
      if (meera.getString('phoneKey') !== '') failures.push('meera phoneKey should be empty')
      if (meera.getString('profileText') !== '') failures.push('meera profileText should be empty')
    }

    const indexes = app.findCollectionByNameOrId('customers').indexes
    if (!indexes.some((i) => i.indexOf('phoneKey') >= 0)) failures.push('missing phoneKey index')
    if (!indexes.some((i) => i.indexOf('nameKey') >= 0)) failures.push('missing nameKey index')

    if (failures.length > 0) {
      console.log('VERIFY_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_DB_OK consignments=' + consignments.length + ' customers=' + customers.length + ' indexes=' + indexes.length)
  },
  () => {}
)`
)

migrateUp()

const port = 18000 + Math.floor(Math.random() * 500)
const base = `http://127.0.0.1:${port}`
const server = spawn(
  pbBin,
  ['serve', '--dir', data, '--migrationsDir', migrations, '--http', `127.0.0.1:${port}`, '--automigrate=false'],
  { cwd: root, stdio: 'ignore' }
)

async function waitForHealth() {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/health`)
      if (res.ok) return
    } catch {
      // server not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error('timed out waiting for PocketBase at ' + base)
}

async function stopServer() {
  if (server.exitCode !== null) return
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 3000)
    server.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    server.kill('SIGTERM')
  })
}

try {
  await waitForHealth()

  const consignmentsRes = await fetch(`${base}/api/collections/consignments/records?perPage=50`)
  const customersRes = await fetch(`${base}/api/collections/customers/records?perPage=50`)
  if (!consignmentsRes.ok) throw new Error(`public consignments list failed: ${consignmentsRes.status}`)
  if (!customersRes.ok) throw new Error(`public customers list failed: ${customersRes.status}`)

  const consignments = await consignmentsRes.json()
  const customers = await customersRes.json()

  const failures = []
  if (consignments.totalItems !== 4) failures.push('public consignments total ' + consignments.totalItems)
  if (customers.totalItems !== 2) failures.push('public customers total ' + customers.totalItems)
  for (const record of consignments.items) {
    if (!record.customerRecord) failures.push('public consignment ' + record.id + ' missing customerRecord')
  }
  if (failures.length > 0) throw new Error(failures.join('; '))

  console.log(
    `VERIFY_OK temp=${temp} consignments=${consignments.totalItems} customers=${customers.totalItems} publicRules=200`
  )
} finally {
  await stopServer()
}

// Down migration must remove only the new fields/collection and preserve data.
execFileSync(pbBin, ['migrate', 'down', '2', '--dir', data, '--migrationsDir', migrations], {
  cwd: root,
  input: 'y\n',
  stdio: ['pipe', 'inherit', 'inherit'],
})

writeFileSync(
  join(migrations, '1765000002501_verify_down.js'),
  `migrate(
  (app) => {
    const failures = []

    let customers = null
    try {
      customers = app.findCollectionByNameOrId('customers')
    } catch {
      // expected after down
    }
    if (customers) failures.push('customers collection still exists after down')

    const consignments = app.findCollectionByNameOrId('consignments')
    const fieldNames = consignments.fields.map((field) => field.name)
    for (const field of ['customerRecord', 'profileText', 'consignmentText']) {
      if (fieldNames.indexOf(field) >= 0) failures.push('consignments.' + field + ' still exists after down')
    }
    for (const field of ['customer', 'deadline', 'archived']) {
      if (fieldNames.indexOf(field) < 0) failures.push('consignments.' + field + ' was removed by down')
    }

    const records = app.findAllRecords('consignments')
    if (records.length !== 4) failures.push('expected 4 consignments after down, got ' + records.length)
    const names = records.map((record) => record.getString('customer')).sort().join('|')
    const expected = 'Meera  Kapoor|Meera Kapoor|Meera Kapoor|Rhea Malhotra'
    if (names !== expected) failures.push('customer text changed by down: ' + names)

    if (failures.length > 0) {
      console.log('VERIFY_DOWN_FAIL ' + JSON.stringify(failures))
      throw new Error(failures.join('; '))
    }
    console.log('VERIFY_DOWN_OK consignments=4 oldFields=present newFields=absent customersCollection=absent')
  },
  () => {}
)`
)

migrateUp()
console.log(`VERIFY_DOWN_UP_OK temp=${temp}`)

