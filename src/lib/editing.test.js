import { describe, expect, it } from 'vitest'
import {
  assignPositions,
  detachOrderPatch,
  moveOrder,
  reorderedPositions,
  validateEdit,
} from './editing'

describe('validateEdit', () => {
  const base = {
    customer: 'Meera Kapoor',
    batchDeadline: '2026-12-20',
    orders: [{ title: 'Blouse' }],
  }

  it('returns null when customer, deadline, and at least one title are present', () => {
    expect(validateEdit(base)).toBeNull()
  })

  it('names a missing customer first', () => {
    expect(validateEdit({ ...base, customer: '   ' })).toBe('Customer name is required.')
  })

  it('names a missing batch deadline', () => {
    expect(validateEdit({ ...base, batchDeadline: '' })).toBe('Consignment deadline is required.')
    expect(validateEdit({ ...base, batchDeadline: '   ' })).toBe('Consignment deadline is required.')
  })

  it('requires at least one non-empty garment title', () => {
    expect(validateEdit({ ...base, orders: [] })).toBe('At least one garment title is required.')
    expect(validateEdit({ ...base, orders: [{ title: '  ' }, { title: '' }] })).toBe(
      'At least one garment title is required.'
    )
    expect(validateEdit({ ...base, orders: undefined })).toBe('At least one garment title is required.')
  })

  it('accepts blank rows alongside a valid title', () => {
    expect(validateEdit({ ...base, orders: [{ title: ' ' }, { title: 'Kurta' }] })).toBeNull()
  })

  it('returns the first missing field when several are missing', () => {
    expect(validateEdit({ customer: '', batchDeadline: '', orders: [] })).toBe('Customer name is required.')
    expect(validateEdit({ customer: 'Meera', batchDeadline: '', orders: [] })).toBe(
      'Consignment deadline is required.'
    )
  })
})

describe('assignPositions', () => {
  it('rewrites to gap-free 0..n-1 in current order without mutating the input', () => {
    const orders = [
      { id: 'a', position: 7 },
      { id: 'b', position: 2 },
      { id: 'c' },
    ]

    const result = assignPositions(orders)

    expect(result.map((o) => o.id)).toEqual(['a', 'b', 'c'])
    expect(result.map((o) => o.position)).toEqual([0, 1, 2])
    expect(orders[0].position).toBe(7)
  })

  it('returns an empty list for no orders', () => {
    expect(assignPositions()).toEqual([])
    expect(assignPositions([])).toEqual([])
  })
})

describe('moveOrder', () => {
  const orders = [
    { id: 'a', position: 0 },
    { id: 'b', position: 1 },
    { id: 'c', position: 2 },
  ]

  it('moves an order up and reassigns gap-free positions', () => {
    const result = moveOrder(orders, 'b', 'up')

    expect(result.map((o) => o.id)).toEqual(['b', 'a', 'c'])
    expect(result.map((o) => o.position)).toEqual([0, 1, 2])
  })

  it('moves an order down and reassigns gap-free positions', () => {
    const result = moveOrder(orders, 'b', 'down')

    expect(result.map((o) => o.id)).toEqual(['a', 'c', 'b'])
    expect(result.map((o) => o.position)).toEqual([0, 1, 2])
  })

  it('is a no-op at the edges but still gap-free', () => {
    expect(moveOrder(orders, 'a', 'up').map((o) => o.id)).toEqual(['a', 'b', 'c'])
    expect(moveOrder(orders, 'c', 'down').map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })

  it('is a no-op for an unknown id', () => {
    expect(moveOrder(orders, 'nope', 'up').map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })

  it('does not mutate the input order', () => {
    moveOrder(orders, 'a', 'down')
    expect(orders.map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('reorderedPositions', () => {
  it('maps ordered ids to gap-free positions', () => {
    expect(reorderedPositions(['c', 'a', 'b'])).toEqual([
      { id: 'c', position: 0 },
      { id: 'a', position: 1 },
      { id: 'b', position: 2 },
    ])
  })

  it('drops duplicates and empty ids so positions stay unique', () => {
    expect(reorderedPositions(['a', 'a', null, 'b'])).toEqual([
      { id: 'a', position: 0 },
      { id: 'b', position: 1 },
    ])
  })

  it('returns an empty list for no ids', () => {
    expect(reorderedPositions()).toEqual([])
    expect(reorderedPositions([])).toEqual([])
  })
})

describe('detachOrderPatch', () => {
  it('clears the consignment relation (detach, never delete)', () => {
    expect(detachOrderPatch()).toEqual({ consignment: null })
  })
})
