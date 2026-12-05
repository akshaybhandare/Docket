import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'

beforeEach(() => {
  localStorage.clear()
})

async function openFixtureEdit(id = 'AT-101') {
  render(<App />)
  const row = screen.getByTestId(`row-${id}`)
  fireEvent.click(within(row).getByRole('button', { name: /Open details for/ }))
  const drawer = await screen.findByTestId('detail-drawer')
  await within(drawer).findByText(/Zari Silk Blouse/)
  fireEvent.click(within(drawer).getByRole('button', { name: 'Edit' }))
  return drawer
}

describe('App in-place edit — E4 fixtures mode', () => {
  it('saves consignment fields with no PocketBase calls and keeps them in state', async () => {
    const drawer = await openFixtureEdit()

    fireEvent.change(within(drawer).getByLabelText('Customer'), {
      target: { value: 'Meera Kapoor Updated' },
    })
    fireEvent.change(within(drawer).getByLabelText('Consignment deadline'), {
      target: { value: '2099-04-04' },
    })
    fireEvent.change(within(drawer).getByLabelText('THIS CONSIGNMENT'), {
      target: { value: 'Fixtures note' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(within(drawer).getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    )

    const row = screen.getByTestId('row-AT-101')
    expect(within(row).getByText('Meera Kapoor Updated')).toBeInTheDocument()

    // Re-open edit: the fixtures session remembers the save.
    fireEvent.click(within(drawer).getByRole('button', { name: 'Edit' }))
    expect(within(drawer).getByLabelText('Customer')).toHaveValue('Meera Kapoor Updated')
    expect(within(drawer).getByLabelText('Consignment deadline')).toHaveValue('2099-04-04')
    expect(within(drawer).getByLabelText('THIS CONSIGNMENT')).toHaveValue('Fixtures note')
  })
})
