import { describe, it, expect } from 'vitest'
import { diffDays, formatShortDate, getCountdownMeta, todayIso } from './dates'

describe('diffDays', () => {
  it('returns 0 for the same day', () => {
    expect(diffDays('2026-12-05', '2026-12-05')).toBe(0)
  })

  it('returns positive for future targets', () => {
    expect(diffDays('2026-12-08', '2026-12-05')).toBe(3)
  })

  it('returns negative for past targets', () => {
    expect(diffDays('2026-12-02', '2026-12-05')).toBe(-3)
  })

  it('handles month boundaries', () => {
    expect(diffDays('2027-01-01', '2026-12-31')).toBe(1)
  })
})

describe('formatShortDate', () => {
  it('formats as "Dec 05"', () => {
    expect(formatShortDate('2026-12-05')).toBe('Dec 05')
  })
})

describe('getCountdownMeta', () => {
  it('flags overdue days in crimson', () => {
    const m = getCountdownMeta('2026-12-02', '2026-12-05')
    expect(m).toMatchObject({ label: '3d overdue', tone: 'crimson', days: -3 })
  })

  it('flags today in crimson', () => {
    const m = getCountdownMeta('2026-12-05', '2026-12-05')
    expect(m).toMatchObject({ label: 'Due today', tone: 'crimson', days: 0 })
  })

  it('flags tomorrow in terracotta', () => {
    const m = getCountdownMeta('2026-12-06', '2026-12-05')
    expect(m).toMatchObject({ label: 'Due tomorrow', tone: 'terracotta', days: 1 })
  })

  it('flags two days out in terracotta', () => {
    const m = getCountdownMeta('2026-12-07', '2026-12-05')
    expect(m).toMatchObject({ label: '2d left', tone: 'terracotta', days: 2 })
  })

  it('flags far deadlines in stone', () => {
    const m = getCountdownMeta('2026-12-20', '2026-12-05')
    expect(m).toMatchObject({ label: '15d left', tone: 'stone', days: 15 })
  })
})

describe('todayIso', () => {
  it('returns today as yyyy-mm-dd', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('PocketBase datetime strings (R-015)', () => {
  it('parses full ISO datetimes returned by PocketBase', () => {
    expect(diffDays('2026-12-02 00:00:00.000Z', '2026-12-05')).toBe(-3)
    expect(formatShortDate('2026-12-02 00:00:00.000Z')).toBe('Dec 02')
    const m = getCountdownMeta('2026-12-07 00:00:00.000Z', '2026-12-05')
    expect(m).toMatchObject({ label: '2d left', tone: 'terracotta', days: 2 })
  })
})
