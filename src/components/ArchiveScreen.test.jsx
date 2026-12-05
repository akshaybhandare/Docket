import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ArchiveScreen } from './ArchiveScreen'

const ARCHIVED = [
  {
    id: 'AT-900',
    customer: 'Meera Kapoor',
    deadline: '2026-11-01',
    archived: true,
    readyAt: '2026-11-28T09:00:00.000Z',
    archivedAt: '2026-12-01T10:00:00.000Z',
    orders: [
      { id: 'o-1', title: 'Zari Silk Blouse', note: 'gold border on sleeves', status: 'FINISHED' },
      { id: 'o-2', title: 'Anarkali Suit', note: 'mint lining', status: 'FINISHED' },
    ],
  },
  {
    id: 'AT-901',
    customer: 'Rhea Malhotra',
    deadline: '2026-10-20',
    archived: true,
    readyAt: '2026-10-18T09:00:00.000Z',
    archivedAt: '2026-11-15T10:00:00.000Z',
    orders: [{ id: 'o-3', title: 'Lehenga Skirt', note: 'gota work', status: 'FINISHED' }],
  },
  {
    id: 'AT-902',
    customer: 'Meera Kapoor',
    deadline: '2026-09-15',
    archived: true,
    readyAt: null,
    archivedAt: '2026-10-01T10:00:00.000Z',
    orders: [{ id: 'o-4', title: 'Kurta Set', note: 'cotton pintucks', status: 'FINISHED' }],
  },
]

function setup({ rows = ARCHIVED, load } = {}) {
  const loadArchived = vi.fn(load ?? (() => Promise.resolve(rows)))
  const onOpen = vi.fn()
  const onRestore = vi.fn(() => Promise.resolve(true))
  render(<ArchiveScreen loadArchived={loadArchived} onOpen={onOpen} onRestore={onRestore} />)
  return { loadArchived, onOpen, onRestore }
}

describe('ArchiveScreen (L6)', () => {
  it('loads and renders archived rows with id, counts, and dates', async () => {
    setup()

    const row = await screen.findByTestId('archive-row-AT-900')
    expect(within(row).getByText('Meera Kapoor')).toBeInTheDocument()
    expect(within(row).getByText('#AT-900')).toBeInTheDocument()
    expect(within(row).getByText(/2 pieces/)).toBeInTheDocument()
    expect(within(row).getByText('Nov 28')).toBeInTheDocument()
    expect(within(row).getByText('Dec 01')).toBeInTheDocument()
  })

  it('filters by free text across customer, id, garment title, and notes', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByTestId('archive-row-AT-900')
    const search = screen.getByLabelText('Search archive')

    await user.type(search, 'lehenga')
    expect(screen.getByTestId('archive-row-AT-901')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-900')).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'gold border')
    expect(screen.getByTestId('archive-row-AT-900')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-901')).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'AT-902')
    expect(screen.getByTestId('archive-row-AT-902')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-900')).not.toBeInTheDocument()
  })

  it('filters by customer selector', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByTestId('archive-row-AT-900')

    await user.selectOptions(screen.getByLabelText('Customer'), 'Meera Kapoor')

    expect(screen.getByTestId('archive-row-AT-900')).toBeInTheDocument()
    expect(screen.getByTestId('archive-row-AT-902')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-901')).not.toBeInTheDocument()
  })

  it('filters by archived date range and resets with Clear filters', async () => {
    setup()
    await screen.findByTestId('archive-row-AT-900')

    fireEvent.change(screen.getByLabelText('Archived from'), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText('Archived to'), { target: { value: '2026-11-30' } })

    expect(screen.getByTestId('archive-row-AT-901')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-900')).not.toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-902')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(screen.getByTestId('archive-row-AT-900')).toBeInTheDocument()
    expect(screen.getByTestId('archive-row-AT-901')).toBeInTheDocument()
    expect(screen.getByTestId('archive-row-AT-902')).toBeInTheDocument()
  })

  it('shows the workshop-voice empty state when nothing is archived', async () => {
    setup({ rows: [] })
    expect(
      await screen.findByText('The archive is empty — finished work lands here after you archive it.')
    ).toBeInTheDocument()
  })

  it('shows a filtered empty state when filters match nothing', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByTestId('archive-row-AT-900')

    await user.type(screen.getByLabelText('Search archive'), 'no such garment')

    expect(await screen.findByText('No archived consignments match these filters.')).toBeInTheDocument()
  })

  it('shows an error state with a retry when loading fails', async () => {
    const loadArchived = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([ARCHIVED[0]])
    render(
      <ArchiveScreen
        loadArchived={loadArchived}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
      />
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the archive.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('archive-row-AT-900')).toBeInTheDocument()
  })

  it('opens a row and restores it to the active board', async () => {
    const user = userEvent.setup()
    const { onOpen, onRestore } = setup()

    const row = await screen.findByTestId('archive-row-AT-900')
    await user.click(within(row).getByRole('button', { name: 'Open' }))
    expect(onOpen).toHaveBeenCalledWith('AT-900')

    await user.click(within(row).getByRole('button', { name: 'Restore to active' }))
    await waitFor(() => expect(onRestore).toHaveBeenCalledWith('AT-900'))
    await waitFor(() => expect(screen.queryByTestId('archive-row-AT-900')).not.toBeInTheDocument())
  })

  it('removes the remaining count when an archived row is restored', async () => {
    setup()
    await screen.findByTestId('archive-row-AT-900')
    expect(screen.getByText('3 of 3 records')).toBeInTheDocument()

    fireEvent.click(within(screen.getByTestId('archive-row-AT-900')).getByRole('button', {
      name: 'Restore to active',
    }))

    await waitFor(() => expect(screen.getByText('2 of 2 records')).toBeInTheDocument())
  })
})

describe('ArchiveScreen paging (T3)', () => {
  const pageOne = [ARCHIVED[0], ARCHIVED[1]]
  const pageTwo = [ARCHIVED[2]]

  function pagedLoader() {
    return vi.fn((page = 1) =>
      Promise.resolve(
        page === 1
          ? { items: pageOne, total: 3, page: 1, perPage: 2 }
          : { items: pageTwo, total: 3, page: 2, perPage: 2 }
      )
    )
  }

  it('renders the first page and loads the next page with Load more', async () => {
    const user = userEvent.setup()
    const loadArchived = pagedLoader()
    render(
      <ArchiveScreen
        loadArchived={loadArchived}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
      />
    )

    await screen.findByTestId('archive-row-AT-900')
    expect(screen.getByTestId('archive-row-AT-901')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-902')).not.toBeInTheDocument()
    // Count comes from the server total, not the loaded length.
    expect(screen.getByText('2 of 3 records')).toBeInTheDocument()

    const loadMore = screen.getByRole('button', { name: /Load more/ })
    expect(loadMore).toHaveClass('min-h-[44px]')
    await user.click(loadMore)

    expect(await screen.findByTestId('archive-row-AT-902')).toBeInTheDocument()
    expect(loadArchived).toHaveBeenLastCalledWith(2)
    expect(screen.getByText('3 of 3 records')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Load more/ })).not.toBeInTheDocument()
  })

  it('filters over every loaded page, not just the first', async () => {
    const user = userEvent.setup()
    render(
      <ArchiveScreen
        loadArchived={pagedLoader()}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
      />
    )

    await screen.findByTestId('archive-row-AT-900')
    await user.click(screen.getByRole('button', { name: /Load more/ }))
    await screen.findByTestId('archive-row-AT-902')

    await user.type(screen.getByLabelText('Search archive'), 'cotton pintucks')

    expect(screen.getByTestId('archive-row-AT-902')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-900')).not.toBeInTheDocument()
    expect(screen.queryByTestId('archive-row-AT-901')).not.toBeInTheDocument()
  })

  it('shows a loading state on the Load more control', async () => {
    const user = userEvent.setup()
    let resolvePageTwo
    const loadArchived = vi.fn((page = 1) =>
      page === 1
        ? Promise.resolve({ items: pageOne, total: 3, page: 1, perPage: 2 })
        : new Promise((resolve) => {
            resolvePageTwo = resolve
          })
    )

    render(
      <ArchiveScreen
        loadArchived={loadArchived}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
      />
    )

    await screen.findByTestId('archive-row-AT-900')
    await user.click(screen.getByRole('button', { name: /Load more/ }))

    const loading = screen.getByRole('button', { name: 'Load more archived consignments' })
    expect(loading).toBeDisabled()
    expect(loading).toHaveTextContent('Loading')

    resolvePageTwo({ items: pageTwo, total: 3, page: 2, perPage: 2 })
    expect(await screen.findByTestId('archive-row-AT-902')).toBeInTheDocument()
  })

  it('reconciles scoped realtime create/update/delete events', async () => {
    const { rerender } = render(
      <ArchiveScreen
        loadArchived={vi.fn(() => Promise.resolve({ items: pageOne, total: 2, page: 1, perPage: 2 }))}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
      />
    )

    await screen.findByTestId('archive-row-AT-900')

    rerender(
      <ArchiveScreen
        loadArchived={vi.fn(() => Promise.resolve({ items: pageOne, total: 2, page: 1, perPage: 2 }))}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
        realtimeEvent={{
          seq: 1,
          action: 'update',
          consignment: { id: 'AT-900', customer: 'Meera Kapoor Updated', archived: true, orders: [] },
        }}
      />
    )
    expect(
      await within(screen.getByTestId('archive-row-AT-900')).findByText('Meera Kapoor Updated')
    ).toBeInTheDocument()

    rerender(
      <ArchiveScreen
        loadArchived={vi.fn(() => Promise.resolve({ items: pageOne, total: 2, page: 1, perPage: 2 }))}
        onOpen={vi.fn()}
        onRestore={vi.fn(() => Promise.resolve(true))}
        realtimeEvent={{ seq: 2, action: 'delete', consignment: { id: 'AT-901' } }}
      />
    )
    await waitFor(() => expect(screen.queryByTestId('archive-row-AT-901')).not.toBeInTheDocument())
    expect(screen.getByText('1 of 1 records')).toBeInTheDocument()
  })
})
