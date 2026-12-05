import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pwa = vi.hoisted(() => ({
  onSWUpdate: vi.fn(),
  applySWUpdate: vi.fn(),
}))

vi.mock(import('./lib/pwa'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    onSWUpdate: pwa.onSWUpdate,
    applySWUpdate: pwa.applySWUpdate,
  }
})

import App from './App'

describe('App PWA update state', () => {
  beforeEach(() => {
    pwa.onSWUpdate.mockReset()
    pwa.applySWUpdate.mockReset()
    pwa.applySWUpdate.mockResolvedValue(true)
  })

  it('shows an update toast with a Reload action that applies the waiting worker', async () => {
    const user = userEvent.setup()
    let handler = null
    pwa.onSWUpdate.mockImplementation((fn) => {
      handler = fn
      return () => {}
    })

    render(<App />)

    expect(handler).toBeTypeOf('function')

    const worker = { postMessage: vi.fn() }
    act(() => handler(worker))

    expect(screen.getByText('A new version of Docket is ready.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reload' }))

    expect(pwa.applySWUpdate).toHaveBeenCalledWith(worker)
  })
})
