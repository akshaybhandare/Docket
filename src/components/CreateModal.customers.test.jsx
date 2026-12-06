import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CreateModal } from './CreateModal'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const CONSIGNMENT_LABEL = 'THIS CONSIGNMENT'

function renderModal({ lookupCustomer, onSubmit = vi.fn() } = {}) {
  render(
    <CreateModal
      onClose={() => {}}
      onSubmit={onSubmit}
      lookupCustomer={lookupCustomer}
      lookupDebounceMs={0}
    />
  )
  return onSubmit
}

async function typeName(value) {
  fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value } })
}

async function waitForProfile(value) {
  await waitFor(() => expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue(value))
}

async function fillRequiredGarment() {
  const titles = screen.getAllByLabelText('Garment title')
  fireEvent.change(titles[0], { target: { value: 'Silk Blouse' } })
}

describe('CreateModal customer lookup + free-text sections (C4)', () => {
  it('auto-fills the remembered profile when a returning customer matches by phone', async () => {
    const lookupCustomer = vi.fn(async ({ phone }) =>
      phone === '9000000000'
        ? {
            status: 'phone',
            customer: { id: 'c1', name: 'Meera Kapoor', phone: '+91 9000000000', profileText: 'Bust 36' },
            matches: [],
          }
        : { status: 'none', customer: undefined, matches: [] }
    )
    renderModal({ lookupCustomer })

    fireEvent.change(screen.getByLabelText('Phone (optional)'), { target: { value: '9000000000' } })

    await waitFor(() => expect(lookupCustomer).toHaveBeenCalledWith({ name: '', phone: '9000000000' }))
    await waitForProfile('Bust 36')
    expect(screen.getByText(/Matched Meera Kapoor/)).toBeInTheDocument()
    // A phone-only lookup must still populate the name so submit validation passes.
    await waitFor(() => expect(screen.getByLabelText('Customer Name *')).toHaveValue('Meera Kapoor'))
  })

  it('never writes consignment text into the profile and leaves Remember off by default', async () => {
    const lookupCustomer = vi.fn(async () => ({
      status: 'name',
      customer: { id: 'c1', name: 'Meera Kapoor', phone: '', profileText: 'Bust 36' },
      matches: [],
    }))
    const onSubmit = renderModal({ lookupCustomer })

    await typeName('Meera Kapoor')
    await waitForProfile('Bust 36')
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), { target: { value: 'Slim fit, deep back' } })
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'c1',
        profileText: 'Bust 36',
        consignmentText: 'Slim fit, deep back',
        rememberProfile: false,
      })
    )
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36')
  })

  it('only sets rememberProfile when the owner opts in', async () => {
    const lookupCustomer = vi.fn(async () => ({
      status: 'name',
      customer: { id: 'c1', name: 'Meera Kapoor', phone: '', profileText: 'Bust 36' },
      matches: [],
    }))
    const onSubmit = renderModal({ lookupCustomer })

    await typeName('Meera Kapoor')
    await waitForProfile('Bust 36')
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }))
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: 'Bust 38' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remember for Meera Kapoor' }))
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'c1', profileText: 'Bust 38', rememberProfile: true })
    )
  })

  it('saves a new customer profile on submit', async () => {
    const lookupCustomer = vi.fn(async () => ({ status: 'none', customer: undefined, matches: [] }))
    const onSubmit = renderModal({ lookupCustomer })

    await typeName('Nisha Rao')
    await waitFor(() => expect(lookupCustomer).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Phone (optional)'), { target: { value: '+91 98765 43210' } })
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: '  Bust 32  ' } })
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), { target: { value: '  Boat neck  ' } })
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'Nisha Rao',
        phone: '+91 98765 43210',
        profileText: 'Bust 32',
        consignmentText: 'Boat neck',
        rememberProfile: false,
      })
    )
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('customerId')
  })

  it('prompts a picker for an ambiguous name and uses the chosen customer', async () => {
    const lookupCustomer = vi.fn(async () => ({
      status: 'ambiguous',
      customer: undefined,
      matches: [
        { id: 'c1', name: 'Meera Kapoor', phone: '+91 90000 00001', profileText: 'Bust 34' },
        { id: 'c2', name: 'Meera Kapoor', phone: '+91 90000 00002', profileText: 'Bust 38' },
      ],
    }))
    const onSubmit = renderModal({ lookupCustomer })

    await typeName('Meera Kapoor')
    const picker = await screen.findByTestId('customer-picker')
    expect(picker).toHaveTextContent('Meera Kapoor')
    fireEvent.click(screen.getByRole('button', { name: /90000 00002/ }))
    await waitForProfile('Bust 38')
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'c2', profileText: 'Bust 38' }))
  })

  it('reaches both free-text sections with the keyboard', async () => {
    const user = userEvent.setup()
    const lookupCustomer = vi.fn(async () => ({ status: 'none', customer: undefined, matches: [] }))
    renderModal({ lookupCustomer })

    const name = screen.getByLabelText('Customer Name *')
    await waitFor(() => expect(name).toHaveFocus())
    await user.tab()
    // R-041: the "Add existing customer" trigger sits beside the name field.
    expect(screen.getByRole('button', { name: 'Add existing customer' })).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText('Phone (optional)')).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText('Consignment Deadline *')).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveFocus()
  })
})

describe('CreateModal required-field handling (R-029)', () => {
  const none = async () => ({ status: 'none', customer: undefined, matches: [] })

  it('uses a garment deadline when the consignment deadline is empty', async () => {
    const onSubmit = renderModal({ lookupCustomer: none })
    await typeName('Nisha Rao')
    await waitFor(() => expect(screen.getByLabelText('Customer Name *')).toHaveValue('Nisha Rao'))
    fireEvent.change(screen.getByLabelText('Consignment Deadline *'), { target: { value: '' } })
    fireEvent.change(screen.getAllByLabelText('Garment deadline')[0], {
      target: { value: '2026-12-22' },
    })
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ deadline: '2026-12-22' })
    )
  })

  it('names only the fields that are actually missing', async () => {
    renderModal({ lookupCustomer: none })
    fireEvent.change(screen.getByLabelText('Consignment Deadline *'), { target: { value: '' } })
    await fillRequiredGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(screen.getByTestId('create-error')).toHaveTextContent(
      'Customer name and consignment deadline are required.'
    )
  })
})
