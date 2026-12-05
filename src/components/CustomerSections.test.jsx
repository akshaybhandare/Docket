import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CustomerSections } from './CustomerSections'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const CONSIGNMENT_LABEL = 'THIS CONSIGNMENT'

describe('CustomerSections (C4)', () => {
  it('renders both free-text sections with the required labels and values', () => {
    render(<CustomerSections profileText="Bust 36, waist 28" consignmentText="Slim fit, deep back" />)

    expect(screen.getByText(PROFILE_LABEL)).toBeInTheDocument()
    expect(screen.getByText(CONSIGNMENT_LABEL)).toBeInTheDocument()
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36, waist 28')
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveValue('Slim fit, deep back')
  })

  it('keeps an existing profile read-only until Edit profile is used', () => {
    const onProfileChange = vi.fn()
    const { rerender } = render(
      <CustomerSections profileText="Old profile" profileReadOnly onEditProfile={() => {}} />
    )

    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveAttribute('readonly')
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }))

    rerender(
      <CustomerSections profileText="Old profile" onProfileChange={onProfileChange} />
    )
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: 'New profile' } })
    expect(onProfileChange).toHaveBeenCalledWith('New profile')
  })

  it('shows the opt-in Remember control for a matched customer', () => {
    const onRememberChange = vi.fn()
    render(
      <CustomerSections
        customerName="Meera Kapoor"
        showRemember
        rememberProfile={false}
        onRememberChange={onRememberChange}
      />
    )

    const remember = screen.getByRole('checkbox', { name: 'Remember for Meera Kapoor' })
    expect(remember).not.toBeChecked()
    fireEvent.click(remember)
    expect(onRememberChange).toHaveBeenCalledWith(true)
  })

  it('is keyboard operable through both sections', async () => {
    const user = userEvent.setup()
    render(
      <CustomerSections
        profileText="Profile"
        consignmentText="Consignment"
        onProfileChange={() => {}}
        onConsignmentChange={() => {}}
        customerName="Meera"
        showRemember
        onRememberChange={() => {}}
      />
    )

    await user.tab()
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Remember for Meera' })).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveFocus()
  })
})
