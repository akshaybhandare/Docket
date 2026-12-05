import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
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
      note: '',
      status: 'IN_PROGRESS',
      deadline: null,
      photos: ['old.png'],
    },
  ],
  ...overrides,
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

describe('DetailDrawer customer profile + consignment sections (C5)', () => {
  it('renders both free-text sections with the stored values', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
      />
    )

    await screen.findByText('Blouse')
    expect(screen.getByText(PROFILE_LABEL)).toBeInTheDocument()
    expect(screen.getByText(CONSIGNMENT_LABEL)).toBeInTheDocument()
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36, waist 28')
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveValue('Slim fit, deep back')
  })

  it('saves only the edited profile and shows an inline saved state', async () => {
    const saveCustomerProfile = vi.fn(async (_id, profileText) => ({
      id: 'cust1',
      profileText,
    }))
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
        saveCustomerProfile={saveCustomerProfile}
      />
    )

    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }))
    fireEvent.change(screen.getByLabelText(PROFILE_LABEL), {
      target: { value: '  Bust 38, waist 30  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    await waitFor(() =>
      expect(saveCustomerProfile).toHaveBeenCalledWith('cust1', 'Bust 38, waist 30')
    )
    await waitFor(() =>
      expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 38, waist 30')
    )
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveValue('Slim fit, deep back')
    expect(saveCustomerProfile).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent(/saved/i)
  })

  it('applies the current customer profile to this consignment on demand', async () => {
    const applyProfile = vi.fn(async () => ({ profileText: 'Bust 40, waist 31' }))
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
        applyProfile={applyProfile}
      />
    )

    await screen.findByText('Blouse')
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 36, waist 28')
    fireEvent.click(screen.getByRole('button', { name: 'Apply to this consignment' }))

    await waitFor(() => expect(applyProfile).toHaveBeenCalledWith('c1', 'cust1'))
    await waitFor(() =>
      expect(screen.getByLabelText(PROFILE_LABEL)).toHaveValue('Bust 40, waist 31')
    )
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveValue('Slim fit, deep back')
    expect(screen.getByRole('status')).toHaveTextContent(/applied/i)
  })

  it('never writes consignment text into the profile', async () => {
    const saveCustomerProfile = vi.fn(async (_id, profileText) => ({ profileText }))
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
        saveCustomerProfile={saveCustomerProfile}
      />
    )

    await screen.findByText('Blouse')
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveAttribute('readonly')
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    await waitFor(() =>
      expect(saveCustomerProfile).toHaveBeenCalledWith('cust1', 'Bust 36, waist 28')
    )
    expect(saveCustomerProfile.mock.calls[0][1]).not.toBe('Slim fit, deep back')
  })

  it('renders free text only — no measurement grid or numeric inputs', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
      />
    )

    await screen.findByText('Blouse')
    const drawer = within(screen.getByTestId('detail-drawer'))
    expect(drawer.getAllByRole('textbox')).toHaveLength(2)
    expect(drawer.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(drawer.queryByText(/add measurement/i)).not.toBeInTheDocument()
  })

  it('stays read-only when profile handlers are absent (fixtures/tests)', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail()))}
      />
    )

    await screen.findByText('Blouse')
    expect(screen.getByLabelText(PROFILE_LABEL)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(CONSIGNMENT_LABEL)).toHaveAttribute('readonly')
    expect(screen.queryByRole('button', { name: 'Edit profile' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Apply to this consignment' })
    ).not.toBeInTheDocument()
  })

  it('hides profile actions when the consignment has no customer record', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={vi.fn(() => Promise.resolve(detail({ customerRecord: null })))}
        saveCustomerProfile={vi.fn()}
        applyProfile={vi.fn()}
      />
    )

    await screen.findByText('Blouse')
    expect(screen.queryByRole('button', { name: 'Edit profile' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Apply to this consignment' })
    ).not.toBeInTheDocument()
  })
})

describe('DetailDrawer archive action (L7)', () => {
  const readyDetail = detail({
    orders: [
      { id: 'o1', title: 'Blouse', note: '', status: 'FINISHED', deadline: null, photos: [] },
    ],
  })

  it('shows Archive for a ready consignment and calls onArchive', async () => {
    const onArchive = vi.fn()
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={() => Promise.resolve(readyDetail)}
        onArchive={onArchive}
      />
    )
    await screen.findByText('Blouse')
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(onArchive).toHaveBeenCalledWith('c1')
  })

  it('does not show Archive for a non-ready consignment', async () => {
    render(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={() => Promise.resolve(detail())}
        onArchive={vi.fn()}
      />
    )
    await screen.findByText('Blouse')
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  })
})

describe('DetailDrawer realtime refresh (T4)', () => {
  it('refetches the open consignment when refreshToken changes and keeps content until it resolves', async () => {
    let resolveSecond
    const fetchDetail = vi
      .fn()
      .mockResolvedValueOnce(detail())
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          })
      )

    const { rerender } = render(
      <DetailDrawer consignmentId="c1" onClose={() => {}} fetchDetail={fetchDetail} />
    )

    expect(await screen.findByText('Client')).toBeInTheDocument()
    expect(fetchDetail).toHaveBeenCalledTimes(1)

    rerender(
      <DetailDrawer
        consignmentId="c1"
        onClose={() => {}}
        fetchDetail={fetchDetail}
        refreshToken={1}
      />
    )

    // The previous detail stays visible while the realtime refetch is pending.
    expect(screen.getByText('Client')).toBeInTheDocument()
    expect(fetchDetail).toHaveBeenCalledTimes(2)

    resolveSecond(detail({ customer: 'Client Updated' }))
    expect(await screen.findByText('Client Updated')).toBeInTheDocument()
  })
})
