import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'

beforeEach(() => {
  localStorage.clear()
})

function select() {
  return screen.getByLabelText('Sort consignments')
}

function rowOrder() {
  const wrap = screen.getByTestId('swimlane-rows')
  return [...wrap.querySelectorAll('[data-swimlane-id]')].map((el) =>
    el.getAttribute('data-swimlane-id')
  )
}

describe('Board sort control (R-040)', () => {
  it('defaults to Newest first and keeps the fixture demo order', () => {
    render(<App />)

    expect(select()).toHaveValue('newest')
    expect(rowOrder()).toEqual(['AT-101', 'AT-102', 'AT-103', 'AT-104'])
    expect(localStorage.getItem('docket.boardSort')).toBe('newest')
  })

  it('re-sorts by customer A–Z without refetching', () => {
    render(<App />)
    fireEvent.change(select(), { target: { value: 'customer' } })

    expect(rowOrder()).toEqual(['AT-103', 'AT-104', 'AT-101', 'AT-102'])
  })

  it('re-sorts by due date first (overdue first, ready last)', () => {
    render(<App />)
    fireEvent.change(select(), { target: { value: 'due-date' } })

    expect(rowOrder()).toEqual(['AT-101', 'AT-102', 'AT-104', 'AT-103'])
  })

  it('persists the choice and restores it on the next mount', () => {
    const { unmount } = render(<App />)
    fireEvent.change(select(), { target: { value: 'customer' } })
    expect(localStorage.getItem('docket.boardSort')).toBe('customer')

    unmount()
    render(<App />)

    expect(select()).toHaveValue('customer')
    expect(rowOrder()).toEqual(['AT-103', 'AT-104', 'AT-101', 'AT-102'])
  })

  it('keeps the status filters working under each sort', () => {
    render(<App />)

    fireEvent.change(select(), { target: { value: 'customer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
    expect(rowOrder()).toEqual(['AT-101'])

    fireEvent.change(select(), { target: { value: 'newest' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ready for Pickup' }))
    expect(rowOrder()).toEqual(['AT-103'])
  })
})
