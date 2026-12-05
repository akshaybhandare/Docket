import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrderCard } from './OrderCard'

const consignment = { id: 'AT-900', customer: 'Meera Kapoor', deadline: '2026-12-19' }

function makeOrder(overrides = {}) {
  return {
    id: 'o-900',
    title: 'Zari Silk Blouse',
    note: 'Deep V neckline',
    status: 'IN_PROGRESS',
    deadline: null,
    photos: [],
    ...overrides,
  }
}

function renderCard(orderOverrides = {}, props = {}) {
  const onStep = vi.fn()
  const view = render(
    <OrderCard
      order={makeOrder(orderOverrides)}
      consignment={consignment}
      onStep={onStep}
      dragging={false}
      onDragStart={vi.fn()}
      onDragEnd={vi.fn()}
      {...props}
    />
  )
  return { onStep, ...view }
}

describe('OrderCard touch status arrows (R1)', () => {
  it('exposes status-aware back/next arrows and calls onStep with the order', () => {
    const { onStep } = renderCard({ status: 'IN_PROGRESS' })

    const back = screen.getByRole('button', {
      name: 'Move Zari Silk Blouse back to Yet to Start',
    })
    const next = screen.getByRole('button', {
      name: 'Move Zari Silk Blouse to Finished',
    })

    fireEvent.click(back)
    expect(onStep).toHaveBeenCalledWith(expect.objectContaining({ id: 'o-900' }), -1)

    fireEvent.click(next)
    expect(onStep).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'o-900' }), 1)
  })

  it('disables the back arrow at the first status and the next arrow at the last', () => {
    const first = renderCard({ status: 'YET_TO_START' })
    expect(
      screen.getByRole('button', { name: 'Move Zari Silk Blouse back' })
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Move Zari Silk Blouse to In Progress' })
    ).toBeEnabled()
    first.unmount()

    renderCard({ status: 'FINISHED' })
    expect(
      screen.getByRole('button', { name: 'Move Zari Silk Blouse back to In Progress' })
    ).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Move Zari Silk Blouse forward' })
    ).toBeDisabled()
  })

  it('keeps arrow activation from bubbling to the row click-to-open handler', () => {
    const onRowClick = vi.fn()
    const onStep = vi.fn()
    render(
      <div onClick={onRowClick}>
        <OrderCard
          order={makeOrder({ status: 'IN_PROGRESS' })}
          consignment={consignment}
          onStep={onStep}
          dragging={false}
          onDragStart={vi.fn()}
          onDragEnd={vi.fn()}
        />
      </div>
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Move Zari Silk Blouse to Finished' })
    )

    expect(onStep).toHaveBeenCalled()
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('marks the touch controls phone-only, non-draggable, and 44px tall', () => {
    renderCard({ status: 'IN_PROGRESS' })

    const next = screen.getByRole('button', {
      name: 'Move Zari Silk Blouse to Finished',
    })
    const touchBar = next.parentElement

    expect(touchBar.className).toContain('md:hidden')
    expect(next).toHaveAttribute('draggable', 'false')
    expect(next.className).toContain('min-h-11')
  })
})
