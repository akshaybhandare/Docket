import { describe, it, expect } from 'vitest'
import { getConsignmentStats, filterAndSort, getKpiSummary } from './stats'

const TODAY = '2026-12-05'

const consignment = (overrides = {}) => ({
  id: 'c1',
  customer: 'Meera',
  deadline: '2026-12-15',
  archived: false,
  orders: [
    { id: 'o1', title: 'Blouse', status: 'YET_TO_START' },
    { id: 'o2', title: 'Lehenga', status: 'IN_PROGRESS' },
    { id: 'o3', title: 'Kurta', status: 'FINISHED' },
  ],
  ...overrides,
})

describe('getConsignmentStats', () => {
  it('counts statuses', () => {
    const s = getConsignmentStats(consignment(), TODAY)
    expect(s).toMatchObject({ total: 3, finished: 1, inProgress: 1, yetToStart: 1 })
  })

  it('marks ready only when every order is finished', () => {
    const allDone = consignment({
      orders: [{ id: 'o1', status: 'FINISHED' }, { id: 'o2', status: 'FINISHED' }],
    })
    expect(getConsignmentStats(allDone, TODAY).isReady).toBe(true)
  })

  it('never marks an empty consignment ready', () => {
    expect(getConsignmentStats(consignment({ orders: [] }), TODAY).isReady).toBe(false)
  })

  it('is overdue when the consignment deadline has passed and work remains', () => {
    const s = getConsignmentStats(consignment({ deadline: '2026-12-01' }), TODAY)
    expect(s.isOverdue).toBe(true)
    expect(s.isDueSoon).toBe(false)
  })

  it('is not overdue when finished despite a past deadline', () => {
    const done = consignment({
      deadline: '2026-12-01',
      orders: [{ id: 'o1', status: 'FINISHED' }],
    })
    const s = getConsignmentStats(done, TODAY)
    expect(s.isReady).toBe(true)
    expect(s.isOverdue).toBe(false)
  })

  it('is overdue when an unfinished order has its own past deadline', () => {
    const c = consignment({
      deadline: '2026-12-20',
      orders: [{ id: 'o1', status: 'IN_PROGRESS', deadline: '2026-12-04' }],
    })
    expect(getConsignmentStats(c, TODAY).isOverdue).toBe(true)
  })

  it('falls back to the consignment deadline when the order has none', () => {
    const c = consignment({
      deadline: '2026-12-01',
      orders: [{ id: 'o1', status: 'YET_TO_START' }],
    })
    expect(getConsignmentStats(c, TODAY).isOverdue).toBe(true)
  })

  it('is due soon within two days without being overdue', () => {
    const s = getConsignmentStats(consignment({ deadline: '2026-12-07' }), TODAY)
    expect(s.isDueSoon).toBe(true)
    expect(s.isOverdue).toBe(false)
  })

  it('is due soon when an unfinished order is due within two days', () => {
    const c = consignment({
      deadline: '2026-12-20',
      orders: [{ id: 'o1', status: 'IN_PROGRESS', deadline: '2026-12-06' }],
    })
    expect(getConsignmentStats(c, TODAY).isDueSoon).toBe(true)
  })

  it('ignores finished orders when judging due soon', () => {
    const c = consignment({
      deadline: '2026-12-20',
      orders: [{ id: 'o1', status: 'FINISHED', deadline: '2026-12-04' }],
    })
    const s = getConsignmentStats(c, TODAY)
    expect(s.isDueSoon).toBe(false)
    expect(s.isOverdue).toBe(false)
  })
})

describe('filterAndSort', () => {
  const overdue = consignment({ id: 'over', deadline: '2026-12-01' })
  const soon = consignment({ id: 'soon', deadline: '2026-12-07' })
  const ready = consignment({
    id: 'ready',
    deadline: '2026-12-10',
    orders: [{ id: 'o1', status: 'FINISHED' }],
  })
  const later = consignment({ id: 'later', deadline: '2026-12-20' })
  const archived = consignment({ id: 'arch', archived: true })

  it('excludes archived consignments', () => {
    const out = filterAndSort([archived, later], 'all', TODAY)
    expect(out.map((c) => c.id)).toEqual(['later'])
  })

  it('sorts overdue first by earliest deadline and ready last when filter is all', () => {
    const out = filterAndSort([later, ready, soon, overdue], 'all', TODAY)
    expect(out.map((c) => c.id)).toEqual(['over', 'soon', 'later', 'ready'])
  })

  it('filters due soon to include overdue', () => {
    const out = filterAndSort([overdue, soon, ready, later], 'due_soon', TODAY)
    expect(out.map((c) => c.id)).toEqual(['over', 'soon'])
  })

  it('filters overdue only', () => {
    const out = filterAndSort([overdue, soon, later], 'overdue', TODAY)
    expect(out.map((c) => c.id)).toEqual(['over'])
  })

  it('filters ready only', () => {
    const out = filterAndSort([overdue, ready, later], 'ready', TODAY)
    expect(out.map((c) => c.id)).toEqual(['ready'])
  })

  it('does not force ready to the bottom when a filter is active', () => {
    const out = filterAndSort([ready, soon], 'ready', TODAY)
    expect(out.map((c) => c.id)).toEqual(['ready'])
  })
})

describe('getKpiSummary', () => {
  it('summarizes active consignments into the four KPIs', () => {
    const consignments = [
      consignment({
        id: 'a',
        deadline: '2026-12-06',
        orders: [
          { id: 'o1', status: 'IN_PROGRESS' },
          { id: 'o2', status: 'FINISHED' },
        ],
      }),
      consignment({
        id: 'b',
        deadline: '2026-12-01',
        orders: [{ id: 'o3', status: 'YET_TO_START' }],
      }),
      consignment({
        id: 'c',
        deadline: '2026-12-10',
        orders: [{ id: 'o4', status: 'FINISHED' }],
      }),
      consignment({ id: 'd', archived: true, orders: [{ id: 'o5', status: 'IN_PROGRESS' }] }),
    ]
    const k = getKpiSummary(consignments, TODAY)
    expect(k).toEqual({
      activeCount: 3,
      inProgressPieces: 1,
      due48hPieces: 2,
      readyConsignments: 1,
    })
  })

  it('counts finished orders as never due within 48h', () => {
    const c = consignment({
      deadline: '2026-12-04',
      orders: [{ id: 'o1', status: 'FINISHED', deadline: '2026-12-04' }],
    })
    expect(getKpiSummary([c], TODAY).due48hPieces).toBe(0)
  })
})
