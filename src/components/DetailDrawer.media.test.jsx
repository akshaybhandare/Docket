import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DetailDrawer } from './DetailDrawer'

function mediaDetail(overrides = {}) {
  return {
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
        photos: ['front.jpg', 'back.jpg'],
        photoMeta: { 'front.jpg': 'Front detail', 'back.jpg': '' },
      },
    ],
    ...overrides,
  }
}

function renderDrawer(props = {}) {
  return render(
    <DetailDrawer
      consignmentId="c1"
      onClose={() => {}}
      fetchDetail={vi.fn(() => Promise.resolve(mediaDetail()))}
      {...props}
    />
  )
}

describe('DetailDrawer photo captions (P5)', () => {
  it('shows the stored caption under the enlarged preview', async () => {
    renderDrawer({ savePhotoCaption: vi.fn() })

    await screen.findByText('Blouse')
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('Front detail')
    expect(screen.getByRole('button', { name: 'Edit caption for front.jpg' })).toBeInTheDocument()
  })

  it('falls back to the filename when the caption is empty', async () => {
    renderDrawer({ savePhotoCaption: vi.fn() })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Show back.jpg' }))

    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('back.jpg')
  })

  it('saves a caption optimistically and closes the inline editor', async () => {
    let resolveSave
    const savePhotoCaption = vi.fn(
      () => new Promise((resolve) => (resolveSave = resolve))
    )
    renderDrawer({ savePhotoCaption })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption for front.jpg' }))
    fireEvent.change(screen.getByLabelText('Caption for front.jpg'), {
      target: { value: '  New caption  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save caption' }))

    // Optimistic: the caption line updates before the request settles.
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('New caption')
    await waitFor(() =>
      expect(savePhotoCaption).toHaveBeenCalledWith('o1', 'front.jpg', 'New caption')
    )

    resolveSave({ id: 'p1', filename: 'front.jpg', caption: 'New caption', sort: 0 })
    await waitFor(() =>
      expect(screen.queryByLabelText('Caption for front.jpg')).not.toBeInTheDocument()
    )
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('New caption')
  })

  it('discards the draft on Cancel without saving', async () => {
    const savePhotoCaption = vi.fn()
    renderDrawer({ savePhotoCaption })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption for front.jpg' }))
    fireEvent.change(screen.getByLabelText('Caption for front.jpg'), {
      target: { value: 'Unsaved' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(savePhotoCaption).not.toHaveBeenCalled()
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('Front detail')
  })

  it('rolls back and reports an error when the save fails', async () => {
    const savePhotoCaption = vi.fn(() => Promise.reject(new Error('boom')))
    renderDrawer({ savePhotoCaption })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Edit caption for front.jpg' }))
    fireEvent.change(screen.getByLabelText('Caption for front.jpg'), {
      target: { value: 'Will fail' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save caption' }))

    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('Will fail')
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Could not save the caption.')
    )
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('Front detail')
  })

  it('hides the caption editor when no save handler is provided', async () => {
    renderDrawer()

    await screen.findByText('Blouse')
    expect(screen.getByTestId('photo-caption-o1')).toHaveTextContent('Front detail')
    expect(
      screen.queryByRole('button', { name: 'Edit caption for front.jpg' })
    ).not.toBeInTheDocument()
  })
})

describe('DetailDrawer photo lightbox (P5)', () => {
  it('opens the full-screen viewer from the enlarged preview and navigates within the order', async () => {
    renderDrawer({ savePhotoCaption: vi.fn() })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'View front.jpg full screen' }))

    const dialog = screen.getByRole('dialog', { name: /photo viewer/i })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(within(dialog).getByText('Front detail')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next photo' }))
    expect(within(dialog).getByText('back.jpg')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next photo' }))
    expect(within(dialog).getByText('Front detail')).toBeInTheDocument()
  })

  it('closes on Escape without closing the drawer', async () => {
    renderDrawer({ savePhotoCaption: vi.fn() })

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'View front.jpg full screen' }))
    expect(screen.getByTestId('photo-lightbox')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })

    await waitFor(() =>
      expect(screen.queryByTestId('photo-lightbox')).not.toBeInTheDocument()
    )
    expect(screen.getByTestId('detail-drawer')).toBeInTheDocument()
  })

  it('closes on a backdrop click and restores focus to the preview trigger', async () => {
    renderDrawer({ savePhotoCaption: vi.fn() })

    await screen.findByText('Blouse')
    const trigger = screen.getByRole('button', { name: 'View front.jpg full screen' })
    trigger.focus()
    fireEvent.click(trigger)

    expect(screen.getByRole('button', { name: 'Close photo viewer' })).toHaveFocus()

    fireEvent.click(screen.getByTestId('photo-lightbox'))

    await waitFor(() =>
      expect(screen.queryByTestId('photo-lightbox')).not.toBeInTheDocument()
    )
    expect(trigger).toHaveFocus()
  })
})
