import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { formatShortDate, getCountdownMeta } from '../lib/dates'
import { canArchive } from '../lib/lifecycle'
import { getConsignmentStats } from '../lib/stats'
import { photoUrl } from '../lib/api'
import { StatusPill } from './StatusPill'
import { DropZone } from './DropZone'
import { CustomerSections } from './CustomerSections'

const actionBtn =
  'rounded-none border hairline bg-transparent px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-terracotta hover:text-ivory hover:border-terracotta/60 transition-colors disabled:opacity-60'

const ghostBtn =
  'rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-stone hover:text-ivory transition-colors disabled:opacity-60'

const savedNote =
  'text-[11px] font-mono uppercase tracking-[0.12em] text-sage'

function withPhotos(detail, orderId, photos) {
  return {
    ...detail,
    orders: detail.orders.map((o) => (o.id === orderId ? { ...o, photos } : o)),
  }
}

function profileTextFrom(result) {
  if (typeof result === 'string') return result
  return result?.profileText ?? ''
}

export function DetailDrawer({
  consignmentId,
  onClose,
  fetchDetail,
  uploadPhotos,
  removePhoto,
  saveCustomerProfile,
  applyProfile,
  onArchive,
}) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileDraft, setProfileDraft] = useState('')
  const [profileNote, setProfileNote] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [applyingProfile, setApplyingProfile] = useState(false)
  const fetchRef = useRef(fetchDetail)
  const canManage = Boolean(uploadPhotos && removePhoto)
  const customerRecord = detail?.customerRecord
  const detailStats = detail ? getConsignmentStats(detail) : null
  const archivable = Boolean(
    detail && detailStats && onArchive && canArchive({ isReady: detailStats.isReady, archived: detail.archived })
  )
  const canEditProfile = Boolean(saveCustomerProfile && customerRecord)
  const canApplyProfile = Boolean(applyProfile && customerRecord)
  const profileEditable = Boolean(editingProfile && canEditProfile)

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

  function startProfileEdit() {
    if (!detail) return
    setError('')
    setProfileNote('')
    setProfileDraft(detail.profileText ?? '')
    setEditingProfile(true)
  }

  function cancelProfileEdit() {
    setProfileDraft(detail?.profileText ?? '')
    setEditingProfile(false)
    setProfileNote('')
  }

  async function handleSaveProfile() {
    if (!detail || !canEditProfile) return
    const nextText = profileDraft.trim()
    setError('')
    setProfileNote('')
    setSavingProfile(true)
    try {
      const result = await saveCustomerProfile(detail.customerRecord, nextText)
      const savedText = profileTextFrom(result) || nextText
      setDetail((prev) => (prev ? { ...prev, profileText: savedText } : prev))
      setProfileDraft(savedText)
      setEditingProfile(false)
      setProfileNote('Profile saved')
    } catch {
      setError('Could not save the profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleApplyProfile() {
    if (!detail || !canApplyProfile) return
    setError('')
    setProfileNote('')
    setApplyingProfile(true)
    try {
      const result = await applyProfile(consignmentId, detail.customerRecord)
      const appliedText = profileTextFrom(result)
      setDetail((prev) => (prev ? { ...prev, profileText: appliedText } : prev))
      setProfileDraft(appliedText)
      setEditingProfile(false)
      setProfileNote('Applied to this consignment')
    } catch {
      setError('Could not apply the profile.')
    } finally {
      setApplyingProfile(false)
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
          <div className="flex items-center gap-2 shrink-0">
            {archivable && (
              <button
                type="button"
                onClick={() => onArchive(detail.id)}
                className="rounded-none border border-bandText bg-bandText px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.1em] text-carbon hover:bg-transparent hover:text-bandText transition-colors"
              >
                Archive
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-2 rounded-lg text-bandMuted hover:text-bandText hover:bg-white/5 transition-colors border-0 bg-transparent shrink-0"
            >
              <X size={18} />
            </button>
          </div>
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

          {detail && (
            <CustomerSections
              idPrefix={`drawer-${detail.id}`}
              profileText={profileEditable ? profileDraft : detail.profileText ?? ''}
              consignmentText={detail.consignmentText ?? ''}
              onProfileChange={profileEditable ? setProfileDraft : undefined}
              profileReadOnly={!profileEditable}
              onEditProfile={canEditProfile && !profileEditable ? startProfileEdit : undefined}
              profileActions={
                canEditProfile || canApplyProfile ? (
                  <div className="flex flex-wrap items-center gap-3">
                    {profileEditable ? (
                      <>
                        <button
                          type="button"
                          onClick={handleSaveProfile}
                          disabled={savingProfile}
                          className={actionBtn}
                        >
                          Save profile
                        </button>
                        <button
                          type="button"
                          onClick={cancelProfileEdit}
                          disabled={savingProfile}
                          className={ghostBtn}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      canApplyProfile && (
                        <button
                          type="button"
                          onClick={handleApplyProfile}
                          disabled={applyingProfile}
                          className={actionBtn}
                        >
                          Apply to this consignment
                        </button>
                      )
                    )}
                    {profileNote && (
                      <span role="status" className={savedNote}>
                        {profileNote}
                      </span>
                    )}
                  </div>
                ) : null
              }
            />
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
