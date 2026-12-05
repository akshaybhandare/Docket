import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InstallButton } from './InstallButton'

function beforeInstallPrompt({ userChoice = Promise.resolve({ outcome: 'accepted' }) } = {}) {
  const event = new Event('beforeinstallprompt')
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = userChoice
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('InstallButton', () => {
  it('renders nothing until beforeinstallprompt fires', () => {
    render(<InstallButton />)
    expect(screen.queryByRole('button', { name: /install docket/i })).not.toBeInTheDocument()
  })

  it('renders after beforeinstallprompt and opens the native prompt on click', async () => {
    const user = userEvent.setup()
    render(<InstallButton />)

    const event = beforeInstallPrompt()

    const button = screen.getByRole('button', { name: 'Install Docket' })
    expect(button).toHaveAttribute('data-testid', 'install-button')

    await user.click(button)

    expect(event.prompt).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Install Docket' })).not.toBeInTheDocument()
    )
  })

  it('hides after the native prompt is dismissed', async () => {
    const user = userEvent.setup()
    render(<InstallButton />)

    beforeInstallPrompt({ userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    await user.click(screen.getByRole('button', { name: 'Install Docket' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Install Docket' })).not.toBeInTheDocument()
    )
  })

  it('hides after appinstalled', () => {
    render(<InstallButton />)
    beforeInstallPrompt()
    expect(screen.getByRole('button', { name: 'Install Docket' })).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })

    expect(screen.queryByRole('button', { name: 'Install Docket' })).not.toBeInTheDocument()
  })
})
