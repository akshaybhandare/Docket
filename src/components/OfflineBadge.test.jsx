import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OfflineBadge } from './OfflineBadge'

function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value })
}

afterEach(() => {
  setOnLine(true)
})

describe('OfflineBadge', () => {
  it('renders a non-blocking status badge while offline and hides on reconnect', () => {
    setOnLine(false)
    render(<OfflineBadge />)

    const badge = screen.getByRole('status')
    expect(badge).toHaveTextContent('Offline — showing last loaded data')
    expect(badge).toHaveAttribute('data-testid', 'offline-badge')

    act(() => {
      setOnLine(true)
      window.dispatchEvent(new Event('online'))
    })

    expect(screen.queryByTestId('offline-badge')).not.toBeInTheDocument()
  })

  it('appears when the connection drops and disappears when it returns', () => {
    setOnLine(true)
    render(<OfflineBadge />)
    expect(screen.queryByTestId('offline-badge')).not.toBeInTheDocument()

    act(() => {
      setOnLine(false)
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByTestId('offline-badge')).toBeInTheDocument()

    act(() => {
      setOnLine(true)
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByTestId('offline-badge')).not.toBeInTheDocument()
  })
})
