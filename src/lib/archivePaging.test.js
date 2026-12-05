import { describe, expect, it } from 'vitest'
import {
  ARCHIVE_PAGE_SIZE,
  appendUniqueRows,
  applyArchiveRealtime,
  normalizeArchivePage,
  paginateArchiveList,
} from './archivePaging'

function rows(count, prefix = 'AT') {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${String(index + 1).padStart(3, '0')}`,
    customer: `Customer ${index + 1}`,
    archived: true,
  }))
}

describe('paginateArchiveList (fixtures paging)', () => {
  it('slices the session archived list by page and reports the full total', () => {
    const list = rows(120)

    const first = paginateArchiveList(list, { page: 1, perPage: 50 })
    expect(first.items).toHaveLength(50)
    expect(first.items[0].id).toBe('AT-001')
    expect(first.total).toBe(120)
    expect(first.page).toBe(1)
    expect(first.perPage).toBe(50)

    const third = paginateArchiveList(list, { page: 3, perPage: 50 })
    expect(third.items).toHaveLength(20)
    expect(third.items[0].id).toBe('AT-101')
    expect(third.total).toBe(120)
  })

  it('defaults to the 50-row page size and clamps invalid pages to 1', () => {
    expect(ARCHIVE_PAGE_SIZE).toBe(50)
    const result = paginateArchiveList(rows(3), { page: 0, perPage: 0 })
    expect(result.items).toHaveLength(3)
    expect(result.page).toBe(1)
    expect(result.perPage).toBe(50)
  })

  it('returns an empty page for out-of-range pages without losing the total', () => {
    expect(paginateArchiveList(rows(2), { page: 4, perPage: 50 })).toMatchObject({
      items: [],
      total: 2,
    })
  })
})

describe('normalizeArchivePage', () => {
  it('normalizes the paged API shape', () => {
    expect(
      normalizeArchivePage(
        { items: rows(2), total: 87, page: 2, perPage: 50 },
        { page: 1 }
      )
    ).toMatchObject({ total: 87, page: 2, perPage: 50 })
  })

  it('keeps backwards compatibility with a plain array loader', () => {
    const result = normalizeArchivePage(rows(3), { page: 2, perPage: 2 })
    expect(result.items).toHaveLength(3)
    expect(result.total).toBe(3)
    expect(result.page).toBe(2)
  })

  it('tolerates a missing result', () => {
    expect(normalizeArchivePage(null, { page: 3 })).toMatchObject({
      items: [],
      total: 0,
      page: 3,
    })
  })
})

describe('appendUniqueRows', () => {
  it('appends only unseen ids so overlapping pages never duplicate rows', () => {
    const existing = [{ id: 'a' }, { id: 'b' }]
    const next = appendUniqueRows(existing, [{ id: 'b' }, { id: 'c' }])
    expect(next.map((row) => row.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('applyArchiveRealtime', () => {
  const state = {
    rows: [
      { id: 'AT-1', customer: 'Meera', archived: true, orders: [{ id: 'o1' }] },
      { id: 'AT-2', customer: 'Rhea', archived: true, orders: [] },
    ],
    total: 2,
  }

  it('updates a loaded archived row while preserving its orders', () => {
    const next = applyArchiveRealtime(state, {
      action: 'update',
      consignment: { id: 'AT-1', customer: 'Meera Kapoor', archived: true, orders: [] },
    })

    expect(next.rows[0]).toMatchObject({ customer: 'Meera Kapoor', orders: [{ id: 'o1' }] })
    expect(next.total).toBe(2)
  })

  it('removes a restored row and decrements the total', () => {
    const next = applyArchiveRealtime(state, {
      action: 'update',
      consignment: { id: 'AT-2', customer: 'Rhea', archived: false, orders: [] },
    })

    expect(next.rows.map((row) => row.id)).toEqual(['AT-1'])
    expect(next.total).toBe(1)
  })

  it('adds a newly archived row for update and create events', () => {
    const archived = { id: 'AT-3', customer: 'Devika', archived: true, orders: [] }

    const updated = applyArchiveRealtime(state, { action: 'update', consignment: archived })
    expect(updated.rows[0].id).toBe('AT-3')
    expect(updated.total).toBe(2)

    const created = applyArchiveRealtime(state, { action: 'create', consignment: archived })
    expect(created.rows[0].id).toBe('AT-3')
    expect(created.total).toBe(3)
  })

  it('removes a deleted row', () => {
    const next = applyArchiveRealtime(state, {
      action: 'delete',
      consignment: { id: 'AT-2' },
    })

    expect(next.rows.map((row) => row.id)).toEqual(['AT-1'])
    expect(next.total).toBe(1)
  })

  it('ignores events without a consignment id', () => {
    expect(applyArchiveRealtime(state, { action: 'update' })).toEqual(state)
  })
})
