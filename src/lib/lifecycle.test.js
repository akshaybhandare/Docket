import { describe, expect, it } from 'vitest'
import { archivePatch, canArchive, nextReadyAt, restorePatch } from './lifecycle'

const NOW = '2026-12-05T10:00:00.000Z'
const EXISTING = '2026-12-01T09:00:00.000Z'

describe('canArchive', () => {
  it('allows archiving a ready, active consignment', () => {
    expect(canArchive({ isReady: true, archived: false })).toBe(true)
  })

  it('rejects a consignment that is not ready', () => {
    expect(canArchive({ isReady: false, archived: false })).toBe(false)
  })

  it('rejects a consignment that is already archived', () => {
    expect(canArchive({ isReady: true, archived: true })).toBe(false)
  })

  it('rejects when both flags are false/undefined', () => {
    expect(canArchive({ isReady: false, archived: true })).toBe(false)
    expect(canArchive({})).toBe(false)
    expect(canArchive()).toBe(false)
  })
})

describe('nextReadyAt', () => {
  it('sets now when the consignment becomes ready and no timestamp exists', () => {
    expect(nextReadyAt({ isReady: true, total: 2 }, null, NOW)).toBe(NOW)
    expect(nextReadyAt({ isReady: true, total: 1 }, '', NOW)).toBe(NOW)
  })

  it('preserves the existing timestamp while still ready', () => {
    expect(nextReadyAt({ isReady: true, total: 2 }, EXISTING, NOW)).toBe(EXISTING)
  })

  it('clears the timestamp when the consignment is no longer ready', () => {
    expect(nextReadyAt({ isReady: false, total: 2 }, EXISTING, NOW)).toBeNull()
  })

  it('treats zero orders as not ready even when isReady is true', () => {
    expect(nextReadyAt({ isReady: true, total: 0 }, EXISTING, NOW)).toBeNull()
    expect(nextReadyAt({ isReady: true, total: 0 }, null, NOW)).toBeNull()
  })
})

describe('archivePatch', () => {
  it('sets archived true and records the archive time', () => {
    expect(archivePatch(NOW)).toEqual({ archived: true, archived_at: NOW })
  })
})

describe('restorePatch', () => {
  it('clears archived and its timestamp, keeping order statuses untouched', () => {
    expect(restorePatch()).toEqual({ archived: false, archived_at: null })
  })
})
