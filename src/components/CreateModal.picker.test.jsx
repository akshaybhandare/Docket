import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CreateModal } from './CreateModal'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'

const CUSTOMERS = [
  {
    id: 'c1',
    name: 'Meera Kapoor',
    phone: '+91 90000 00001',
    profileText: 'Bust 34 · deep V',
  },
  {
    id: 'c2',
    name: 'Rhea Malhotra',
    phone: '+91 90000 00002',
    profileText: 'Bust 36',
  },
]

function renderModal({ listCustomers = vi.fn(async () => CUSTOMERS), lookupCustomer } = {}) {
  const onClose = vi.fn()
  const onSubmit = vi.fn()
  render(
    <CreateModal
      onClose={onClose}
      onSubmit={onSubmit}
      lookupCustomer={lookupCustomer ?? vi.fn(async () => ({ status: 'none', customer: undefined, matches: [] }))}
      listCustomers={listCustomers}
      lookupDebounceMs={0}
    />
  )
  return { onClose, onSubmit, listCustomers }
}

async function openPicker() {
  const name = screen.getByLabelText('Customer Name *')
  fireEvent.focus(name)
  const listbox = await screen.findByRole('listbox', { name: /existing customers/i })
  return { name, listbox }
}

describe('CreateModal existing-customer picker (R-039)', () => {
  it('shows every saved customer (name + phone) when the empty field gains focus', async () => {
    const { listCustomers } = renderModal()
    const { listbox } = await openPicker()

    expect(listCustomers).toHaveBeenCalledTimes(1)
    const options = within(listbox).getAllByRole('option')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveTextContent('Meera Kapoor')
    expect(options[0]).toHaveTextContent('+91 90000 00001')
    expect(options[1]).toHaveTextContent('Rhea Malhotra')
  })

  it('fills name, phone, remembered profile, and matched state on select — no typing', async () => {
    const { onSubmit } = renderModal()
    const { listbox } = await openPicker()

    fireEvent.click(within(listbox).getByRole('option', { name: /Meera Kapoor/ }))

    expect(screen.getByLabelText('Customer Name *')).toHaveValue('Meera Kapoor')
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 90000 00001')
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 34 · deep V')
    expect(screen.getByText(/Matched Meera Kapoor/)).toBeInTheDocument()
    expect(screen.queryByRole('listbox', { name: /existing customers/i })).not.toBeInTheDocument()

    fireEvent.change(screen.getAllByLabelText('Garment title')[0], { target: { value: 'Silk Blouse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'Meera Kapoor',
        phone: '+91 90000 00001',
        customerId: 'c1',
        profileText: 'Bust 34 · deep V',
      })
    )
  })

  it('narrows the list as the owner types', async () => {
    renderModal()
    const { name, listbox } = await openPicker()
    expect(within(listbox).getAllByRole('option')).toHaveLength(2)

    fireEvent.change(name, { target: { value: 'rhea' } })

    const narrowed = within(
      screen.getByRole('listbox', { name: /existing customers/i })
    ).getAllByRole('option')
    expect(narrowed).toHaveLength(1)
    expect(narrowed[0]).toHaveTextContent('Rhea Malhotra')
  })

  it('supports ArrowDown + Enter to pick a customer from the keyboard', async () => {
    renderModal()
    const { name } = await openPicker()

    fireEvent.keyDown(name, { key: 'ArrowDown' })
    fireEvent.keyDown(name, { key: 'Enter' })

    await waitFor(() => expect(screen.getByLabelText('Customer Name *')).toHaveValue('Meera Kapoor'))
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 90000 00001')
  })

  it('closes the list on Escape without closing the modal', async () => {
    const { onClose } = renderModal()
    const { name } = await openPicker()

    fireEvent.keyDown(name, { key: 'Escape' })

    expect(screen.queryByRole('listbox', { name: /existing customers/i })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not re-fetch the customer list when reopened in the same modal session', async () => {
    const { listCustomers } = renderModal()
    const { name } = await openPicker()
    fireEvent.keyDown(name, { key: 'Escape' })
    fireEvent.focus(name)

    expect(await screen.findByRole('listbox', { name: /existing customers/i })).toBeInTheDocument()
    expect(listCustomers).toHaveBeenCalledTimes(1)
  })
})
