import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { formatShortDate, getCountdownMeta } from '../lib/dates'
import { photoUrl } from '../lib/api'
import { StatusPill } from './StatusPill'
import { DropZone } from './DropZone'

function withPhotos(detail, orderId, photos) {
  return {
    ...detail,
    orders: detail.orders.map((o) => (o.id === orderId ? { ...o, photos } : o)),
  }
}

export function DetailDrawer({
  consignmentId,
  onClose,
  fetchDetail,
  uploadPhotos,
  removePhoto,
}) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const fetchRef = useRef(fetchDetail)
  const canManage = Boolean(uploadPhotos && removePhoto)

  useEffect(() => {
    fetchRef.current = fetchDetail
  }, [fetchDetail])

  useEffect(() => {
    let cancelled = false
    fetchRef
      .current(consignmentId)
      .then((d) => {
        if (!cancelled) setDetail(d)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load this consignment.')
      })
    return () => {
      cancelled = true
    }
  }, [consignmentId])

  // Restore focus to the element that opened the drawer (R-021).
  useEffect(() => {
    const previouslyFocused = document.activeElement
    return () => {
      if (previouslyFocused instanceof HTMLElement && document.contains(previouslyFocused)) {
        previouslyFocused.focus()
      }
    }
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        if (preview) setPreview(null)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, preview])

  async function handleUpload(order, files) {
    setError('')
    try {
      const photos = await uploadPhotos(order.id, files, order.photos ?? [])
      setDetail((prev) => (prev ? withPhotos(prev, order.id, photos) : prev))
    } catch {
      setError('Could not update photos.')
    }
  }

  async function handleRemove(order, filename) {
    setError('')
    try {
      const photos = await removePhoto(order.id, filename, order.photos ?? [])
      setDetail((prev) => (prev ? withPhotos(prev, order.id, photos) : prev))
      if (preview?.filename === filename) setPreview(null)
    } catch {
      setError('Could not update photos.')
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/60"
        onClick={onClose}
        data-testid="drawer-backdrop"
        aria-hidden="true"
      />
      <aside
        className="fixed inset-y-0 right-0 z-40 w-full sm:w-[460px] bg-charcoal border-l hairline-strong shadow-drawer overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Consignment detail"
        data-testid="detail-drawer"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 px-6 py-5 bg-carbon/95 backdrop-blur-md border-b hairline">
          <div>
            {detail ? (
              <>
                <span className="drawer-code font-mono text-[10px] uppercase tracking-[0.16em] text-bandMuted">
                  #{detail.id}
                </span>
                <h2 className="font-editorial text-[26px] leading-tight text-bandText font-medium mt-0.5 mb-0">
                  {detail.customer}
                </h2>
                <p className="text-[11px] font-mono text-bandMuted mt-1 mb-0">
                  Due {formatShortDate(detail.deadline)} · {detail.orders.length}{' '}
                  {detail.orders.length === 1 ? 'piece' : 'pieces'}
                </p>
              </>
            ) : (
              <h2 className="font-editorial text-[26px] text-bandText font-medium m-0">Loading…</h2>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-lg text-bandMuted hover:text-bandText hover:bg-white/5 transition-colors border-0 bg-transparent shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {error && (
            <p role="alert" className="text-xs text-crimson m-0">
              {error}
            </p>
          )}

          {!detail && !error && (
            <div className="space-y-3" data-testid="drawer-loading">
              {[0, 1].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-elevated/60 border hairline animate-pulse" />
              ))}
            </div>
          )}

          {detail?.orders.map((order) => {
            const cd = getCountdownMeta(order.deadline || detail.deadline)
            return (
              <article
                key={order.id}
                className="drawer-card rounded-xl bg-elevated/95 border hairline p-4"
                data-testid={`drawer-order-${order.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-medium text-ivory m-0 leading-snug">{order.title}</h3>
                  <StatusPill status={order.status} />
                </div>

                {order.note && (
                  <p className="mt-1.5 text-[11px] text-stone leading-relaxed m-0">{order.note}</p>
                )}

                <p className="mt-2 mb-0 text-[11px] font-mono text-stone">
                  {order.status === 'FINISHED' ? 'Done · ' : `${cd.label} · `}
                  {formatShortDate(order.deadline || detail.deadline)}
                </p>

                {(order.photos ?? []).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(order.photos ?? []).map((filename) => (
                      <div key={filename} className="relative w-16 h-16">
                        <button
                          type="button"
                          onClick={() =>
                            setPreview({
                              url: photoUrl(order.id, filename, false),
                              title: order.title,
                              filename,
                            })
                          }
                          aria-label={`Preview photo for ${order.title}`}
                          className="photo-frame w-16 h-16 rounded-lg overflow-hidden border hairline p-0 bg-obsidian hover:border-ivory/30 transition-colors"
                        >
                          <img
                            src={photoUrl(order.id, filename, true)}
                            alt=""
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            aria-label={`Remove photo ${filename}`}
                            onClick={() => handleRemove(order, filename)}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-crimson/90 text-ivory border-0 p-0 flex items-center justify-center cursor-pointer hover:bg-crimson transition-colors"
                          >
                            <X size={10} strokeWidth={3} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canManage && (
                  <div className="mt-3">
                    <DropZone
                      files={[]}
                      onFiles={(files) => handleUpload(order, files)}
                      onRemove={() => {}}
                    />
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </aside>

      {preview && (
        <div
          className="photo-preview fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-6 cursor-zoom-out"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-label="Photo preview"
          data-testid="photo-preview"
        >
          <figure className="max-w-full max-h-full m-0 flex flex-col items-center gap-3">
            <img src={preview.url} alt={preview.title} className="max-w-full max-h-[80vh] object-contain rounded-lg" />
            <figcaption className="text-xs text-stone font-mono">{preview.title}</figcaption>
          </figure>
        </div>
      )}
    </>
  )
}
