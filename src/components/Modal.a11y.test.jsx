import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'

beforeEach(() => {
  localStorage.clear()
})

describe('modal dialog semantics + focus management (R-018)', () => {
  it('exposes role=dialog, aria-modal, and a labelled heading', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))

    const dialog = await screen.findByRole('dialog', { name: 'New Bespoke Consignment' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByTestId('create-modal')).toBeInTheDocument()
  })

  it('moves initial focus into the dialog', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Customer Name *'))
    })
  })

  it('wraps Tab inside the dialog (focus trap)', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    const dialog = await screen.findByRole('dialog', { name: 'New Bespoke Consignment' })

    const focusables = [...dialog.querySelectorAll('button, input, select')].filter(
      (el) => !el.disabled && !el.hidden
    )
    expect(focusables.length).toBeGreaterThan(1)
    const first = focusables[0]
    const last = focusables[focusables.length - 1]

    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('closes on Escape and restores focus to the trigger', async () => {
    render(<App />)
    const trigger = screen.getByRole('button', { name: '+ New Consignment' })
    trigger.focus()
    fireEvent.click(trigger)
    await screen.findByTestId('create-modal')

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('create-modal')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(trigger)
  })

  it('gives the order modal dialog semantics too', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Order' }))
    expect(await screen.findByRole('dialog', { name: 'New Garment Order' })).toHaveAttribute('aria-modal', 'true')
  })
})
