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

describe('Customer profile action links — light contrast guard', () => {
  it('does not alpha-mute action-link hover text (axe R-019/O-10B2)', () => {
    for (const file of ['src/components/DetailDrawer.jsx', 'src/components/CustomerSections.jsx']) {
      const src = readFileSync(resolve(process.cwd(), file), 'utf8')
      expect(src).not.toMatch(/hover:text-terracotta\/\d+/)
    }
  })
})
