import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CreateModal } from './CreateModal'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const PICKER_NAME = 'Add existing customer'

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

function manyCustomers(count = 12) {
  return Array.from({ length: count }, (_, i) => ({
    id: `m${i}`,
    name: `Customer ${String(i).padStart(2, '0')}`,
    phone: `+91 90000 ${String(10000 + i)}`,
    profileText: '',
  }))
}

function renderModal({
  listCustomers = vi.fn(async () => CUSTOMERS),
  lookupCustomer,
} = {}) {
  const onClose = vi.fn()
  const onSubmit = vi.fn()
  render(
    <CreateModal
      onClose={onClose}
      onSubmit={onSubmit}
      lookupCustomer={
        lookupCustomer ?? vi.fn(async () => ({ status: 'none', customer: undefined, matches: [] }))
      }
      listCustomers={listCustomers}
      lookupDebounceMs={0}
    />
  )
  return { onClose, onSubmit, listCustomers }
}

function getTrigger() {
  return screen.getByRole('button', { name: PICKER_NAME })
}

async function openPicker() {
  // Let the modal's initial focus timer settle so it cannot steal focus back
  // from the picker search box.
  const name = screen.getByLabelText('Customer Name *')
  await waitFor(() => expect(name).toHaveFocus())

  const trigger = getTrigger()
  fireEvent.click(trigger)

  const dialog = await screen.findByRole('dialog', { name: PICKER_NAME })
  const search = within(dialog).getByRole('combobox', { name: 'Search by name or phone' })
  await waitFor(() => expect(search).toHaveFocus())
  return { trigger, dialog, search, name }
}

describe('CreateModal existing-customer picker (R-041)', () => {
  it('does not dump the customer list when the empty customer field gains focus', async () => {
    const { listCustomers } = renderModal()
    const name = screen.getByLabelText('Customer Name *')
    await waitFor(() => expect(name).toHaveFocus())

    fireEvent.focus(name)

    expect(screen.queryByRole('dialog', { name: PICKER_NAME })).not.toBeInTheDocument()
    expect(screen.queryByRole('listbox', { name: /existing customers/i })).not.toBeInTheDocument()
    expect(listCustomers).not.toHaveBeenCalled()
  })

  it('opens a search-first picker from the button, focused, with only a hint for an empty query', async () => {
    renderModal()
    const { dialog, search } = await openPicker()

    expect(search).toHaveFocus()
    expect(within(dialog).getByText(/type a name or phone to search/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('listbox')).not.toBeInTheDocument()
    expect(within(dialog).queryAllByRole('option')).toHaveLength(0)
  })

  it('filters the picker results as the owner types', async () => {
    renderModal()
    const { dialog, search } = await openPicker()

    fireEvent.change(search, { target: { value: 'rhea' } })

    const listbox = await within(dialog).findByRole('listbox', { name: /existing customers/i })
    const options = within(listbox).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Rhea Malhotra')
    expect(options[0]).toHaveTextContent('+91 90000 00002')
  })

  it('caps the visible results at eight and says how many matched', async () => {
    renderModal({ listCustomers: vi.fn(async () => manyCustomers(12)) })
    const { dialog, search } = await openPicker()

    fireEvent.change(search, { target: { value: 'customer' } })

    await waitFor(() =>
      expect(within(dialog).getAllByRole('option')).toHaveLength(8)
    )
    expect(within(dialog).getByText(/Showing 8 of 12/)).toBeInTheDocument()
    expect(within(dialog).getByText(/keep typing to narrow/i)).toBeInTheDocument()
  })

  it('shows a no-match message and a new-customer hint when nothing matches', async () => {
    renderModal()
    const { dialog, search } = await openPicker()

    fireEvent.change(search, { target: { value: 'zzzz' } })

    await waitFor(() =>
      expect(within(dialog).getByText(/No customers match/i)).toBeInTheDocument()
    )
    expect(within(dialog).getByText(/zzzz/)).toBeInTheDocument()
    expect(within(dialog).getByText(/new customer/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('fills name, phone, remembered profile, and matched state on select — no typing', async () => {
    const { onSubmit } = renderModal()
    const { dialog, trigger, search } = await openPicker()

    fireEvent.change(search, { target: { value: 'meera' } })
    const option = await within(dialog).findByRole('option', { name: /Meera Kapoor/ })
    fireEvent.click(option)

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: PICKER_NAME })).not.toBeInTheDocument()
    )
    expect(screen.getByLabelText('Customer Name *')).toHaveValue('Meera Kapoor')
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 90000 00001')
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 34 · deep V')
    expect(screen.getByText(/Matched Meera Kapoor/)).toBeInTheDocument()
    await waitFor(() => expect(trigger).toHaveFocus())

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

  it('supports ArrowDown + Enter to pick a customer from the keyboard', async () => {
    renderModal()
    const { dialog, trigger, search } = await openPicker()

    fireEvent.change(search, { target: { value: 'meera' } })
    await within(dialog).findByRole('option', { name: /Meera Kapoor/ })

    fireEvent.keyDown(search, { key: 'ArrowDown' })
    fireEvent.keyDown(search, { key: 'Enter' })

    await waitFor(() => expect(screen.getByLabelText('Customer Name *')).toHaveValue('Meera Kapoor'))
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 90000 00001')
    expect(trigger).toHaveFocus()
  })

  it('closes the picker on Escape without closing the create modal and returns focus to the trigger', async () => {
    const { onClose } = renderModal()
    const { trigger, search } = await openPicker()

    fireEvent.keyDown(search, { key: 'Escape' })

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: PICKER_NAME })).not.toBeInTheDocument()
    )
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('traps Tab inside the picker while it is open', async () => {
    renderModal()
    const { dialog, search } = await openPicker()
    const close = within(dialog).getByRole('button', { name: 'Close customer picker' })

    close.focus()
    fireEvent.keyDown(close, { key: 'Tab' })
    expect(search).toHaveFocus()

    fireEvent.keyDown(search, { key: 'Tab', shiftKey: true })
    expect(close).toHaveFocus()
  })

  it('does not re-fetch the customer list when the picker is reopened in the same modal session', async () => {
    const { listCustomers } = renderModal()
    const { trigger, search } = await openPicker()

    fireEvent.keyDown(search, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: PICKER_NAME })).not.toBeInTheDocument()
    )

    fireEvent.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: PICKER_NAME })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Search by name or phone' }), {
      target: { value: 'meera' },
    })

    await within(dialog).findByRole('option', { name: /Meera Kapoor/ })
    expect(listCustomers).toHaveBeenCalledTimes(1)
  })
})
