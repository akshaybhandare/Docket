import { describe, it, expect } from 'vitest'
import { canUsePocketBase } from './pocketbase'

describe('pocketbase adapter', () => {
  it('exposes a boolean connection flag', () => {
    expect(typeof canUsePocketBase()).toBe('boolean')
  })
})
