import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DetailDrawer } from './DetailDrawer'
import { CreateModal } from './CreateModal'
import { AttachOrderModal } from './AttachOrderModal'
import { OrderModal } from './OrderModal'
import { SearchPalette } from './SearchPalette'
import { PhotoLightbox } from './PhotoLightbox'

// R3 phone sheets are CSS-first (`max-width: 767px` in index.css). jsdom has no
// layout engine, so these tests pin the stable class hooks the media query
// targets — a missing hook silently switches a sheet back to its desktop
// geometry, which is exactly what we want to catch.
const detail = {
  id: 'c1',
  customer: 'Client',
  customerRecord: null,
  profileText: '',
  consignmentText: '',
  deadline: '2099-01-01',
  archived: false,
  orders: [
    {
      id: 'o1',
      title: 'Blouse',
      note: '',
      status: 'IN_PROGRESS',
      deadline: null,
      photos: [],
    },
  ],
}

describe('phone sheets — class hooks (R3)', () => {
  it('marks the detail drawer as a full-screen sheet with a header, body, and close', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={() => Promise.resolve(detail)}
      />
    )

    await screen.findByText('Blouse')
    const drawer = screen.getByTestId('detail-drawer')
    expect(drawer).toHaveClass('drawer-sheet')
    expect(drawer.querySelector('.drawer-sheet-header')).toBeInTheDocument()
    expect(drawer.querySelector('.drawer-sheet-body')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close drawer' })).toHaveClass(
      'drawer-sheet-close'
    )
  })

  it('marks create/attach/order modals as full-width sheets', () => {
    const create = render(
      <CreateModal onClose={() => {}} onSubmit={() => {}} lookupCustomer={vi.fn()} />
    )
    expect(screen.getByTestId('create-modal')).toHaveClass('sheet-overlay')
    expect(screen.getByRole('dialog', { name: /new bespoke consignment/i })).toHaveClass(
      'sheet-modal'
    )
    expect(screen.getByRole('button', { name: 'Close modal' })).toHaveClass('sheet-close')
    create.unmount()

    render(
      <AttachOrderModal
        order={{ id: 'o1', title: 'Blouse' }}
        consignments={[{ id: 'c1', customer: 'Client', deadline: '2099-01-01' }]}
        onClose={() => {}}
        onAttach={() => {}}
      />
    )
    expect(screen.getByTestId('attach-modal')).toHaveClass('sheet-overlay')
    expect(screen.getByRole('dialog', { name: /attach order/i })).toHaveClass('sheet-modal')
    expect(screen.getByRole('button', { name: 'Close modal' })).toHaveClass('sheet-close')
  })

  it('marks the standalone order modal as a full-width sheet', () => {
    render(<OrderModal onClose={() => {}} onSubmit={() => {}} />)

    expect(screen.getByTestId('order-modal')).toHaveClass('sheet-overlay')
    expect(screen.getByRole('dialog', { name: /new garment order/i })).toHaveClass(
      'sheet-modal'
    )
    expect(screen.getByRole('button', { name: 'Close modal' })).toHaveClass('sheet-close')
  })

  it('stacks create-modal garment rows with dedicated title/deadline/remove hooks', () => {
    render(<CreateModal onClose={() => {}} onSubmit={() => {}} lookupCustomer={vi.fn()} />)

    const rows = document.querySelectorAll('.garment-row')
    expect(rows).toHaveLength(2)
    const first = rows[0]
    expect(first.querySelector('.garment-title')).toBeInTheDocument()
    expect(first.querySelector('.garment-deadline')).toBeInTheDocument()
    expect(first.querySelector('.garment-remove')).toBeInTheDocument()
  })

  it('marks the search palette as a full-screen phone sheet with a close control', () => {
    render(
      <SearchPalette
        open
        onClose={() => {}}
        groups={[]}
        query=""
        onQueryChange={() => {}}
      />
    )

    expect(screen.getByTestId('search-palette-backdrop')).toHaveClass(
      'search-palette-backdrop'
    )
    expect(screen.getByRole('dialog', { name: 'Search' })).toHaveClass('search-palette')
    expect(screen.getByRole('button', { name: 'Close search' })).toHaveClass(
      'search-palette-close'
    )
  })

  it('gives lightbox close/prev/next the shared touch-control hook', () => {
    render(
      <PhotoLightbox
        photos={['front.jpg', 'back.jpg']}
        urlFor={(filename) => `/img/${filename}`}
        onClose={() => {}}
      />
    )

    expect(screen.getByRole('button', { name: 'Close photo viewer' })).toHaveClass(
      'lightbox-control'
    )
    expect(screen.getByRole('button', { name: 'Previous photo' })).toHaveClass(
      'lightbox-control'
    )
    expect(screen.getByRole('button', { name: 'Next photo' })).toHaveClass(
      'lightbox-control'
    )
  })
})
