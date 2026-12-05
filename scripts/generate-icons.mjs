// Dev-only icon generator — NOT part of the app build or runtime.
//
// Renders public/favicon.svg (the approved stages mark) at the manifest sizes:
//   public/icons/docket-192.png
//   public/icons/docket-512.png
//   public/icons/docket-512-maskable.png  (same art; manifest purpose "any maskable")
//   public/icons/docket-180.png           (apple-touch-icon)
//
// Playwright is tooling only (not a package.json dependency). If it is not
// installed locally, use the cached npx copy:
//   npx --yes playwright@1.65.2 install chromium-headless-shell
//   node scripts/generate-icons.mjs
//
// Override discovery with PLAYWRIGHT_MODULE (path to playwright/index.js) and
// PLAYWRIGHT_CHROMIUM_EXECUTABLE (path to chrome-headless-shell) if needed.

import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public', 'icons')
const SVG = readFileSync(join(ROOT, 'public', 'favicon.svg'), 'utf8')

const TARGETS = [
  { file: 'docket-192.png', size: 192 },
  { file: 'docket-512.png', size: 512 },
  { file: 'docket-512-maskable.png', size: 512 },
  { file: 'docket-180.png', size: 180 },
]

function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  }

  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
  ].filter(Boolean)

  const suffixes = [
    'chrome-headless-shell-mac-arm64/chrome-headless-shell',
    'chrome-headless-shell-mac-x64/chrome-headless-shell',
    'chrome-headless-shell-linux64/chrome-headless-shell',
    'chrome-headless-shell-win64/chrome-headless-shell.exe',
  ]

  for (const root of roots) {
    if (!existsSync(root)) continue
    for (const entry of readdirSync(root)) {
      if (!entry.startsWith('chromium_headless_shell-')) continue
      for (const suffix of suffixes) {
        const candidate = join(root, entry, suffix)
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return null
}

function normalizePlaywright(mod) {
  if (mod?.chromium) return mod
  if (mod?.default?.chromium) return mod.default
  return mod
}

async function loadPlaywright() {
  try {
    return normalizePlaywright(await import('playwright'))
  } catch {
    // fall through to an explicit module path
  }

  const candidates = []
  if (process.env.PLAYWRIGHT_MODULE) candidates.push(process.env.PLAYWRIGHT_MODULE)
  const npxRoot = join(homedir(), '.npm', '_npx')
  if (existsSync(npxRoot)) {
    for (const entry of readdirSync(npxRoot)) {
      candidates.push(join(npxRoot, entry, 'node_modules', 'playwright', 'index.js'))
    }
  }

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return normalizePlaywright(await import(pathToFileURL(candidate).href))
    }
  }

  throw new Error(
    'Playwright not found. Run `npx --yes playwright@1.65.2 install chromium-headless-shell`, ' +
      'or set PLAYWRIGHT_MODULE to playwright/index.js.'
  )
}

const executablePath = findChromium()
if (!executablePath) {
  throw new Error(
    'chrome-headless-shell not found. Run `npx --yes playwright@1.65.2 install chromium-headless-shell` ' +
      'or set PLAYWRIGHT_CHROMIUM_EXECUTABLE.'
  )
}

const { chromium } = await loadPlaywright()
const browser = await chromium.launch({ headless: true, executablePath })
mkdirSync(OUT_DIR, { recursive: true })

const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body { margin: 0; padding: 0; overflow: hidden; background: #0c0c0f; }
      svg { display: block; width: 100vw; height: 100vh; }
    </style>
  </head>
  <body>${SVG}</body>
</html>`

try {
  for (const { file, size } of TARGETS) {
    const context = await browser.newContext({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()
    await page.setContent(html, { waitUntil: 'load' })
    const output = join(OUT_DIR, file)
    await page.screenshot({ path: output, type: 'png' })
    await context.close()
    console.log(`wrote public/icons/${file} (${size}x${size})`)
  }
} finally {
  await browser.close()
}
