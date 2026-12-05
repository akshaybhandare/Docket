import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PhotoLightbox } from './PhotoLightbox'

const PHOTOS = ['front.jpg', 'back.jpg', 'sleeve.jpg']
const CAPTIONS = {
  'front.jpg': 'Front detail',
  'back.jpg': '',
  'sleeve.jpg': 'Sleeve close-up',
}

function captionFor(filename) {
  return CAPTIONS[filename] || filename
}

function renderLightbox(overrides = {}) {
  const onClose = vi.fn()
  const utils = render(
    <PhotoLightbox
      photos={PHOTOS}
      initialIndex={0}
      title="Blouse"
      captionFor={captionFor}
      urlFor={(filename) => `/img/${filename}`}
      onClose={onClose}
      {...overrides}
    />
  )
  return { onClose, ...utils }
}

describe('PhotoLightbox', () => {
  it('opens as a labelled modal dialog with the image and caption', () => {
    renderLightbox()

    const dialog = screen.getByRole('dialog', { name: /photo viewer/i })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/front.jpg')
    expect(screen.getByText('Front detail')).toBeInTheDocument()
  })

  it('falls back to the filename when the caption is empty', () => {
    renderLightbox({ initialIndex: 1 })

    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/back.jpg')
    expect(screen.getByText('back.jpg')).toBeInTheDocument()
  })

  it('moves to the next and previous photo, wrapping around', () => {
    renderLightbox()

    fireEvent.click(screen.getByRole('button', { name: 'Previous photo' }))
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/sleeve.jpg')

    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/front.jpg')

    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/back.jpg')
  })

  it('supports Left/Right arrow keys with wraparound', () => {
    renderLightbox()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/back.jpg')

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/front.jpg')

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByRole('img')).toHaveAttribute('src', '/img/sleeve.jpg')
  })

  it('closes on Escape', () => {
    const { onClose } = renderLightbox()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on a backdrop click but not on the image or caption', () => {
    const { onClose } = renderLightbox()

    fireEvent.click(screen.getByText('Front detail'))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('photo-lightbox'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('focuses the close button on open and restores focus to the trigger on close', () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open viewer
          </button>
          {open && (
            <PhotoLightbox
              photos={PHOTOS}
              captionFor={captionFor}
              urlFor={(filename) => `/img/${filename}`}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )
    }

    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open viewer' })
    trigger.focus()
    fireEvent.click(trigger)

    expect(screen.getByRole('button', { name: 'Close photo viewer' })).toHaveFocus()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})
