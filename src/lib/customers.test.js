import { describe, expect, it } from 'vitest'
import { keysFor, matchCustomer, normalizeName, normalizePhone, snapshotProfile } from './customers'

describe('normalizePhone', () => {
  it('keeps digits only', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('919876543210')
    expect(normalizePhone('(020) 7123 4567')).toBe('02071234567')
  })

  it('returns an empty key for missing values', () => {
    expect(normalizePhone(undefined)).toBe('')
    expect(normalizePhone(null)).toBe('')
    expect(normalizePhone('')).toBe('')
  })
})

describe('normalizeName', () => {
  it('trims, lowercases, and collapses whitespace', () => {
    expect(normalizeName('  Meera \t  Kapoor \n ')).toBe('meera kapoor')
    expect(normalizeName('RHEA   MALHOTRA')).toBe('rhea malhotra')
  })

  it('returns an empty key for missing values', () => {
    expect(normalizeName(undefined)).toBe('')
    expect(normalizeName(null)).toBe('')
    expect(normalizeName('   ')).toBe('')
  })
})

describe('keysFor', () => {
  it('returns both indexed keys', () => {
    expect(keysFor({ name: ' Meera  Kapoor ', phone: '+91 98765 43210' })).toEqual({
      nameKey: 'meera kapoor',
      phoneKey: '919876543210',
    })
  })

  it('returns empty keys when nothing is provided', () => {
    expect(keysFor({})).toEqual({ nameKey: '', phoneKey: '' })
  })
})

describe('matchCustomer', () => {
  const meeraWork = {
    id: 'c1',
    name: 'Meera Kapoor',
    phone: '+91 98765 43210',
    phoneKey: '919876543210',
    nameKey: 'meera kapoor',
    profileText: 'Bust 36',
  }
  const meeraHome = {
    id: 'c2',
    name: 'Meera Kapoor',
    phone: '+91 90000 00000',
    phoneKey: '919000000000',
    nameKey: 'meera kapoor',
    profileText: 'Bust 40',
  }
  const rhea = {
    id: 'c3',
    name: 'Rhea Malhotra',
    phone: '',
    phoneKey: '',
    nameKey: 'rhea malhotra',
    profileText: '',
  }
  const customers = [meeraWork, meeraHome, rhea]

  it('matches by phone before a colliding name', () => {
    const result = matchCustomer(customers, { name: 'Meera Kapoor', phone: '+91 90000 00000' })
    expect(result.status).toBe('phone')
    expect(result.customer).toBe(meeraHome)
    expect(result.matches).toEqual([meeraHome])
  })

  it('falls back to a unique name match when the phone is unknown', () => {
    const result = matchCustomer(customers, { name: '  rhea   malhotra ', phone: '555 0100' })
    expect(result.status).toBe('name')
    expect(result.customer).toBe(rhea)
    expect(result.matches).toEqual([rhea])
  })

  it('returns ambiguous for a name collision with different phones', () => {
    const result = matchCustomer(customers, { name: 'Meera Kapoor' })
    expect(result.status).toBe('ambiguous')
    expect(result.customer).toBeUndefined()
    expect(result.matches).toEqual([meeraWork, meeraHome])
  })

  it('returns ambiguous when the phone key itself matches multiple customers', () => {
    const duplicatePhone = { ...rhea, id: 'c4', phone: '+91 90000 00000', phoneKey: '919000000000' }
    const result = matchCustomer([...customers, duplicatePhone], { phone: '+91 90000 00000' })
    expect(result.status).toBe('ambiguous')
    expect(result.matches).toHaveLength(2)
  })

  it('returns none when nothing matches', () => {
    const result = matchCustomer(customers, { name: 'Nobody Here', phone: '555 9999' })
    expect(result.status).toBe('none')
    expect(result.customer).toBeUndefined()
    expect(result.matches).toEqual([])
  })

  it('returns none for an empty query', () => {
    expect(matchCustomer(customers, {})).toEqual({ status: 'none', customer: undefined, matches: [] })
  })

  it('derives keys from raw fields when stored keys are absent', () => {
    const raw = { id: 'c5', name: 'Asha Rao', phone: '+91 91234 56789' }
    const byPhone = matchCustomer([raw], { name: 'Asha Rao', phone: '+91 91234 56789' })
    expect(byPhone.status).toBe('phone')
    expect(byPhone.customer).toBe(raw)

    const byName = matchCustomer([raw], { name: '  ASHA   rao ' })
    expect(byName.status).toBe('name')
    expect(byName.customer).toBe(raw)
  })
})

describe('snapshotProfile', () => {
  it('copies profileText verbatim (trimming happens on save, not snapshot)', () => {
    expect(snapshotProfile({ profileText: '  Bust 36\nWaist 30  ' })).toBe('  Bust 36\nWaist 30  ')
  })

  it('returns empty text for a missing customer or profile', () => {
    expect(snapshotProfile(undefined)).toBe('')
    expect(snapshotProfile({})).toBe('')
  })
})
