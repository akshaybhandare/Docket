import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import {
  BUDGETS,
  classifyAssets,
  evaluateBudgets,
  extractInitialAssets,
  formatReport,
  gzipSize,
  loadAssets,
} from './check-bundles.mjs'

const tempDirs = []

function makeDist({ html, files = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'docket-bundles-'))
  tempDirs.push(dir)
  mkdirSync(join(dir, 'assets'), { recursive: true })
  writeFileSync(join(dir, 'index.html'), html)
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, 'assets', name), content)
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length) rmSync(tempDirs.pop(), { recursive: true, force: true })
})

describe('gzipSize', () => {
  it('returns the gzip-compressed byte length', () => {
    const buffer = Buffer.from('stitch-tracker '.repeat(100))
    expect(gzipSize(buffer)).toBe(gzipSync(buffer).length)
    expect(gzipSize(buffer)).toBeLessThan(buffer.length)
  })
})

describe('extractInitialAssets', () => {
  it('collects only /assets/ script and stylesheet references from index.html', () => {
    const html = `
      <html>
        <head>
          <link rel="stylesheet" href="/assets/index-abc.css">
          <link rel="icon" href="/favicon.svg">
          <script type="module" crossorigin src="/assets/index-def.js"></script>
        </head>
      </html>`

    expect([...extractInitialAssets(html)].sort()).toEqual([
      'index-abc.css',
      'index-def.js',
    ])
  })

  it('ignores data and absolute external URLs', () => {
    const html = `<link rel="stylesheet" href="https://cdn.example/x.css">
      <script src="data:text/javascript;base64,AAAA"></script>`
    expect(extractInitialAssets(html).size).toBe(0)
  })
})

describe('loadAssets', () => {
  it('reads assets from dist/assets with raw and gzip sizes', () => {
    const dir = makeDist({
      html: '<script src="/assets/index-entry.js"></script>',
      files: {
        'index-entry.js': 'console.log("entry")',
        'lazy-drawer.js': 'export const drawer = true',
      },
    })

    const assets = loadAssets(dir)
    expect(assets.map((asset) => asset.name).sort()).toEqual([
      'index-entry.js',
      'lazy-drawer.js',
    ])
    for (const asset of assets) {
      expect(asset.raw).toBeGreaterThan(0)
      expect(asset.gzip).toBeGreaterThan(0)
    }
  })

  it('returns an empty list when dist/assets does not exist', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docket-bundles-empty-'))
    tempDirs.push(dir)
    expect(loadAssets(dir)).toEqual([])
  })
})

describe('classifyAssets', () => {
  it('splits initial JS/CSS from lazy JS/CSS chunks', () => {
    const assets = [
      { name: 'index-entry.js', raw: 10, gzip: 8 },
      { name: 'index-entry.css', raw: 10, gzip: 5 },
      { name: 'DetailDrawer-abc.js', raw: 10, gzip: 6 },
      { name: 'lazy-abc.css', raw: 10, gzip: 2 },
      { name: 'favicon.svg', raw: 10, gzip: 9 },
    ]

    const groups = classifyAssets(assets, new Set(['index-entry.js', 'index-entry.css']))

    expect(groups.initialJs.map((asset) => asset.name)).toEqual(['index-entry.js'])
    expect(groups.initialCss.map((asset) => asset.name)).toEqual(['index-entry.css'])
    expect(groups.lazyChunks.map((asset) => asset.name).sort()).toEqual([
      'DetailDrawer-abc.js',
      'lazy-abc.css',
    ])
  })
})

describe('evaluateBudgets', () => {
  const groups = (overrides = {}) => ({
    initialJs: overrides.initialJs ?? [{ name: 'index.js', gzip: 200 * 1024 }],
    initialCss: overrides.initialCss ?? [{ name: 'index.css', gzip: 30 * 1024 }],
    lazyChunks: overrides.lazyChunks ?? [{ name: 'drawer.js', gzip: 100 * 1024 }],
  })

  it('passes when every measured size is within budget', () => {
    const result = evaluateBudgets(groups())
    expect(result.initialJs).toBe(200 * 1024)
    expect(result.initialCss).toBe(30 * 1024)
    expect(result.breaches).toEqual([])
    expect(result.ok).toBe(true)
  })

  it('fails when initial JS exceeds 250 KB', () => {
    const result = evaluateBudgets(groups({ initialJs: [{ name: 'index.js', gzip: 250 * 1024 + 1 }] }))
    expect(result.ok).toBe(false)
    expect(result.breaches).toEqual([
      expect.objectContaining({ kind: 'initial-js', measured: 250 * 1024 + 1 }),
    ])
  })

  it('fails when initial CSS exceeds 40 KB', () => {
    const result = evaluateBudgets(groups({ initialCss: [{ name: 'index.css', gzip: 40 * 1024 + 1 }] }))
    expect(result.ok).toBe(false)
    expect(result.breaches).toEqual([
      expect.objectContaining({ kind: 'initial-css', measured: 40 * 1024 + 1 }),
    ])
  })

  it('fails when any lazy chunk exceeds 150 KB', () => {
    const result = evaluateBudgets(
      groups({
        lazyChunks: [
          { name: 'drawer.js', gzip: 100 * 1024 },
          { name: 'archive.js', gzip: 150 * 1024 + 1 },
        ],
      })
    )
    expect(result.ok).toBe(false)
    expect(result.breaches).toEqual([
      expect.objectContaining({ kind: 'lazy-chunk', name: 'archive.js', measured: 150 * 1024 + 1 }),
    ])
  })

  it('uses the approved 250 / 40 / 150 KB gzip budgets', () => {
    expect(BUDGETS).toEqual({
      initialJs: 250 * 1024,
      initialCss: 40 * 1024,
      lazyChunk: 150 * 1024,
    })
  })
})

describe('formatReport', () => {
  it('prints a table with the measured sizes and budget status', () => {
    const assets = [
      { name: 'index-entry.js', raw: 400 * 1024, gzip: 200 * 1024 },
      { name: 'index-entry.css', raw: 50 * 1024, gzip: 30 * 1024 },
      { name: 'drawer.js', raw: 200 * 1024, gzip: 100 * 1024 },
    ]
    const groups = classifyAssets(assets, new Set(['index-entry.js', 'index-entry.css']))
    const result = evaluateBudgets(groups)
    const report = formatReport(result, groups)

    expect(report).toContain('initial JS')
    expect(report).toContain('200.0 KB')
    expect(report).toContain('250.0 KB')
    expect(report).toContain('drawer.js')
    expect(report).toContain('PASS')
  })
})
