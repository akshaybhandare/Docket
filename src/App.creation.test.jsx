import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { DetailDrawer } from './components/DetailDrawer'

beforeEach(() => {
  localStorage.clear()
})

describe('create consignment flow (R-001)', () => {
  it('header button opens the modal (no longer a no-op)', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    expect(await screen.findByTestId('create-modal')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'New Bespoke Consignment' })).toBeInTheDocument()
  })

  it('empty-state button also opens the modal', async () => {
    render(<App />)
    // fixtures always exist, so use the header path; empty-state covered in EmptyState test
    fireEvent.click(screen.getByRole('button', { name: '+ New' }))
    expect(await screen.findByTestId('create-modal')).toBeInTheDocument()
  })

  it('creates a consignment with two orders and shows it on the board', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')

    fireEvent.change(screen.getByLabelText('Customer Name *'), { target: { value: 'Priya Test' } })
    const titles = screen.getAllByLabelText('Garment title')
    fireEvent.change(titles[0], { target: { value: 'Silk Saree Blouse' } })
    fireEvent.change(titles[1], { target: { value: 'Matching Petticoat' } })

    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))

    expect(await screen.findByText('Priya Test')).toBeInTheDocument()
    expect(screen.getByText('Silk Saree Blouse')).toBeInTheDocument()
    expect(screen.getByText('Matching Petticoat')).toBeInTheDocument()
    expect(screen.getByTestId('toast')).toHaveTextContent('Priya Test')
    expect(screen.queryByTestId('create-modal')).not.toBeInTheDocument()
  })

  it('blocks submit without a customer and shows validation', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')
    const titles = screen.getAllByLabelText('Garment title')
    fireEvent.change(titles[0], { target: { value: 'Blouse' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Consignment' }))
    expect(screen.getByTestId('create-modal')).toBeInTheDocument()
    expect(screen.getByTestId('create-error')).toHaveTextContent('required')
  })

  it('warns when an order deadline is after the consignment deadline', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Consignment' }))
    await screen.findByTestId('create-modal')
    const parent = screen.getByLabelText('Consignment Deadline *')
    fireEvent.change(parent, { target: { value: '2026-12-10' } })
    const orderDeadline = screen.getAllByLabelText('Garment deadline')[0]
    fireEvent.change(orderDeadline, { target: { value: '2026-12-20' } })
    expect(screen.getByTestId('deadline-warning')).toBeInTheDocument()
  })
})

describe('standalone order + attach flow (R-002 / SC3)', () => {
  it('creates an unassigned order, shows the strip, and attaches it to a consignment', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '+ New Order' }))
    expect(await screen.findByTestId('order-modal')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Garment Title *'), { target: { value: 'Loose Kurta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Order' }))

    const strip = await screen.findByTestId('unassigned-strip')
    expect(strip).toHaveTextContent('Loose Kurta')

    fireEvent.click(within(strip).getByRole('button', { name: 'Attach' }))
    expect(await screen.findByTestId('attach-modal')).toBeInTheDocument()

    const modal = screen.getByTestId('attach-modal')
    const select = within(modal).getByLabelText('Consignment *')
    fireEvent.change(select, { target: { value: 'AT-101' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Attach' }))

    await waitFor(() => {
      expect(screen.queryByTestId('unassigned-strip')).not.toBeInTheDocument()
    })
    const row = screen.getByTestId('row-AT-101')
    expect(within(row).getByText('Loose Kurta')).toBeInTheDocument()
  })
})

describe('detail drawer (R-002 / SC5, SC6)', () => {
  it('opens on row click with full detail and closes on Escape', async () => {
    render(<App />)
    fireEvent.click(screen.getByTestId('row-AT-101'))

    const drawer = await screen.findByTestId('detail-drawer')
    expect(await within(drawer).findByText('Meera Kapoor')).toBeInTheDocument()
    expect(within(drawer).getByText('Zari Silk Blouse')).toBeInTheDocument()
    expect(within(drawer).getByText(/Deep V neckline/)).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument())
  })

  it('does not open the drawer when a control inside the row is clicked', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    fireEvent.click(within(row).getByTitle('Collapse row'))
    expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument()
  })

  it('lazy-loads detail exactly once when opened', async () => {
    const fetchDetail = vi.fn(() =>
      Promise.resolve({
        id: 'c9',
        customer: 'Lazy Client',
        deadline: '2099-01-01',
        archived: false,
        orders: [{ id: 'o1', title: 'Robe', note: '', status: 'FINISHED', deadline: null, photos: [] }],
      })
    )
    render(<DetailDrawer consignmentId="c9" onClose={() => {}} fetchDetail={fetchDetail} />)
    expect(fetchDetail).toHaveBeenCalledTimes(1)
    expect(fetchDetail).toHaveBeenCalledWith('c9')
    expect(await screen.findByText('Lazy Client')).toBeInTheDocument()
    expect(fetchDetail).toHaveBeenCalledTimes(1)
  })
})

describe('attach purity under StrictMode (R-017)', () => {
  it('attaches the order exactly once', async () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>
    )

    fireEvent.click(screen.getByRole('button', { name: '+ New Order' }))
    fireEvent.change(screen.getByLabelText('Garment Title *'), { target: { value: 'Solo Piece' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Order' }))

    const strip = await screen.findByTestId('unassigned-strip')
    fireEvent.click(within(strip).getByRole('button', { name: 'Attach' }))

    const modal = await screen.findByTestId('attach-modal')
    fireEvent.change(within(modal).getByLabelText('Consignment *'), { target: { value: 'AT-101' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Attach' }))

    await waitFor(() => expect(screen.queryByTestId('unassigned-strip')).not.toBeInTheDocument())
    const row = screen.getByTestId('row-AT-101')
    expect(within(row).getAllByText('Solo Piece')).toHaveLength(1)
  })
})
