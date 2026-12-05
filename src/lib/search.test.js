import { describe, expect, it, vi } from 'vitest'
import {
  matchTokens,
  normalizeForSearch,
  resolveArchivedConsignment,
  resolveTarget,
  searchAll,
} from './search'

const CUSTOMERS = [
  {
    id: 'c1',
    name: 'Rhea Malhotra',
    phone: '98765 43210',
    updated: '2026-12-01T09:00:00.000Z',
    created: '2026-11-01T09:00:00.000Z',
  },
  {
    id: 'c2',
    name: 'Meera Kapoor',
    phone: '91234 56789',
    updated: '2026-12-04T09:00:00.000Z',
    created: '2026-11-02T09:00:00.000Z',
  },
]

const CONSIGNMENTS = [
  {
    id: 'AT-101',
    customer: 'Rhea Malhotra',
    customerRecord: 'c1',
    archived: false,
    updated: '2026-12-03T09:00:00.000Z',
    created: '2026-11-20T09:00:00.000Z',
    profileText: 'prefers zari and gold work',
    consignmentText: 'gold border on sleeves',
    orders: [
      {
        id: 'o1',
        title: 'Zari Silk Blouse',
        note: 'deep V neckline',
        photoCaptions: ['gold zari border'],
        updated: '2026-12-03T09:00:00.000Z',
        created: '2026-11-20T09:00:00.000Z',
      },
    ],
  },
  {
    id: 'AT-090',
    customer: 'Rhea Malhotra',
    customerRecord: 'c1',
    archived: true,
    archivedAt: '2026-11-10T09:00:00.000Z',
    updated: '2026-11-10T09:00:00.000Z',
    created: '2026-10-01T09:00:00.000Z',
    profileText: '',
    consignmentText: 'zari repair finished',
    orders: [],
  },
  {
    id: 'AT-102',
    customer: 'Meera Kapoor',
    customerRecord: 'c2',
    archived: false,
    updated: '2026-12-05T09:00:00.000Z',
    created: '2026-11-25T09:00:00.000Z',
    profileText: '',
    consignmentText: 'mint lining',
    orders: [
      {
        id: 'o2',
        title: 'Anarkali Suit',
        note: 'mint lining',
        photoMeta: { 'a.jpg': 'mint dupatta with zari' },
        updated: '2026-12-05T09:00:00.000Z',
        created: '2026-11-25T09:00:00.000Z',
      },
    ],
  },
]

function group(result, id) {
  return result.groups.find((g) => g.id === id)
}

function highlighted(item, field) {
  return (item.highlight[field] ?? []).map((range) => item[field].slice(range.start, range.end).toLowerCase())
}

describe('normalizeForSearch', () => {
  it('lowercases, collapses whitespace, and trims', () => {
    expect(normalizeForSearch('  Rhea   MALHOTRA  ')).toBe('rhea malhotra')
  })

  it('treats nullish input as empty text', () => {
    expect(normalizeForSearch(null)).toBe('')
    expect(normalizeForSearch(undefined)).toBe('')
  })
})

describe('matchTokens', () => {
  it('matches every token with AND semantics and returns highlight ranges', () => {
    const result = matchTokens('Zari Silk Blouse', 'silk blouse')
    expect(result).not.toBeNull()
    expect(result.ranges).toHaveLength(2)
    expect(highlighted({ primary: 'Zari Silk Blouse', highlight: { primary: result.ranges } }, 'primary')).toEqual([
      'silk',
      'blouse',
    ])
  })

  it('is case-insensitive and tolerant of extra whitespace', () => {
    expect(matchTokens('Anarkali Suit', '  ANARKALI   suit ')).not.toBeNull()
  })

  it('returns null when any token is missing', () => {
    expect(matchTokens('Zari Silk Blouse', 'zari dupatta')).toBeNull()
  })

  it('returns no ranges for an empty query', () => {
    expect(matchTokens('anything', '   ')).toEqual({ ranges: [] })
  })
})

describe('searchAll — customers', () => {
  it('matches a customer by name and resolves the latest consignment drawer', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'rhea' })
    const customers = group(result, 'customers')

    expect(customers.items).toHaveLength(1)
    expect(customers.items[0]).toMatchObject({
      id: 'c1',
      groupId: 'customers',
      primary: 'Rhea Malhotra',
      consignmentId: 'AT-101',
    })
    expect(customers.items[0].target).toEqual({
      kind: 'consignment',
      consignmentId: 'AT-101',
      customer: { id: 'c1', name: 'Rhea Malhotra', phone: '98765 43210' },
    })
    expect(highlighted(customers.items[0], 'primary')).toContain('rhea')
  })

  it('matches a customer by phone, including normalized digits', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: '98765 43210' })
    const customers = group(result, 'customers')

    expect(customers.items.map((item) => item.id)).toEqual(['c1'])
    expect(highlighted(customers.items[0], 'secondary')).toContain('98765')
  })

  it('sends a customer with no consignments to the create modal with a prefill', () => {
    const result = searchAll({
      customers: [{ id: 'c9', name: 'New Person', phone: '90000 00000' }],
      consignments: [],
      query: 'new',
    })

    expect(group(result, 'customers').items[0].target).toEqual({
      kind: 'create-customer',
      customer: { id: 'c9', name: 'New Person', phone: '90000 00000' },
    })
  })
})

describe('searchAll — consignments', () => {
  it('matches code, customer, profile text, and consignment text', () => {
    for (const query of ['AT-101', 'rhea', 'gold work', 'gold border']) {
      const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query })
      expect(group(result, 'consignments').items.map((item) => item.id)).toContain('AT-101')
    }
  })

  it('includes archived consignments with an archived marker and active-first ordering', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'zari' })
    const consignments = group(result, 'consignments')
    const active = consignments.items.find((item) => item.id === 'AT-101')
    const archived = consignments.items.find((item) => item.id === 'AT-090')

    expect(consignments.items.map((item) => item.id)).toEqual(['AT-101', 'AT-090'])
    expect(active.archived).toBeUndefined()
    expect(archived).toMatchObject({ archived: true, consignmentId: 'AT-090' })
    expect(archived.target).toEqual({ kind: 'archive-detail', consignmentId: 'AT-090' })
  })

  it('can exclude archived consignments when asked', () => {
    const result = searchAll({
      customers: CUSTOMERS,
      consignments: CONSIGNMENTS,
      query: 'zari',
      archivedIncluded: false,
    })

    expect(group(result, 'consignments').items.map((item) => item.id)).not.toContain('AT-090')
  })

  it('highlights the matched code in the secondary line', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'AT-101' })
    const item = group(result, 'consignments').items[0]

    expect(item.secondary).toBe('#AT-101')
    expect(highlighted(item, 'secondary')).toContain('at-101')
  })
})

describe('searchAll — garments', () => {
  it('matches garment title, note, and photo captions to the parent consignment', () => {
    const byTitle = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'blouse' })
    const titleItem = group(byTitle, 'garments').items[0]
    expect(titleItem).toMatchObject({
      orderId: 'o1',
      consignmentId: 'AT-101',
      label: 'Zari Silk Blouse',
      groupId: 'garments',
    })
    expect(titleItem.target).toEqual({ kind: 'garment', consignmentId: 'AT-101', orderId: 'o1' })

    const byNote = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'deep v' })
    expect(group(byNote, 'garments').items.map((item) => item.orderId)).toEqual(['o1'])

    const byCaption = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'gold zari' })
    expect(group(byCaption, 'garments').items.map((item) => item.orderId)).toEqual(['o1'])
    expect(highlighted(group(byCaption, 'garments').items[0], 'secondary')).toContain('gold')
  })

  it('reads captions from a photoMeta map', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: 'dupatta' })
    expect(group(result, 'garments').items.map((item) => item.orderId)).toEqual(['o2'])
  })
})

describe('searchAll — caps, totals, and default listing', () => {
  it('caps each group at 8 while keeping the full list for Show all', () => {
    const many = Array.from({ length: 10 }, (_, index) => ({
      id: `AT-${300 + index}`,
      customer: 'Rhea Malhotra',
      customerRecord: 'c1',
      archived: false,
      updated: `2026-12-${String(index + 1).padStart(2, '0')}T09:00:00.000Z`,
      created: '2026-11-01T09:00:00.000Z',
      orders: [],
    }))

    const result = searchAll({ customers: [], consignments: many, query: 'rhea' })
    const consignments = group(result, 'consignments')

    expect(consignments.items).toHaveLength(8)
    expect(consignments.allItems).toHaveLength(10)
    expect(consignments.total).toBe(10)
    expect(result.total).toBe(10)
  })

  it('empty query returns a default listing ordered active first, then by recency', () => {
    const result = searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query: '   ' })

    expect(group(result, 'customers').items.map((item) => item.id)).toEqual(['c2', 'c1'])
    expect(group(result, 'consignments').items.map((item) => item.id)).toEqual(['AT-102', 'AT-101', 'AT-090'])
    expect(group(result, 'garments').items.map((item) => item.orderId)).toEqual(['o2', 'o1'])

    const allItems = result.groups.flatMap((entry) => entry.items)
    expect(allItems.every((item) => item.highlight.primary.length === 0)).toBe(true)
  })
})

describe('resolveTarget', () => {
  it('prefers the archive detail for archived consignments', () => {
    expect(resolveTarget({ groupId: 'consignments', id: 'AT-090', consignmentId: 'AT-090', archived: true })).toEqual({
      kind: 'archive-detail',
      consignmentId: 'AT-090',
    })
  })

  it('resolves garments to the parent consignment plus order id', () => {
    expect(
      resolveTarget({ groupId: 'garments', consignmentId: 'AT-101', orderId: 'o1', archived: true })
    ).toEqual({ kind: 'garment', consignmentId: 'AT-101', orderId: 'o1' })
  })
})

describe('resolveArchivedConsignment (T3 page-aware deep-links)', () => {
  const loaded = [{ id: 'AT-101', customer: 'Loaded' }]

  it('uses a loaded archive page without fetching', async () => {
    const fetchById = vi.fn()
    const result = await resolveArchivedConsignment('AT-101', loaded, fetchById)

    expect(result).toBe(loaded[0])
    expect(fetchById).not.toHaveBeenCalled()
  })

  it('fetches an archived target that is not on the loaded pages', async () => {
    const detail = { id: 'AT-999', customer: 'Older' }
    const fetchById = vi.fn(async () => detail)

    const result = await resolveArchivedConsignment('AT-999', loaded, fetchById)

    expect(fetchById).toHaveBeenCalledWith('AT-999')
    expect(result).toBe(detail)
  })

  it('returns null without a fetcher or id', async () => {
    expect(await resolveArchivedConsignment('AT-999', loaded)).toBeNull()
    expect(await resolveArchivedConsignment(null, loaded, vi.fn())).toBeNull()
  })
})
