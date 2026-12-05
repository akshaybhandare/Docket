import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

function openWithShortcut(modifier = 'metaKey') {
  fireEvent.keyDown(window, { key: 'k', [modifier]: true })
}

async function typeAndSettle(query) {
  const input = await screen.findByRole('combobox', { name: 'Search' })
  fireEvent.change(input, { target: { value: query } })
  await waitFor(
    () =>
      expect(
        within(screen.getByRole('dialog', { name: 'Search' })).getByRole('status')
      ).not.toHaveTextContent('16 results in 3 groups'),
    { timeout: 2000 }
  )
  return input
}

describe('search shortcut + header affordance (S3)', () => {
  it('opens with the header affordance and restores focus to the trigger on Escape', async () => {
    const user = userEvent.setup()
    render(<App />)

    const trigger = screen.getByTestId('search-trigger')
    await user.click(trigger)

    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Search' })).toHaveFocus()

    await user.keyboard('{Escape}')

    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('toggles with both Meta+K and Ctrl+K, ignores key repeat, and prevents the browser default', async () => {
    render(<App />)

    const event = new KeyboardEvent('keydown', { key: 'k', metaKey: true, cancelable: true })
    await act(async () => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument()

    // Holding the shortcut must not flicker the palette open/closed.
    fireEvent.keyDown(window, { key: 'k', metaKey: true, repeat: true })
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument()

    openWithShortcut('ctrlKey')
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('works while a text input is focused', async () => {
    render(<App />)
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    expect(input).toHaveFocus()

    await act(async () => {
      openWithShortcut()
    })

    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    input.remove()
  })

  it('debounces input processing by 200 ms', async () => {
    vi.useFakeTimers()
    render(<App />)
    await act(async () => {
      openWithShortcut()
    })

    const input = screen.getByRole('combobox', { name: 'Search' })
    const status = within(screen.getByRole('dialog', { name: 'Search' })).getByRole('status')
    expect(status).toHaveTextContent('16 results in 3 groups')

    fireEvent.change(input, { target: { value: 'zari' } })
    expect(status).toHaveTextContent('16 results in 3 groups')

    act(() => {
      vi.advanceTimersByTime(199)
    })
    expect(status).toHaveTextContent('16 results in 3 groups')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(status).toHaveTextContent('1 result in 1 group')
  })
})

describe('search deep-links (S3)', () => {
  it('opens the latest consignment drawer for a customer result', async () => {
    render(<App />)
    openWithShortcut()

    const input = await typeAndSettle('Rhea Malhotra')
    fireEvent.keyDown(input, { key: 'Enter' })

    const drawer = await screen.findByTestId('detail-drawer')
    expect(await within(drawer).findByText('#AT-102')).toBeInTheDocument()
    expect(within(drawer).getByText('Rhea Malhotra')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('opens the drawer for an active consignment result', async () => {
    render(<App />)
    openWithShortcut()

    const input = await typeAndSettle('AT-101')
    fireEvent.keyDown(input, { key: 'Enter' })

    const drawer = await screen.findByTestId('detail-drawer')
    expect(await within(drawer).findByText('#AT-101')).toBeInTheDocument()
    expect(within(drawer).getByText('Meera Kapoor')).toBeInTheDocument()
  })

  it('opens the parent drawer and temporarily highlights the garment row', async () => {
    render(<App />)
    openWithShortcut()

    const input = await typeAndSettle('Zari Silk Blouse')
    fireEvent.keyDown(input, { key: 'Enter' })

    const order = await screen.findByTestId('drawer-order-o-201')
    expect(order).toHaveClass('drawer-card--highlight')

    await waitFor(
      () => expect(screen.getByTestId('drawer-order-o-201')).not.toHaveClass('drawer-card--highlight'),
      { timeout: 3500 }
    )
  })

  it('clears the garment highlight when the drawer closes', async () => {
    const user = userEvent.setup()
    render(<App />)
    openWithShortcut()

    const input = await typeAndSettle('Zari Silk Blouse')
    fireEvent.keyDown(input, { key: 'Enter' })

    const drawer = await screen.findByTestId('detail-drawer')
    expect(await screen.findByTestId('drawer-order-o-201')).toHaveClass('drawer-card--highlight')

    await user.click(within(drawer).getByRole('button', { name: 'Close drawer' }))

    await waitFor(() => expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument())
  })
})

describe('search keyboard coexistence (S3)', () => {
  it('Escape closes the palette without closing an open drawer', async () => {
    const user = userEvent.setup()
    render(<App />)

    const row = screen.getByTestId('row-AT-101')
    await user.click(within(row).getByRole('button', { name: /Open details for Meera Kapoor/i }))
    await screen.findByTestId('detail-drawer')

    openWithShortcut()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
    expect(screen.getByTestId('detail-drawer')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument())
  })
})
