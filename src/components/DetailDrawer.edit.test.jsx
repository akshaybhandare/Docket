import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DetailDrawer } from './DetailDrawer'

const PROFILE_LABEL = 'CUSTOMER PROFILE · REMEMBERED'
const CONSIGNMENT_LABEL = 'THIS CONSIGNMENT'

const detail = (overrides = {}) => ({
  id: 'c1',
  customer: 'Client',
  customerRecord: 'cust1',
  profileText: 'Bust 36, waist 28',
  consignmentText: 'Slim fit, deep back',
  deadline: '2099-01-01',
  archived: false,
  orders: [
    {
      id: 'o1',
      title: 'Blouse',
      note: 'Gold border',
      status: 'IN_PROGRESS',
      deadline: null,
      photos: [],
      position: 0,
    },
  ],
  ...overrides,
})

function renderDrawer(props = {}) {
  return render(
    <DetailDrawer
      consignmentId="c1"
      onClose={() => {}}
      fetchDetail={() => Promise.resolve(detail())}
      {...props}
    />
  )
}

async function openEdit() {
  await screen.findByText('Blouse')
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
}

beforeEach(() => {
  localStorage.clear()
})

describe('DetailDrawer edit mode — consignment fields (E4)', () => {
  it('shows Edit only when a save handler is provided', async () => {
    const { unmount } = renderDrawer()
    await screen.findByText('Blouse')
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    unmount()

    renderDrawer({ saveEdit: vi.fn(async () => detail()) })
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('opens edit mode with the current batch fields', async () => {
    renderDrawer({ saveEdit: vi.fn(async () => detail()) })
    await openEdit()

    expect(screen.getByLabelText('Customer')).toHaveValue('Client')
    expect(screen.getByLabelText('Phone')).toHaveValue('')
    expect(screen.getByLabelText('Consignment deadline')).toHaveValue('2099-01-01')
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveValue('Slim fit, deep back')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('does not duplicate the customer profile control', async () => {
    renderDrawer({ saveEdit: vi.fn(async () => detail()), saveCustomerProfile: vi.fn() })
    await openEdit()

    expect(screen.getAllByLabelText(PROFILE_LABEL)).toHaveLength(1)
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveAttribute('readonly')
  })

  it('is editable for an archived consignment', async () => {
    const saveEdit = vi.fn(async () => detail({ archived: true }))
    renderDrawer({
      fetchDetail: () => Promise.resolve(detail({ archived: true })),
      saveEdit,
    })
    await openEdit()
    expect(screen.getByLabelText('Customer')).toHaveValue('Client')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('saves trimmed batch fields and exits edit mode', async () => {
    const lookupCustomer = vi.fn(async () => ({
      status: 'name',
      customer: { id: 'cust1', name: 'Client', phone: '', profileText: 'Bust 36, waist 28' },
      matches: [],
    }))
    const saveEdit = vi.fn(async () => detail({ customer: 'Meera Kapoor', deadline: '2099-02-02' }))
    renderDrawer({ saveEdit, lookupCustomer })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: '  Meera Kapoor  ' } })
    await screen.findByText(/Matched Client/)
    fireEvent.change(screen.getByLabelText('Consignment deadline'), {
      target: { value: '2099-02-02' },
    })
    fireEvent.change(screen.getByLabelText(CONSIGNMENT_LABEL), {
      target: { value: '  Boat neck  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(saveEdit).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({
          customer: 'Meera Kapoor',
          deadline: '2099-02-02',
          consignmentText: 'Boat neck',
          customerRecord: 'cust1',
        })
      )
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument())
  })

  it('blocks save and names the first missing field', async () => {
    const saveEdit = vi.fn(async () => detail())
    renderDrawer({ saveEdit })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Customer name is required.')
    expect(saveEdit).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Meera' } })
    fireEvent.change(screen.getByLabelText('Consignment deadline'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Consignment deadline is required.'
    )
    expect(saveEdit).not.toHaveBeenCalled()
  })

  it('cancels immediately when nothing changed', async () => {
    const saveEdit = vi.fn(async () => detail())
    renderDrawer({ saveEdit })
    await openEdit()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(saveEdit).not.toHaveBeenCalled()
  })

  it('confirms before discarding dirty changes', async () => {
    const user = userEvent.setup()
    const saveEdit = vi.fn(async () => detail())
    renderDrawer({ saveEdit })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Changed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByText('Discard unsaved changes?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByLabelText('Customer')).toHaveValue('Changed')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))

    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByText('Client')).toBeInTheDocument()
    expect(saveEdit).not.toHaveBeenCalled()
    expect(user).toBeDefined()
  })

  it('keeps edit mode and shows an error when saving fails', async () => {
    const saveEdit = vi.fn(async () => {
      throw new Error('network down')
    })
    renderDrawer({ saveEdit })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Meera' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the changes.')
    expect(screen.getByLabelText('Customer')).toHaveValue('Meera')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('uses the typeahead to reassign the customer and refresh the profile text', async () => {
    const lookupCustomer = vi.fn(async () => ({
      status: 'name',
      customer: { id: 'cust2', name: 'Rhea Malhotra', phone: '', profileText: 'Bust 34' },
      matches: [],
    }))
    const saveEdit = vi.fn(async () => detail({ customer: 'Rhea Malhotra' }))
    renderDrawer({ saveEdit, lookupCustomer })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Rhea Malhotra' } })
    await waitFor(() => expect(screen.getByText(/Matched Rhea Malhotra/)).toBeInTheDocument())
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 34')

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(saveEdit).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ customer: 'Rhea Malhotra', customerRecord: 'cust2' })
      )
    )
  })

  it('opens edit mode with the keyboard', async () => {
    const user = userEvent.setup()
    renderDrawer({ saveEdit: vi.fn(async () => detail()) })
    await screen.findByText('Blouse')

    screen.getByRole('button', { name: 'Edit' }).focus()
    await user.keyboard('{Enter}')

    expect(await screen.findByLabelText('Customer')).toHaveValue('Client')
  })

  it('discards on Escape without closing the drawer when dirty', async () => {
    const onClose = vi.fn()
    renderDrawer({ saveEdit: vi.fn(async () => detail()), onClose })
    await openEdit()

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Changed' } })
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.getByText('Discard unsaved changes?')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('renders the drawer edit controls within the drawer dialog', async () => {
    renderDrawer({ saveEdit: vi.fn(async () => detail()) })
    await openEdit()

    const drawer = within(screen.getByTestId('detail-drawer'))
    expect(drawer.getByLabelText('Customer')).toBeInTheDocument()
    expect(drawer.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })
})

const twoOrderDetail = (overrides = {}) =>
  detail({
    orders: [
      {
        id: 'o1',
        title: 'Blouse',
        note: 'Gold border',
        status: 'IN_PROGRESS',
        deadline: null,
        photos: [],
        position: 0,
      },
      {
        id: 'o2',
        title: 'Pants',
        note: 'Wide leg',
        status: 'YET_TO_START',
        deadline: null,
        photos: [],
        position: 1,
      },
    ],
    ...overrides,
  })

function renderTwoOrderDrawer(props = {}) {
  return render(
    <DetailDrawer
      consignmentId="c1"
      onClose={() => {}}
      fetchDetail={() => Promise.resolve(twoOrderDetail())}
      saveEdit={vi.fn(async () => twoOrderDetail())}
      {...props}
    />
  )
}

async function openTwoOrderEdit() {
  await screen.findByText('Blouse')
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
}

describe('DetailDrawer edit mode — order rows (E5)', () => {
  it('renders per-garment fields and move/remove/add controls', async () => {
    renderTwoOrderDrawer()
    await openTwoOrderEdit()

    expect(screen.getByLabelText('Garment 1 title')).toHaveValue('Blouse')
    expect(screen.getByLabelText('Garment 1 status')).toHaveValue('IN_PROGRESS')
    expect(screen.getByLabelText('Garment 2 title')).toHaveValue('Pants')
    expect(screen.getByLabelText('Garment 2 stitching notes')).toHaveValue('Wide leg')
    expect(screen.getByRole('button', { name: 'Move up Blouse' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move down Blouse' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Remove Blouse' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add garment' })).toBeInTheDocument()
  })

  it('adds a garment at the end and saves it as a new row', async () => {
    const saveEdit = vi.fn(async () => twoOrderDetail())
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    fireEvent.click(screen.getByRole('button', { name: 'Add garment' }))
    expect(screen.getByLabelText('Garment 3 title')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Garment 3 title'), { target: { value: 'Scarf' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(saveEdit).toHaveBeenCalled())
    const payload = saveEdit.mock.calls[0][1]
    expect(payload.orders).toHaveLength(3)
    expect(payload.orders[2]).toMatchObject({ id: null, title: 'Scarf', position: 2 })
    expect(payload.removedOrderIds).toEqual([])
  })

  it('removes a garment and reports it as detached', async () => {
    const saveEdit = vi.fn(async () => twoOrderDetail())
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Pants' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(saveEdit).toHaveBeenCalled())
    const payload = saveEdit.mock.calls[0][1]
    expect(payload.orders.map((o) => o.title)).toEqual(['Blouse'])
    expect(payload.removedOrderIds).toEqual(['o2'])
  })

  it('moves a garment up in the draft', async () => {
    const saveEdit = vi.fn(async () => twoOrderDetail())
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    fireEvent.click(screen.getByRole('button', { name: 'Move up Pants' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(saveEdit).toHaveBeenCalled())
    const payload = saveEdit.mock.calls[0][1]
    expect(payload.orders.map((o) => o.title)).toEqual(['Pants', 'Blouse'])
    expect(payload.orders.map((o) => o.position)).toEqual([0, 1])
  })

  it('reorders with the keyboard', async () => {
    const user = userEvent.setup()
    const saveEdit = vi.fn(async () => twoOrderDetail())
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    screen.getByRole('button', { name: 'Move down Blouse' }).focus()
    await user.keyboard('{Enter}')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(saveEdit).toHaveBeenCalled())
    expect(saveEdit.mock.calls[0][1].orders.map((o) => o.title)).toEqual(['Pants', 'Blouse'])
  })

  it('blocks save when every garment title is blank', async () => {
    const saveEdit = vi.fn(async () => twoOrderDetail())
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    fireEvent.change(screen.getByLabelText('Garment 1 title'), { target: { value: '   ' } })
    fireEvent.change(screen.getByLabelText('Garment 2 title'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'At least one garment title is required.'
    )
    expect(saveEdit).not.toHaveBeenCalled()
  })

  it('keeps order edits on screen when the batch save fails', async () => {
    const saveEdit = vi.fn(async () => {
      throw new Error('network down')
    })
    renderTwoOrderDrawer({ saveEdit })
    await openTwoOrderEdit()

    fireEvent.change(screen.getByLabelText('Garment 1 title'), { target: { value: 'Blouse v2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the changes.')
    expect(screen.getByLabelText('Garment 1 title')).toHaveValue('Blouse v2')
  })
})

describe('DetailDrawer focus trap (R-035)', () => {
  it('wraps Tab from the last edit control back to the header Save', async () => {
    renderTwoOrderDrawer()
    await openTwoOrderEdit()

    const drawer = screen.getByTestId('detail-drawer')
    const focusables = [...drawer.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )].filter(
      (el) => !el.disabled && !el.hidden && el.getAttribute('tabindex') !== '-1'
    )
    const last = focusables[focusables.length - 1]
    const save = screen.getByRole('button', { name: 'Save' })

    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })

    expect(document.activeElement).toBe(save)
  })

  it('wraps Shift+Tab from the header Save back to the last edit control', async () => {
    renderTwoOrderDrawer()
    await openTwoOrderEdit()

    const drawer = screen.getByTestId('detail-drawer')
    const focusables = [...drawer.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )].filter(
      (el) => !el.disabled && !el.hidden && el.getAttribute('tabindex') !== '-1'
    )
    const last = focusables[focusables.length - 1]
    const save = screen.getByRole('button', { name: 'Save' })

    save.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(last)
  })
})
