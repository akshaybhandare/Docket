import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DetailDrawer } from './DetailDrawer'

const detail = () => ({
  id: 'c1',
  customer: 'Client',
  deadline: '2099-01-01',
  archived: false,
  orders: [
    {
      id: 'o1',
      title: 'Blouse',
      note: '',
      status: 'IN_PROGRESS',
      deadline: null,
      photos: ['old.png'],
    },
  ],
})

beforeEach(() => {
  localStorage.clear()
})

describe('DetailDrawer photo management (R-016)', () => {
  it('uploads via handler with existing filenames and appends locally without refetch', async () => {
    const fetchDetail = vi.fn(() => Promise.resolve(detail()))
    const uploadPhotos = vi.fn(() => Promise.resolve(['old.png', 'new.png']))
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={fetchDetail}
        uploadPhotos={uploadPhotos}
        removePhoto={vi.fn()}
      />
    )

    await screen.findByText('Blouse')
    expect(fetchDetail).toHaveBeenCalledTimes(1)

    const file = new File(['x'], 'new.png', { type: 'image/png' })
    const zone = within(screen.getByTestId('detail-drawer')).getByRole('button', {
      name: /Drop reference photos/,
    })
    fireEvent.drop(zone, { dataTransfer: { files: [file] } })

    await waitFor(() => expect(uploadPhotos).toHaveBeenCalledWith('o1', [file], ['old.png']))
    await waitFor(() => {
      expect(screen.getByLabelText('Remove photo new.png')).toBeInTheDocument()
    })
    expect(fetchDetail).toHaveBeenCalledTimes(1)
  })

  it('removes via handler with remaining list and drops it locally without refetch', async () => {
    const fetchDetail = vi.fn(() => Promise.resolve(detail()))
    const removePhoto = vi.fn(() => Promise.resolve([]))
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={fetchDetail}
        uploadPhotos={vi.fn()}
        removePhoto={removePhoto}
      />
    )

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByLabelText('Remove photo old.png'))

    await waitFor(() => expect(removePhoto).toHaveBeenCalledWith('o1', 'old.png', ['old.png']))
    await waitFor(() => {
      expect(screen.queryByLabelText('Remove photo old.png')).not.toBeInTheDocument()
    })
    expect(fetchDetail).toHaveBeenCalledTimes(1)
  })

  it('stays read-only when photo handlers are not provided (fixtures mode)', async () => {
    render(<DetailDrawer consignmentId="c1" onClose={() => {}} fetchDetail={vi.fn(() => Promise.resolve(detail()))} />)

    await screen.findByText('Blouse')
    expect(screen.queryByRole('button', { name: /Drop reference photos/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Remove photo old.png')).not.toBeInTheDocument()
  })

  it('surfaces an error when the upload fails', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
        uploadPhotos={vi.fn(() => Promise.reject(new Error('boom')))}
        removePhoto={vi.fn()}
      />
    )

    await screen.findByText('Blouse')
    const zone = within(screen.getByTestId('detail-drawer')).getByRole('button', {
      name: /Drop reference photos/,
    })
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['x'], 'n.png', { type: 'image/png' })] } })

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Could not update photos.')
    })
  })
})
