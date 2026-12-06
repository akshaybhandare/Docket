import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  findCustomer: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomerProfile: vi.fn(),
  createConsignment: vi.fn(),
}))

vi.mock('./pocketbase', () => ({
  canUsePocketBase: () => true,
  pb: null,
}))

vi.mock('./lib/api', () => ({
  listActiveConsignments: vi.fn(async () => []),
  listUnassignedOrders: vi.fn(async () => []),
  countArchivedConsignments: vi.fn(async () => 0),
  listCustomers: vi.fn(async () => []),
  findCustomer: state.findCustomer,
  createCustomer: state.createCustomer,
  updateCustomerProfile: state.updateCustomerProfile,
  createConsignment: state.createConsignment,
  updateOrderStatus: vi.fn(),
  uploadOrderPhotos: vi.fn(async () => []),
  removeOrderPhoto: vi.fn(async () => []),
  getConsignmentDetail: vi.fn(),
  createOrder: vi.fn(),
  attachOrder: vi.fn(),
  setConsignmentReadyAt: vi.fn(async () => ({})),
  archiveConsignment: vi.fn(async () => ({})),
  restoreConsignment: vi.fn(async () => ({})),
}))

import App from './App'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const CONSIGNMENT_LABEL = 'THIS CONSIGNMENT'

async function openCreate() {
  fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
  await screen.findByTestId('create-modal')
}

function fillGarment() {
  fireEvent.change(screen.getAllByLabelText('Garment title')[0], { target: { value: 'Silk Blouse' } })
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  state.findCustomer.mockResolvedValue({ status: 'none', customer: undefined, matches: [] })
  state.createCustomer.mockResolvedValue({ id: 'cu-new', name: 'Nisha Rao', profileText: '' })
  state.updateCustomerProfile.mockResolvedValue({ id: 'c1', profileText: '' })
  state.createConsignment.mockResolvedValue({ id: 'k1' })
})

describe('create flow writes customers correctly (C4)', () => {
  it('creates a customer and snapshots both free-text sections', async () => {
    render(<App />)
    await openCreate()

    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Nisha Rao' } })
    await waitFor(() => expect(state.findCustomer).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Phone (optional)'), { target: { value: '+91 98765 43210' } })
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: 'Bust 32' } })
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), { target: { value: 'Boat neck' } })
    fillGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    await waitFor(() => expect(state.createConsignment).toHaveBeenCalled())
    expect(state.createCustomer).toHaveBeenCalledWith({
      name: 'Nisha Rao',
      phone: '+91 98765 43210',
      profileText: 'Bust 32',
    })
    expect(state.createConsignment).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'Nisha Rao',
        customerId: 'cu-new',
        profileText: 'Bust 32',
        consignmentText: 'Boat neck',
      })
    )
    expect(state.updateCustomerProfile).not.toHaveBeenCalled()
  })

  it('updates the remembered profile only when Remember is on', async () => {
    state.findCustomer.mockResolvedValue({
      status: 'name',
      customer: { id: 'c1', name: 'Meera Kapoor', phone: '', profileText: 'Bust 36' },
      matches: [],
    })
    render(<App />)
    await openCreate()

    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Meera Kapoor' } })
    await waitFor(() => expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36'))
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }))
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), { target: { value: 'Bust 38' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remember for Meera Kapoor' }))
    fillGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    await waitFor(() => expect(state.createConsignment).toHaveBeenCalled())
    expect(state.updateCustomerProfile).toHaveBeenCalledWith('c1', 'Bust 38')
    expect(state.createConsignment).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 'c1', profileText: 'Bust 38', consignmentText: '' })
    )
  })

  it('does not touch the profile when Remember is off, even with consignment-specific text', async () => {
    state.findCustomer.mockResolvedValue({
      status: 'name',
      customer: { id: 'c1', name: 'Meera Kapoor', phone: '', profileText: 'Bust 36' },
      matches: [],
    })
    render(<App />)
    await openCreate()

    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Meera Kapoor' } })
    await waitFor(() => expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36'))
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), { target: { value: 'Slim fit, deep back' } })
    fillGarment()
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    await waitFor(() => expect(state.createConsignment).toHaveBeenCalled())
    expect(state.updateCustomerProfile).not.toHaveBeenCalled()
    expect(state.createConsignment).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'c1',
        profileText: 'Bust 36',
        consignmentText: 'Slim fit, deep back',
      })
    )
  })
})
