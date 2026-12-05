import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8')
const css = read('src/index.css')
const drawer = read('src/components/DetailDrawer.jsx')
const pill = read('src/components/StatusPill.jsx')

const rootBlock = css.slice(0, css.indexOf("[data-theme='light']"))

function token(name) {
  const match = rootBlock.match(new RegExp(`--c-${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`))
  if (!match) throw new Error(`missing token --c-${name}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function luminance([r, g, b]) {
  const channel = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function over(fg, alpha, bg) {
  return fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)))
}

const stone = token('stone')
const bandMuted = token('band-muted')
const slateMuted = token('slate-muted')
const carbon = token('carbon')
const charcoal = token('charcoal')
const elevated = token('elevated')

// Composited backgrounds axe measured in the dark drawer (R-020).
const headerBg = over(carbon, 0.95, charcoal)
const cardBg = over(elevated, 0.95, charcoal)
const pillBg = over(slateMuted, 0.15, cardBg)

describe('R-020 dark drawer contrast', () => {
  it('passes AA on the drawer header id with solid band-muted', () => {
    expect(contrast(bandMuted, headerBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('passes AA on the YET_TO_START pill with solid stone text', () => {
    expect(contrast(stone, pillBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('passes AA on the order meta with solid stone text', () => {
    expect(contrast(stone, cardBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('does not alpha-mute the drawer header id in dark', () => {
    const line = drawer.split('\n').find((l) => l.includes('tracking-[0.16em]'))
    expect(line).toContain('text-bandMuted')
    expect(line).not.toContain('/75')
  })

  it('uses solid stone for the YET_TO_START pill in dark', () => {
    const line = pill.split('\n').find((l) => l.includes('YET_TO_START'))
    expect(line).toContain('text-stone')
    expect(line).not.toContain('text-slateMuted')
  })

  it('does not alpha-mute the drawer order meta in dark', () => {
    const line = drawer.split('\n').find((l) => l.includes('mt-2 mb-0 text-[11px] font-mono'))
    expect(line).toContain('text-stone')
    expect(line).not.toContain('text-stone/70')
  })
})
