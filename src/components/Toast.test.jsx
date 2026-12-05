import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ToastStack } from './Toast'

describe('ToastStack action', () => {
  it('runs the action callback and dismisses that toast when its button is clicked', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    const onDismiss = vi.fn()

    render(
      <ToastStack
        toasts={[
          {
            id: 7,
            message: 'Archived Meera Kapoor.',
            tone: 'ivory',
            actionLabel: 'Undo',
            onAction,
          },
        ]}
        onDismiss={onDismiss}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Undo' }))

    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledWith(7)
  })

  it('renders no action button for a plain toast', () => {
    render(
      <ToastStack
        toasts={[{ id: 1, message: 'Order attached to consignment.', tone: 'sage' }]}
        onDismiss={vi.fn()}
      />
    )

    expect(screen.getByTestId('toast')).toHaveTextContent('Order attached to consignment.')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
