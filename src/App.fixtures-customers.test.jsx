import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const CONSIGNMENT_LABEL = 'THIS CONSIGNMENT'

beforeEach(() => {
  localStorage.clear()
})

describe('fixtures-mode customer memory (C4)', () => {
  it('auto-fills the profile for a repeat customer within the session', async () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')
    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Nisha Rao' } })
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: 'Bust 32, waist 27' } })
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), { target: { value: 'Boat neck' } })
    fireEvent.change(screen.getAllByLabelText('Garment title')[0], { target: { value: 'First Blouse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    await waitFor(() => expect(screen.queryByTestId('create-modal')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')
    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Nisha Rao' } })
    await waitFor(() => expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 32, waist 27'))
  })
})
