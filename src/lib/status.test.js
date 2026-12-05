import { describe, it, expect } from 'vitest'
import { STATUSES, isValidStatus, stepStatus } from './status'

describe('status', () => {
  it('exposes the three board statuses in workflow order', () => {
    expect(STATUSES).toEqual(['YET_TO_START', 'IN_PROGRESS', 'FINISHED'])
  })

  it('validates status strings', () => {
    expect(isValidStatus('FINISHED')).toBe(true)
    expect(isValidStatus('BOGUS')).toBe(false)
    expect(isValidStatus(undefined)).toBe(false)
  })

  it('steps forward and backward through the workflow', () => {
    expect(stepStatus('YET_TO_START', 1)).toBe('IN_PROGRESS')
    expect(stepStatus('IN_PROGRESS', 1)).toBe('FINISHED')
    expect(stepStatus('FINISHED', 1)).toBeNull()
    expect(stepStatus('IN_PROGRESS', -1)).toBe('YET_TO_START')
    expect(stepStatus('YET_TO_START', -1)).toBeNull()
  })
})
