import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_BRAND, loadBrand, saveBrand } from './brand'

beforeEach(() => {
  localStorage.clear()
})

describe('brand', () => {
  it('defaults to DOCKET', () => {
    expect(DEFAULT_BRAND).toBe('DOCKET')
  })

  it('loads DOCKET when no wordmark is stored', () => {
    expect(loadBrand()).toBe('DOCKET')
  })

  it('persists the wordmark under docket.brandName', () => {
    saveBrand('STUDIO NINE')

    expect(localStorage.getItem('docket.brandName')).toBe('STUDIO NINE')
    expect(localStorage.getItem('missfits.brandName')).toBeNull()
    expect(loadBrand()).toBe('STUDIO NINE')
  })

  it('intentionally ignores the old missfits.brandName key', () => {
    localStorage.setItem('missfits.brandName', 'MISSFITS BOUTIQUE')

    expect(loadBrand()).toBe('DOCKET')
  })
})
