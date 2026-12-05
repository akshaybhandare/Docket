import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DropZone } from './DropZone'

const file = (name, type) => new File(['x'], name, { type })

describe('DropZone', () => {
  it('emits only image files on drop', () => {
    const onFiles = vi.fn()
    render(<DropZone files={[]} onFiles={onFiles} onRemove={() => {}} />)

    fireEvent.drop(screen.getByRole('button', { name: /Drop reference photos/ }), {
      dataTransfer: { files: [file('ref.png', 'image/png'), file('notes.txt', 'text/plain')] },
    })

    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles.mock.calls[0][0]).toHaveLength(1)
    expect(onFiles.mock.calls[0][0][0].name).toBe('ref.png')
  })

  it('lists pending files and removes them', () => {
    const onRemove = vi.fn()
    render(<DropZone files={[file('a.png', 'image/png')]} onFiles={() => {}} onRemove={onRemove} />)
    expect(screen.getByText('a.png')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Remove a.png'))
    expect(onRemove).toHaveBeenCalledWith(0)
  })

  it('offers a camera capture input with the environment capture hint', () => {
    render(<DropZone files={[]} onFiles={() => {}} onRemove={() => {}} />)

    expect(screen.getByRole('button', { name: /camera/i })).toBeInTheDocument()
    const camera = screen.getByTestId('camera-input')
    expect(camera).toHaveAttribute('type', 'file')
    expect(camera).toHaveAttribute('accept', 'image/*')
    expect(camera).toHaveAttribute('capture', 'environment')
    expect(camera).toHaveAttribute('multiple')
  })

  it('routes camera captures through the same onFiles pipeline', () => {
    const onFiles = vi.fn()
    render(<DropZone files={[]} onFiles={onFiles} onRemove={() => {}} />)

    const shot = file('shot.jpg', 'image/jpeg')
    fireEvent.change(screen.getByTestId('camera-input'), { target: { files: [shot] } })

    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles.mock.calls[0][0]).toEqual([shot])
  })

  it('extracts image items from a clipboard paste and ignores non-images', () => {
    const onFiles = vi.fn()
    render(<DropZone files={[]} onFiles={onFiles} onRemove={() => {}} />)

    const pasted = file('pasted.png', 'image/png')
    fireEvent.paste(screen.getByTestId('dropzone'), {
      clipboardData: {
        items: [
          { kind: 'file', type: 'image/png', getAsFile: () => pasted },
          { kind: 'file', type: 'text/plain', getAsFile: () => null },
          { kind: 'string', type: 'text/plain', getAsFile: () => null },
        ],
      },
    })

    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles.mock.calls[0][0]).toEqual([pasted])
  })

  it('ignores a paste that contains no image files', () => {
    const onFiles = vi.fn()
    render(<DropZone files={[]} onFiles={onFiles} onRemove={() => {}} />)

    fireEvent.paste(screen.getByTestId('dropzone'), {
      clipboardData: {
        items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
      },
    })

    expect(onFiles).not.toHaveBeenCalled()
  })
})
