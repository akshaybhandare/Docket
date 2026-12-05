import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { EmptyState } from './components/EmptyState'

const makeDataTransfer = () => ({
  effectAllowed: '',
  dropEffect: '',
  setData: vi.fn(),
  getData: vi.fn(),
})

beforeEach(() => {
  localStorage.clear()
})

describe('App board', () => {
  it('renders the board immediately while lazy overlays stay unmounted', () => {
    render(<App />)
    expect(screen.getByTestId('row-AT-101')).toBeInTheDocument()
    expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument()
    expect(screen.queryByTestId('create-modal')).not.toBeInTheDocument()
    expect(screen.queryByTestId('order-modal')).not.toBeInTheDocument()
    expect(screen.queryByTestId('search-palette-backdrop')).not.toBeInTheDocument()
  })

  it('renders the default brand and all fixture rows', () => {
    render(<App />)
    expect(screen.getByRole('button', { name: /brand name/i })).toHaveTextContent('DOCKET')
    expect(screen.getByTestId('row-AT-101')).toBeInTheDocument()
    expect(screen.getByTestId('row-AT-102')).toBeInTheDocument()
    expect(screen.getByTestId('row-AT-103')).toBeInTheDocument()
    expect(screen.getByTestId('row-AT-104')).toBeInTheDocument()
  })

  it('shows KPI summary for the fixtures', () => {
    render(<App />)
    const strip = screen.getByTestId('kpi-strip')
    expect(strip).toHaveTextContent('Active Consignments')
    const values = [...strip.querySelectorAll('.tabular-nums')].map((el) => el.textContent)
    expect(values).toEqual(['4', '2', '4', '1'])
  })

  it('filters to overdue consignments', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
    expect(screen.getByTestId('row-AT-101')).toBeInTheDocument()
    expect(screen.queryByTestId('row-AT-102')).not.toBeInTheDocument()
    expect(screen.queryByTestId('row-AT-103')).not.toBeInTheDocument()
  })

  it('collapses a row into its summary chips', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    fireEvent.click(within(row).getByTitle('Collapse row'))
    expect(within(row).queryByTestId('zone-YET_TO_START')).not.toBeInTheDocument()
    expect(within(row).getByText('Zari Silk Blouse')).toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: 'Expand row' }))
    expect(within(row).getByTestId('zone-YET_TO_START')).toBeInTheDocument()
  })

  it('advances an order with the step arrow', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    fireEvent.click(within(row).getByLabelText('Advance Zari Silk Blouse'))
    const finishedZone = within(row).getByTestId('zone-FINISHED')
    expect(within(finishedZone).getByText('Zari Silk Blouse')).toBeInTheDocument()
  })

  it('advances an order with a phone touch arrow (same status path as drag)', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    fireEvent.click(within(row).getByLabelText('Move Zari Silk Blouse to Finished'))
    const finishedZone = within(row).getByTestId('zone-FINISHED')
    expect(within(finishedZone).getByText('Zari Silk Blouse')).toBeInTheDocument()
  })

  it('moves an order by drag and drop within its consignment', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    const card = within(row).getByTestId('order-o-202')
    const zone = within(row).getByTestId('zone-FINISHED')
    const dt = makeDataTransfer()

    fireEvent.dragStart(card, { dataTransfer: dt })
    fireEvent.dragOver(zone, { dataTransfer: dt })
    fireEvent.drop(zone, { dataTransfer: dt })
    fireEvent.dragEnd(card, { dataTransfer: dt })

    expect(within(zone).getByText('Anarkali Suit')).toBeInTheDocument()
  })

  it('does not drop an order into another consignment row', () => {
    render(<App />)
    const ownRow = screen.getByTestId('row-AT-101')
    const foreignRow = screen.getByTestId('row-AT-102')
    const card = within(ownRow).getByTestId('order-o-202')
    const foreignZone = within(foreignRow).getByTestId('zone-FINISHED')
    const dt = makeDataTransfer()

    fireEvent.dragStart(card, { dataTransfer: dt })
    fireEvent.drop(foreignZone, { dataTransfer: dt })
    fireEvent.dragEnd(card, { dataTransfer: dt })

    const ownZone = within(ownRow).getByTestId('zone-YET_TO_START')
    expect(within(ownZone).getByText('Anarkali Suit')).toBeInTheDocument()
  })

  it('keeps all rows under the All filter', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
    expect(screen.getByTestId('row-AT-101')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(screen.getByTestId('row-AT-104')).toBeInTheDocument()
  })
})

describe('phone responsive layout (R2)', () => {
  it('gives the board a phone single-column mode and keeps desktop widths from md', () => {
    render(<App />)
    const frame = document.querySelector('.board-frame')
    expect(frame.className).toContain('min-w-0')
    expect(frame.className).toContain('md:min-w-[960px]')

    const head = document.querySelector('.board-head')
    expect(head.className).toContain('hidden')
    expect(head.className).toContain('md:grid')

    const row = screen.getByTestId('row-AT-101')
    const grid = row.querySelector(':scope > div')
    expect(grid.className).toContain('grid-cols-1')
    expect(grid.className).toContain('md:grid-cols-[270px_1fr_1fr_1fr]')
  })

  it('renders phone lane labels/counts and a compact board total summary', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    for (const status of ['YET_TO_START', 'IN_PROGRESS', 'FINISHED']) {
      const zone = within(row).getByTestId(`zone-${status}`)
      expect(zone).toHaveAttribute('data-lane-label')
      expect(zone).toHaveAttribute('data-lane-count')
    }
    expect(screen.getByTestId('board-mobile-summary').className).toContain('md:hidden')
  })

  it('keeps all four KPI readouts in the strip for the phone 2x2 grid', () => {
    render(<App />)
    expect(screen.getByTestId('kpi-strip').querySelectorAll('[data-kpi]').length).toBe(4)
  })

  it('condenses the masthead tagline below md', () => {
    render(<App />)
    const tagline = screen.getByText('The Work Board')
    expect(tagline.className).toContain('hidden')
    expect(tagline.className).toContain('md:block')
  })
})

describe('keyboard drill-in (R-021)', () => {
  it('exposes an explicit keyboard-open control for each row', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    expect(
      within(row).getByRole('button', { name: /Open details for Meera Kapoor/i })
    ).toBeInTheDocument()
  })

  it('opens the drawer with Enter and restores focus to the trigger on close', async () => {
    const user = userEvent.setup()
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    const open = within(row).getByRole('button', { name: /Open details for Meera Kapoor/i })
    open.focus()
    expect(open).toHaveFocus()

    await user.keyboard('{Enter}')
    await screen.findByTestId('detail-drawer')

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument()
    })
    expect(open).toHaveFocus()
  })

  it('opens the drawer with Space', async () => {
    const user = userEvent.setup()
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    const open = within(row).getByRole('button', { name: /Open details for Meera Kapoor/i })
    open.focus()

    await user.keyboard(' ')
    await screen.findByTestId('detail-drawer')
  })

  it('does not open the drawer from a row control', () => {
    render(<App />)
    const row = screen.getByTestId('row-AT-101')
    fireEvent.click(within(row).getByTitle('Collapse row'))
    expect(screen.queryByTestId('detail-drawer')).not.toBeInTheDocument()
  })
})

describe('Brand editing', () => {
  it('edits the brand name and persists it', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /brand name/i }))
    const input = screen.getByRole('textbox', { name: 'Brand name' })
    fireEvent.change(input, { target: { value: 'MISS FITS BOUTIQUE' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(screen.getByRole('button', { name: /brand name/i })).toHaveTextContent('MISS FITS BOUTIQUE')
    expect(localStorage.getItem('docket.brandName')).toBe('MISS FITS BOUTIQUE')
  })

  it('reverts on escape without saving', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /brand name/i }))
    const input = screen.getByRole('textbox', { name: 'Brand name' })
    fireEvent.change(input, { target: { value: 'Nope' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.getByRole('button', { name: /brand name/i })).toHaveTextContent('DOCKET')
    expect(localStorage.getItem('docket.brandName')).toBeNull()
  })
})

describe('demo banner (no PocketBase configured)', () => {
  it('shows a visible demo-data banner when VITE_POCKETBASE_URL is unset', () => {
    render(<App />)
    const banner = screen.getByTestId('demo-banner')
    expect(banner).toHaveTextContent('Demo data')
    expect(banner).toHaveTextContent('PocketBase not connected')
  })
})

describe('EmptyState', () => {
  it('offers create on the no-data state', () => {
    const onCreate = vi.fn()
    render(<EmptyState mode="no-data" onCreate={onCreate} onResetFilter={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'New Consignment' }))
    expect(onCreate).toHaveBeenCalled()
  })

  it('offers reset on the filtered state', () => {
    const onReset = vi.fn()
    render(<EmptyState mode="filtered" onCreate={() => {}} onResetFilter={onReset} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show All Consignments' }))
    expect(onReset).toHaveBeenCalled()
  })
})
