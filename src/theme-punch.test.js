import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8')
const css = read('src/index.css')
const lightBlock = css.split("[data-theme='light'] {")[1] ?? ''

describe('Light-theme punch (O-5)', () => {
  it('keeps ink-first hierarchy tokens in light', () => {
    expect(lightBlock).toContain('--c-ivory: 0 0 0')
    expect(lightBlock).toContain('--c-stone: 74 74 74')
    expect(lightBlock).toContain('--c-elevated: 255 255 255')
    expect(lightBlock).toContain('--c-amber: 240 168 0')
  })

  it('anchors a carbon KPI band with the TE band text', () => {
    expect(lightBlock).toContain('--c-carbon: 15 14 18')
    expect(lightBlock).toContain('--c-band-text: 246 248 247')
    expect(css).toContain("[data-theme='light'] .kpi-strip {")
    expect(css).toContain("[data-theme='light'] .kpi-strip .kpi-value {")
    expect(css).toContain('font-size: 40px')
    expect(css).toContain('font-weight: 300')
  })

  it('uses deliberate hairlines and ink structural rules', () => {
    expect(css).toContain("[data-theme='light'] .hairline {\n  border-color: #d8d8d8;")
    expect(css).toContain("[data-theme='light'] .stitch-divider {")
    expect(css).toContain('border-bottom: 1px solid #000000')
    expect(css).toContain("[data-theme='light'] .board-head {")
    expect(css).toContain("[data-theme='light'] .lane {")
  })

  it('marks primary actions, alerts, and state badges for solid light styling', () => {
    expect(css).toContain("[data-theme='light'] .btn-primary {")
    expect(css).toContain('background-color: #000000')
    expect(css).toContain("[data-theme='light'] .btn-primary:hover {")
    expect(css).toContain("[data-theme='light'] .badge-due {")
    expect(css).toContain("[data-theme='light'] .badge-overdue {")
    expect(css).toContain("[data-theme='light'] .badge-ready {")
    expect(css).toContain("[data-theme='light'] .alert-amber {")
  })

  it('wires the punch classes into the components', () => {
    expect(read('src/components/KpiStrip.jsx')).toMatch(/kpi-strip/)
    expect(read('src/components/KpiStrip.jsx')).toMatch(/kpi-cell/)
    expect(read('src/components/KpiStrip.jsx')).toMatch(/kpi-value/)
    expect(read('src/components/Board.jsx')).toMatch(/board-head/)
    expect(read('src/components/Board.jsx')).toMatch(/badge-due/)
    expect(read('src/components/ConsignmentRow.jsx')).toMatch(/\blane\b/)
    expect(read('src/components/OrderCard.jsx')).toMatch(/badge-due/)
    expect(read('src/App.jsx')).toMatch(/btn-primary/)
  })

  it('does not soften small labels below 400 in light', () => {
    expect(css).toContain("[data-theme='light'] .text-xs,")
    expect(css).toContain('font-weight: 400')
  })

  it('keeps a visible ink focus ring on light inputs', () => {
    expect(css).toContain("[data-theme='light'] input:focus-visible,")
    expect(css).toContain("[data-theme='light'] select:focus-visible,")
    expect(css).toContain('outline: 2px solid #000000')
  })

  it('leaves the dark palette verbatim', () => {
    expect(css).toContain('--c-stone: 154 149 142')
    expect(css).toContain('--c-terracotta: 232 152 94')
    expect(css).toContain('--c-sage: 94 186 138')
    expect(css).toContain('--c-band-text: 245 241 235')
  })
})
