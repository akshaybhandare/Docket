import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OrderEditRow } from './OrderEditRow'

const order = () => ({
  key: 'k1',
  id: 'o1',
  title: 'Blouse',
  note: 'Gold border',
  status: 'IN_PROGRESS',
  deadline: '2099-01-01',
  photos: [],
})

function setup(overrides = {}) {
  const onChange = vi.fn()
  const onMove = vi.fn()
  const onRemove = vi.fn()
  render(
    <OrderEditRow
      order={order()}
      index={1}
      count={3}
      onChange={onChange}
      onMove={onMove}
      onRemove={onRemove}
      {...overrides}
    />
  )
  return { onChange, onMove, onRemove }
}

describe('OrderEditRow', () => {
  it('renders the garment fields with current values', () => {
    setup()

    expect(screen.getByLabelText('Garment 2 title')).toHaveValue('Blouse')
    expect(screen.getByLabelText('Garment 2 status')).toHaveValue('IN_PROGRESS')
    expect(screen.getByLabelText('Garment 2 deadline')).toHaveValue('2099-01-01')
    expect(screen.getByLabelText('Garment 2 stitching notes')).toHaveValue('Gold border')
  })

  it('reports field edits with the changed field only', () => {
    const { onChange } = setup()

    fireEvent.change(screen.getByLabelText('Garment 2 title'), { target: { value: 'Kurta' } })
    expect(onChange).toHaveBeenCalledWith({ title: 'Kurta' })

    fireEvent.change(screen.getByLabelText('Garment 2 status'), { target: { value: 'FINISHED' } })
    expect(onChange).toHaveBeenCalledWith({ status: 'FINISHED' })

    fireEvent.change(screen.getByLabelText('Garment 2 deadline'), {
      target: { value: '2099-02-02' },
    })
    expect(onChange).toHaveBeenCalledWith({ deadline: '2099-02-02' })

    fireEvent.change(screen.getByLabelText('Garment 2 stitching notes'), {
      target: { value: 'Pintucks' },
    })
    expect(onChange).toHaveBeenCalledWith({ note: 'Pintucks' })
  })

  it('calls onMove for move up/down and onRemove for remove', () => {
    const { onMove, onRemove } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Move up Blouse' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move down Blouse' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Blouse' }))

    expect(onMove).toHaveBeenNthCalledWith(1, 'up')
    expect(onMove).toHaveBeenNthCalledWith(2, 'down')
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('disables Move up on the first row and Move down on the last row', () => {
    const first = setup({ index: 0, count: 3 })
    expect(screen.getByRole('button', { name: 'Move up Blouse' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move down Blouse' })).toBeEnabled()
    first.onMove.mockClear()

    document.body.innerHTML = ''
    render(
      <OrderEditRow
        order={order()}
        index={2}
        count={3}
        onChange={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Move up Blouse' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Move down Blouse' })).toBeDisabled()
  })

  it('reorders with the keyboard (Enter on Move down)', async () => {
    const user = userEvent.setup()
    const { onMove } = setup()

    screen.getByRole('button', { name: 'Move down Blouse' }).focus()
    await user.keyboard('{Enter}')

    expect(onMove).toHaveBeenCalledWith('down')
  })

  it('labels a blank new row by its position', () => {
    render(
      <OrderEditRow
        order={{ key: 'new-1', id: null, title: '', note: '', status: 'YET_TO_START', deadline: '' }}
        index={2}
        count={3}
        onChange={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />
    )
    expect(screen.getByLabelText('Garment 3 title')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Remove garment 3' })).toBeInTheDocument()
  })
})
