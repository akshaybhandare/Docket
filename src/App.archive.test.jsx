import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'

beforeEach(() => {
  localStorage.clear()
})

describe('archive screen wiring (L6)', () => {
  it('toggles between board and archive and restores an archived consignment', async () => {
    const user = userEvent.setup()
    render(<App />)

    const viewSwitch = screen.getByTestId('view-switch')

    // Archive the ready fixture from the board.
    const readyRow = screen.getByTestId('row-AT-103')
    await user.click(within(readyRow).getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(screen.queryByTestId('row-AT-103')).not.toBeInTheDocument())

    const archiveTab = within(viewSwitch).getByRole('button', { name: /Archive/ })
    expect(archiveTab).toHaveTextContent('1')

    // Open the archive view.
    await user.click(archiveTab)
    const archivedRow = await screen.findByTestId('archive-row-AT-103')
    expect(within(archivedRow).getByText('Ayesha Rahman')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Overdue' })).not.toBeInTheDocument()

    // Restore it and return to the board.
    await user.click(within(archivedRow).getByRole('button', { name: 'Restore to active' }))
    await waitFor(() =>
      expect(screen.queryByTestId('archive-row-AT-103')).not.toBeInTheDocument()
    )
    expect(await screen.findByText('Restored Ayesha Rahman.')).toBeInTheDocument()

    await user.click(within(viewSwitch).getByRole('button', { name: 'Board' }))
    expect(await screen.findByTestId('row-AT-103')).toBeInTheDocument()
  })

  it('shows the empty archive and returns to the board', async () => {
    const user = userEvent.setup()
    render(<App />)

    const viewSwitch = screen.getByTestId('view-switch')
    await user.click(within(viewSwitch).getByRole('button', { name: /Archive/ }))

    expect(
      await screen.findByText('The archive is empty — finished work lands here after you archive it.')
    ).toBeInTheDocument()
    expect(screen.queryByTestId('row-AT-101')).not.toBeInTheDocument()

    await user.click(within(viewSwitch).getByRole('button', { name: 'Board' }))
    expect(screen.getByTestId('row-AT-101')).toBeInTheDocument()
  })
})
