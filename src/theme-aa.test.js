import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
const lightBlock = css.split("[data-theme='light'] {")[1] ?? ''

describe('R-019 light AA overrides', () => {
  it('maps alpha-muted stone text utilities to solid stone in light', () => {
    for (const shade of ['35', '50', '60', '70', '75', '80']) {
      expect(css).toContain(`[data-theme='light'] .text-stone\\/${shade}`)
    }
    expect(lightBlock).toContain('--c-stone: 74 74 74')
  })

  it('maps alpha terracotta/sage text utilities to solid colors in light', () => {
    expect(css).toContain("[data-theme='light'] .text-terracotta\\/90")
    expect(css).toContain("[data-theme='light'] .text-terracotta\\/80")
    expect(css).toContain("[data-theme='light'] .text-sage\\/85")
  })

  it('darkens light terracotta for AA on tinted badge backgrounds', () => {
    // solid #7a5200 on bg-terracotta/15 clears 4.5:1; #8f6200 measured 4.41 (axe R-019)
    expect(lightBlock).toContain('--c-terracotta: 122 82 0')
  })

  it('keeps the dark palette verbatim (dark must stay unchanged)', () => {
    expect(css).toContain('--c-terracotta: 232 152 94')
    expect(css).toContain('--c-stone: 154 149 142')
    expect(css).toContain('--c-sage: 94 186 138')
  })
})

function tokenFrom(block, name) {
  const match = block.match(new RegExp(`--c-${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`))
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

describe('O-12B light drawer-header edit actions', () => {
  const drawerSrc = readFileSync(resolve(process.cwd(), 'src/components/DetailDrawer.jsx'), 'utf8')
  const bandMuted = tokenFrom(lightBlock, 'band-muted')
  const bandText = tokenFrom(lightBlock, 'band-text')
  const carbon = tokenFrom(lightBlock, 'carbon')
  const charcoal = tokenFrom(lightBlock, 'charcoal')
  // The drawer header is a `bg-carbon/95` band over the drawer charcoal shell.
  const headerBg = over(carbon, 0.95, charcoal)

  it('uses a band-aware token for the header edit Cancel button', () => {
    const match = drawerSrc.match(/const bandGhostBtn =\s*'([^']*)'/)
    expect(match).not.toBeNull()
    expect(match[1]).toContain('text-bandMuted')
    expect(match[1]).not.toMatch(/\btext-stone\b/)
  })

  it('keeps the header edit Save button on band tokens', () => {
    const match = drawerSrc.match(/const primaryBandBtn =\s*'([^']*)'/)
    expect(match).not.toBeNull()
    expect(match[1]).toContain('bg-bandText')
    expect(match[1]).toContain('text-carbon')
  })

  it('passes AA for header Cancel (band-muted) on the light carbon band', () => {
    expect(contrast(bandMuted, headerBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('passes AA for header Save (carbon on band-text) in light', () => {
    expect(contrast(carbon, bandText)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Customer profile action links — light contrast guard', () => {
  it('does not alpha-mute action-link hover text (axe R-019/O-10B2)', () => {
    for (const file of ['src/components/DetailDrawer.jsx', 'src/components/CustomerSections.jsx']) {
      const src = readFileSync(resolve(process.cwd(), file), 'utf8')
      expect(src).not.toMatch(/hover:text-terracotta\/\d+/)
    }
  })
})

describe('O-13B light drawer-header media action', () => {
  const drawerSrc = readFileSync(resolve(process.cwd(), 'src/components/DetailDrawer.jsx'), 'utf8')
  const bandProgress = tokenFrom(lightBlock, 'band-progress')
  const bandText = tokenFrom(lightBlock, 'band-text')
  const carbon = tokenFrom(lightBlock, 'carbon')
  const charcoal = tokenFrom(lightBlock, 'charcoal')
  // The drawer header is a `bg-carbon/95` band over the drawer charcoal shell,
  // identical to the O-12B/R-020 header buttons.
  const headerBg = over(carbon, 0.95, charcoal)

  it('defines a band-aware action token for the header Edit button', () => {
    const match = drawerSrc.match(/const bandActionBtn =\s*'([^']*)'/)
    expect(match).not.toBeNull()
    expect(match[1]).toContain('text-bandProgress')
    expect(match[1]).not.toMatch(/\btext-terracotta\b/)
  })

  it('uses the band-aware token for the header Edit action', () => {
    // The Edit button lives in the sticky carbon header, not the light body.
    expect(drawerSrc).toMatch(/onClick=\{startEdit\} className=\{bandActionBtn\}/)
  })

  it('passes AA for header Edit (band-progress) on the light carbon band', () => {
    // axe light measured #7a5200 on #1b1a1e = 2.5:1 before the fix.
    expect(contrast(bandProgress, headerBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps header Edit on light band-text when hovered', () => {
    expect(contrast(bandText, headerBg)).toBeGreaterThanOrEqual(4.5)
  })
})
