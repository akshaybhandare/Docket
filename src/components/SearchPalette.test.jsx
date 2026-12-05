import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { searchAll } from '../lib/search'
import { SearchPalette } from './SearchPalette'

const CUSTOMERS = [
  { id: 'c1', name: 'Rhea Malhotra', phone: '98765 43210', updated: '2026-12-01T09:00:00.000Z' },
  { id: 'c2', name: 'Meera Kapoor', phone: '91234 56789', updated: '2026-12-04T09:00:00.000Z' },
]

const CONSIGNMENTS = [
  {
    id: 'AT-101',
    customer: 'Rhea Malhotra',
    customerRecord: 'c1',
    archived: false,
    updated: '2026-12-03T09:00:00.000Z',
    profileText: 'prefers zari and gold work',
    consignmentText: 'gold border on sleeves',
    orders: [{ id: 'o1', title: 'Zari Silk Blouse', note: 'deep V neckline', photoCaptions: ['gold zari border'] }],
  },
  {
    id: 'AT-090',
    customer: 'Rhea Malhotra',
    customerRecord: 'c1',
    archived: true,
    archivedAt: '2026-11-10T09:00:00.000Z',
    updated: '2026-11-10T09:00:00.000Z',
    consignmentText: 'zari repair finished',
    orders: [],
  },
]

function searchGroups(query) {
  return searchAll({ customers: CUSTOMERS, consignments: CONSIGNMENTS, query }).groups
}

function makeItem(id, primary, extra = {}) {
  return {
    id,
    groupId: 'consignments',
    primary,
    secondary: `#${id}`,
    consignmentId: id,
    highlight: { primary: [], secondary: [] },
    target: { kind: 'consignment', consignmentId: id },
    ...extra,
  }
}

function harness({ groups = searchGroups('zari'), query = 'zari', initialOpen = true, loading = false, onSelect = vi.fn() } = {}) {
  function Harness() {
    const [open, setOpen] = useState(initialOpen)
    const [activeIndex, setActiveIndex] = useState(0)

    return (
      <div>
        <button type="button" onClick={() => setOpen(true)}>
          Open search
        </button>
        <SearchPalette
          open={open}
          onClose={() => setOpen(false)}
          groups={groups}
          activeIndex={activeIndex}
          onActiveChange={setActiveIndex}
          onSelect={(item) => {
            onSelect(item)
            setOpen(false)
          }}
          query={query}
          loading={loading}
        />
      </div>
    )
  }

  return render(<Harness />)
}

describe('SearchPalette (S2)', () => {
  it('renders nothing while closed', () => {
    render(
      <SearchPalette
        open={false}
        onClose={vi.fn()}
        groups={[]}
        activeIndex={0}
        onActiveChange={vi.fn()}
        onSelect={vi.fn()}
      />
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens as a labelled dialog with the search input focused and listbox wired', () => {
    harness()

    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument()
    const input = screen.getByRole('combobox', { name: 'Search' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('zari')

    const options = screen.getAllByRole('option')
    expect(options.length).toBeGreaterThan(0)
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id)
    expect(screen.getAllByRole('listbox').length).toBeGreaterThan(0)
  })

  it('keeps interactive controls outside every listbox (aria-required-children)', () => {
    const all = Array.from({ length: 10 }, (_, index) => makeItem(`AT-${300 + index}`, `Rhea piece ${index}`))
    harness({
      groups: [{ id: 'consignments', label: 'Consignments', items: all, allItems: all, total: 10 }],
      query: 'rhea',
    })

    const listboxes = screen.getAllByRole('listbox')
    expect(listboxes.length).toBeGreaterThan(0)
    for (const listbox of listboxes) {
      expect(within(listbox).queryAllByRole('button')).toHaveLength(0)
      expect(within(listbox).getAllByRole('option').length).toBeGreaterThan(0)
    }
    expect(screen.getByRole('button', { name: 'Show all 10' })).toBeInTheDocument()
  })

  it('collapses expanded groups when the query changes', () => {
    const all = Array.from({ length: 10 }, (_, index) => makeItem(`AT-${300 + index}`, `Rhea piece ${index}`))
    const groups = [{ id: 'consignments', label: 'Consignments', items: all, allItems: all, total: 10 }]
    const props = {
      open: true,
      onClose: vi.fn(),
      groups,
      activeIndex: 0,
      onActiveChange: vi.fn(),
      onSelect: vi.fn(),
    }

    const { rerender } = render(<SearchPalette {...props} query="rhea" />)
    fireEvent.click(screen.getByRole('button', { name: 'Show all 10' }))
    expect(screen.getAllByRole('option')).toHaveLength(10)

    rerender(<SearchPalette {...props} query="rhea m" />)

    expect(screen.getAllByRole('option')).toHaveLength(8)
    expect(screen.getByRole('button', { name: 'Show all 10' })).toBeInTheDocument()
  })

  it('collapses expanded groups when the palette is reopened', () => {
    const all = Array.from({ length: 10 }, (_, index) => makeItem(`AT-${300 + index}`, `Rhea piece ${index}`))
    const groups = [{ id: 'consignments', label: 'Consignments', items: all, allItems: all, total: 10 }]
    const props = {
      onClose: vi.fn(),
      groups,
      activeIndex: 0,
      onActiveChange: vi.fn(),
      onSelect: vi.fn(),
      query: 'rhea',
    }

    const { rerender } = render(<SearchPalette {...props} open />)
    fireEvent.click(screen.getByRole('button', { name: 'Show all 10' }))
    expect(screen.getAllByRole('option')).toHaveLength(10)

    rerender(<SearchPalette {...props} open={false} />)
    rerender(<SearchPalette {...props} open />)

    expect(screen.getAllByRole('option')).toHaveLength(8)
    expect(screen.getByRole('button', { name: 'Show all 10' })).toBeInTheDocument()
  })

  it('renders grouped, highlighted results with an ARCHIVED stamp', () => {
    const groups = [
      ...searchGroups('rhea').filter((group) => group.id === 'customers'),
      ...searchGroups('zari').filter((group) => group.id !== 'customers'),
    ]
    const { container } = harness({ groups, query: 'zari' })

    expect(screen.getByText('CUSTOMERS')).toBeInTheDocument()
    expect(screen.getByText('CONSIGNMENTS')).toBeInTheDocument()
    expect(screen.getByText('GARMENTS')).toBeInTheDocument()

    expect(container.querySelectorAll('mark').length).toBeGreaterThan(0)
    const archived = screen.getByText('ARCHIVED').closest('[role="option"]')
    expect(archived).toHaveTextContent('zari repair finished')
    expect(within(archived).getByText('ARCHIVED')).toBeInTheDocument()
  })

  it('caps a group at 8 and expands it with Show all N', async () => {
    const user = userEvent.setup()
    const all = Array.from({ length: 10 }, (_, index) => makeItem(`AT-${300 + index}`, `Rhea piece ${index}`))
    const groups = [
      {
        id: 'consignments',
        label: 'Consignments',
        items: all,
        allItems: all,
        total: all.length,
      },
    ]

    harness({ groups, query: 'rhea' })

    expect(screen.getAllByRole('option')).toHaveLength(8)
    expect(screen.getByText('10 results in 1 group')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all 10' }))

    expect(screen.getAllByRole('option')).toHaveLength(10)
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument()
  })

  it('moves across groups with arrow keys, skipping group labels, and wraps', async () => {
    const user = userEvent.setup()
    const groups = [
      {
        id: 'customers',
        label: 'Customers',
        items: [
          makeItem('c1', 'Rhea', { groupId: 'customers', secondary: '' }),
          makeItem('c2', 'Meera', { groupId: 'customers', secondary: '' }),
        ],
        allItems: [],
        total: 2,
      },
      {
        id: 'consignments',
        label: 'Consignments',
        items: [makeItem('AT-101', 'Rhea consignment'), makeItem('AT-102', 'Meera consignment')],
        allItems: [],
        total: 2,
      },
    ]
    groups[0].allItems = groups[0].items
    groups[1].allItems = groups[1].items

    harness({ groups, query: 'rhea' })
    const input = screen.getByRole('combobox', { name: 'Search' })
    const activeId = () => input.getAttribute('aria-activedescendant')

    expect(activeId()).toBe(screen.getByRole('option', { name: 'Rhea' }).id)

    await user.keyboard('{ArrowDown}')
    expect(activeId()).toBe(screen.getByRole('option', { name: 'Meera' }).id)

    await user.keyboard('{ArrowDown}')
    expect(activeId()).toBe(screen.getByRole('option', { name: /Rhea consignment/ }).id)
    expect(screen.getByRole('option', { name: /Rhea consignment/ })).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowUp}')
    await user.keyboard('{ArrowUp}')
    expect(activeId()).toBe(screen.getByRole('option', { name: 'Rhea' }).id)

    await user.keyboard('{ArrowUp}')
    expect(activeId()).toBe(screen.getByRole('option', { name: /Meera consignment/ }).id)
  })

  it('selects the active item with Enter', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    harness({ onSelect })

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect.mock.calls[0][0]).toMatchObject({ id: 'o1', groupId: 'garments' })
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    harness()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('wraps Tab focus within the palette', async () => {
    const user = userEvent.setup()
    const all = Array.from({ length: 10 }, (_, index) => makeItem(`AT-${300 + index}`, `Rhea piece ${index}`))
    harness({
      groups: [{ id: 'consignments', label: 'Consignments', items: all, allItems: all, total: 10 }],
      query: 'rhea',
    })

    const showAll = screen.getByRole('button', { name: 'Show all 10' })
    showAll.focus()
    expect(showAll).toHaveFocus()

    await user.tab()

    expect(screen.getByRole('combobox', { name: 'Search' })).toHaveFocus()
  })

  it('announces the result count through an aria-live status', () => {
    harness()
    expect(screen.getByRole('status')).toHaveTextContent(/results in \d+ groups?/)
  })

  it('shows a workshop-voice empty state when nothing matches', () => {
    harness({ groups: searchGroups('no-such-piece'), query: 'no-such-piece' })

    expect(screen.getByText(/No pieces match/)).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('shows the archived loading state', () => {
    harness({ loading: true })
    expect(screen.getByRole('status')).toHaveTextContent('Loading archived records')
  })

  it('closes when the backdrop is clicked', () => {
    const onClose = vi.fn()
    render(
      <SearchPalette
        open
        onClose={onClose}
        groups={searchGroups('zari')}
        activeIndex={0}
        onActiveChange={vi.fn()}
        onSelect={vi.fn()}
      />
    )

    fireEvent.mouseDown(screen.getByTestId('search-palette-backdrop'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('restores focus to the trigger after closing', async () => {
    const user = userEvent.setup()
    harness({ initialOpen: false })

    const trigger = screen.getByRole('button', { name: 'Open search' })
    await user.click(trigger)
    expect(screen.getByRole('combobox', { name: 'Search' })).toHaveFocus()

    await user.keyboard('{Escape}')

    await waitFor(() => expect(trigger).toHaveFocus())
  })
})
