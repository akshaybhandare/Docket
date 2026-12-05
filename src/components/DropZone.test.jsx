import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DropZone } from './DropZone'

const file = (name, type) => new File(['x'], name, { type })

describe('DropZone', () => {
  it('emits only image files on drop', () => {
    const onFiles = vi.fn()
    render(<DropZone files={[]} onFiles={onFiles} onRemove={() => {}} />)

    fireEvent.drop(screen.getByRole('button'), {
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
})
