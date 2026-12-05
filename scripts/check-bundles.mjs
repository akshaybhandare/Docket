#!/usr/bin/env node
// Enforces the approved perf budgets in spec/SPEC-perf.md:
//   initial JS ≤ 250 KB gzip · initial CSS ≤ 40 KB gzip · each lazy chunk ≤ 150 KB gzip.
//
// Initial assets are the JS/CSS referenced by dist/index.html. Everything else
// in dist/assets is a lazy chunk. Run after `npm run build`:
//   npm run check:budgets
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'

export const BUDGETS = {
  initialJs: 250 * 1024,
  initialCss: 40 * 1024,
  lazyChunk: 150 * 1024,
}

const ASSET_EXTENSIONS = /\.(?:js|css)$/i

export function gzipSize(buffer) {
  return gzipSync(buffer).length
}

// Vite writes the entry JS and CSS into index.html. Pull out only same-origin
// /assets/ references; favicons, manifests, and external URLs are not bundles.
export function extractInitialAssets(html) {
  const names = new Set()
  const reference = /(?:src|href)\s*=\s*["']([^"']+)["']/gi
  let match
  while ((match = reference.exec(html))) {
    const url = match[1]
    const asset = url.match(/(?:^|\/)assets\/([^"'?#]+)/)
    if (asset) names.add(basename(asset[1]))
  }
  return names
}

export function loadAssets(distDir) {
  const assetsDir = join(distDir, 'assets')
  if (!existsSync(assetsDir)) return []

  return readdirSync(assetsDir)
    .filter((name) => statSync(join(assetsDir, name)).isFile())
    .sort()
    .map((name) => {
      const buffer = readFileSync(join(assetsDir, name))
      return { name, raw: buffer.length, gzip: gzipSize(buffer) }
    })
}

export function classifyAssets(assets, initialNames) {
  const initial = []
  const lazy = []
  const other = []

  for (const asset of assets) {
    if (!ASSET_EXTENSIONS.test(asset.name)) {
      other.push(asset)
    } else if (initialNames.has(asset.name)) {
      initial.push(asset)
    } else {
      lazy.push(asset)
    }
  }

  return {
    initialJs: initial.filter((asset) => /\.js$/i.test(asset.name)),
    initialCss: initial.filter((asset) => /\.css$/i.test(asset.name)),
    lazyChunks: lazy,
    other,
  }
}

export function evaluateBudgets(groups, budgets = BUDGETS) {
  const sum = (assets) => assets.reduce((total, asset) => total + asset.gzip, 0)
  const initialJs = sum(groups.initialJs)
  const initialCss = sum(groups.initialCss)
  const breaches = []

  if (initialJs > budgets.initialJs) {
    breaches.push({ kind: 'initial-js', measured: initialJs, budget: budgets.initialJs })
  }
  if (initialCss > budgets.initialCss) {
    breaches.push({ kind: 'initial-css', measured: initialCss, budget: budgets.initialCss })
  }
  for (const chunk of groups.lazyChunks) {
    if (chunk.gzip > budgets.lazyChunk) {
      breaches.push({
        kind: 'lazy-chunk',
        name: chunk.name,
        measured: chunk.gzip,
        budget: budgets.lazyChunk,
      })
    }
  }

  return {
    initialJs,
    initialCss,
    lazyChunks: groups.lazyChunks.length,
    breaches,
    ok: breaches.length === 0,
  }
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

function row(label, measured, budget) {
  const status = measured <= budget ? 'PASS' : 'FAIL'
  return `${label.padEnd(28)} ${kb(measured).padStart(10)} / ${kb(budget).padStart(10)}  ${status}`
}

export function formatReport(result, groups) {
  const lines = [
    'Docket bundle budgets (gzip)',
    '─'.repeat(62),
    row('initial JS', result.initialJs, BUDGETS.initialJs),
    row('initial CSS', result.initialCss, BUDGETS.initialCss),
  ]

  if (groups.lazyChunks.length === 0) {
    lines.push(`${'lazy chunks'.padEnd(28)} ${'none'.padStart(10)} / ${kb(BUDGETS.lazyChunk).padStart(10)}  PASS`)
  } else {
    for (const chunk of [...groups.lazyChunks].sort((a, b) => b.gzip - a.gzip)) {
      lines.push(row(`lazy ${chunk.name}`, chunk.gzip, BUDGETS.lazyChunk))
    }
  }

  lines.push('─'.repeat(62))
  if (result.ok) {
    lines.push(`PASS — initial JS ${kb(result.initialJs)}, initial CSS ${kb(result.initialCss)}, ${result.lazyChunks} lazy chunk(s) within budget.`)
  } else {
    lines.push('FAIL — budget breach:')
    for (const breach of result.breaches) {
      const label = breach.name ? `${breach.kind} (${breach.name})` : breach.kind
      lines.push(`  ${label}: ${kb(breach.measured)} > ${kb(breach.budget)}`)
    }
  }
  return lines.join('\n')
}

export function checkBundles(distDir = 'dist') {
  const indexPath = join(distDir, 'index.html')
  if (!existsSync(indexPath)) {
    throw new Error(`Missing ${indexPath}. Run "npm run build" before checking budgets.`)
  }
  const assets = loadAssets(distDir)
  if (assets.length === 0) {
    throw new Error(`No assets found in ${join(distDir, 'assets')}. Run "npm run build" first.`)
  }

  const initialNames = extractInitialAssets(readFileSync(indexPath, 'utf8'))
  const entryJs = assets.filter(
    (asset) => /\.js$/i.test(asset.name) && initialNames.has(asset.name)
  )
  if (entryJs.length === 0) {
    throw new Error('Could not find the entry JS referenced by dist/index.html.')
  }

  const groups = classifyAssets(assets, initialNames)
  const result = evaluateBudgets(groups)
  return { groups, result }
}

function main() {
  try {
    const { groups, result } = checkBundles('dist')
    console.log(formatReport(result, groups))
    if (!result.ok) process.exitCode = 1
  } catch (error) {
    console.error(`check:budgets — ${error.message}`)
    process.exitCode = 1
  }
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) main()
