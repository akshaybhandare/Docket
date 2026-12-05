import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { formatShortDate, getCountdownMeta } from '../lib/dates'
import { canArchive } from '../lib/lifecycle'
import { getConsignmentStats } from '../lib/stats'
import { assignPositions, validateEdit } from '../lib/editing'
import { photoUrl } from '../lib/api'
import { CAPTION_MAX_LENGTH, validateCaption } from '../lib/photos'
import { useFocusTrap } from '../lib/useFocusTrap'
import { StatusPill } from './StatusPill'
import { DropZone } from './DropZone'
import { CustomerSections } from './CustomerSections'
import { OrderEditRow } from './OrderEditRow'
import { PhotoLightbox } from './PhotoLightbox'

const actionBtn =
  'rounded-none border hairline bg-transparent px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-terracotta hover:text-ivory hover:border-terracotta/60 transition-colors disabled:opacity-60'

const ghostBtn =
  'rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-stone hover:text-ivory transition-colors disabled:opacity-60'

// Header actions sit on the dark carbon band in both themes, so they use the
// band-aware muted/text tokens instead of body `text-stone` (O-12B light AA).
const bandGhostBtn =
  'rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-bandMuted hover:text-bandText transition-colors disabled:opacity-60'

const primaryBandBtn =
  'rounded-none border border-bandText bg-bandText px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.1em] text-carbon hover:bg-transparent hover:text-bandText transition-colors disabled:opacity-60'

// Header Edit sits on the dark carbon band in both themes, so its accent must
// follow the band tokens instead of body `text-terracotta` (O-13B light AA).
// In dark, bandProgress/bandText map to the original terracotta/ivory values,
// so dark rendering stays pixel-identical.
const bandActionBtn =
  'rounded-none border hairline bg-transparent px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-bandProgress hover:text-bandText hover:border-bandProgress/60 transition-colors disabled:opacity-60'

const savedNote =
  'text-[11px] font-mono uppercase tracking-[0.12em] text-sage'

const editLabel =
  'block text-[10px] font-mono uppercase tracking-[0.14em] text-stone'

const editField =
  'mt-1 block w-full rounded-none border hairline bg-obsidian px-3 py-2 text-sm text-ivory placeholder:text-stone/50 focus:outline-none focus:border-terracotta/60 transition-colors'

function editPayloadFromDraft(draft) {
  const orders = (draft.orders ?? []).map((order, position) => ({
    id: order.id ?? null,
    title: (order.title ?? '').trim(),
    note: (order.note ?? '').trim(),
    status: order.status ?? 'YET_TO_START',
    deadline: order.deadline ?? '',
    position,
  }))
  const removedOrderIds = (draft.originalOrderIds ?? []).filter(
    (id) => !(draft.orders ?? []).some((order) => order.id === id)
  )
  return {
    customer: (draft.customer ?? '').trim(),
    phone: (draft.phone ?? '').trim(),
    deadline: draft.deadline ?? '',
    consignmentText: (draft.consignmentText ?? '').trim(),
    customerRecord: draft.customerRecord || null,
    orders,
    removedOrderIds,
  }
}

function draftFromDetail(detail) {
  const orders = (detail.orders ?? []).map((order, position) => ({
    ...order,
    key: order.id,
    position: typeof order.position === 'number' ? order.position : position,
  }))
  return {
    customer: detail.customer ?? '',
    phone: '',
    deadline: detail.deadline ?? '',
    consignmentText: detail.consignmentText ?? '',
    customerRecord: detail.customerRecord ?? null,
    profileText: detail.profileText ?? '',
    orders,
    originalOrderIds: orders.map((order) => order.id).filter(Boolean),
  }
}

function withPhotos(detail, orderId, photos) {
  return {
    ...detail,
    orders: detail.orders.map((o) => (o.id === orderId ? { ...o, photos } : o)),
  }
}

// Captions live in a parallel `photoMeta` map keyed by filename; `photos` stays
// a filename array so the board and every other consumer are unchanged.
function withPhotoCaption(detail, orderId, filename, caption) {
  return {
    ...detail,
    orders: detail.orders.map((o) =>
      o.id === orderId
        ? { ...o, photoMeta: { ...(o.photoMeta ?? {}), [filename]: caption } }
        : o
    ),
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
  savePhotoCaption,
  saveCustomerProfile,
  applyProfile,
  onArchive,
  saveEdit,
  lookupCustomer,
  lookupDebounceMs = 250,
  highlightOrderId = null,
  refreshToken = 0,
}) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [lightbox, setLightbox] = useState(null)
  const [activePhotos, setActivePhotos] = useState({})
  const [captionEdit, setCaptionEdit] = useState(null)
  const [captionDraft, setCaptionDraft] = useState('')
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileDraft, setProfileDraft] = useState('')
  const [profileNote, setProfileNote] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [applyingProfile, setApplyingProfile] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [draft, setDraft] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [lookupStatus, setLookupStatus] = useState('idle')
  const [matchedName, setMatchedName] = useState('')
  const [matchList, setMatchList] = useState([])
  const trapRef = useFocusTrap()
  const fetchRef = useRef(fetchDetail)
  const lookupSeqRef = useRef(0)
  const skipLookupRef = useRef(false)
  const requestCancelRef = useRef(null)
  const newOrderKeyRef = useRef(0)
  const canManage = Boolean(uploadPhotos && removePhoto)
  const canCaption = Boolean(savePhotoCaption)
  const lightboxOrder =
    lightbox && detail ? detail.orders.find((order) => order.id === lightbox.orderId) : null
  const relativeCustomerRecord = editMode ? draft?.customerRecord : detail?.customerRecord
  const customerRecord = relativeCustomerRecord
  const detailStats = detail ? getConsignmentStats(detail) : null
  const archivable = Boolean(
    detail && detailStats && onArchive && canArchive({ isReady: detailStats.isReady, archived: detail.archived })
  )
  const canEditProfile = Boolean(saveCustomerProfile && customerRecord)
  const canApplyProfile = Boolean(applyProfile && customerRecord && !editMode)
  const profileEditable = Boolean(editingProfile && canEditProfile)
  const canEdit = Boolean(detail && saveEdit)
  const activeProfileText = editMode ? draft?.profileText ?? '' : detail?.profileText ?? ''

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
    // `refreshToken` bumps after a scoped realtime event for this consignment.
    // The previous detail stays rendered until the fresh copy resolves, so
    // updates do not flicker.
  }, [consignmentId, refreshToken])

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
      if (e.key !== 'Escape') return
      // The lightbox owns Escape while it is open; closing it must not also
      // close the drawer underneath.
      if (lightbox) return
      if (editMode) {
        if (confirmDiscard) setConfirmDiscard(false)
        else requestCancelRef.current?.()
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, lightbox, editMode, confirmDiscard])

  const applyLookup = useCallback((result) => {
    if (result?.status === 'ambiguous') {
      setMatchedName('')
      setMatchList(result.matches ?? [])
      setLookupStatus('ambiguous')
      setDraft((prev) => (prev ? { ...prev, customerRecord: null } : prev))
      return
    }

    const next = result?.customer
    if (!next) {
      setMatchedName('')
      setMatchList([])
      setLookupStatus('none')
      setDraft((prev) => (prev ? { ...prev, customerRecord: null } : prev))
      return
    }

    setDraft((prev) => {
      if (!prev) return prev
      const reassigned = prev.customerRecord !== next.id
      return {
        ...prev,
        customerRecord: next.id,
        customer: prev.customer.trim() ? prev.customer : next.name ?? '',
        // Reassigning refreshes the snapshot; the same customer never
        // rewrites the consignment's stored profile on open.
        profileText: reassigned ? next.profileText ?? '' : prev.profileText,
      }
    })
    setMatchedName(next.name ?? '')
    setMatchList([])
    setLookupStatus('matched')
  }, [])

  // Customer typeahead in edit mode. The first pass is skipped so entering
  // edit mode never rewrites the consignment's stored profile snapshot.
  const draftCustomer = draft?.customer
  const draftPhone = draft?.phone
  useEffect(() => {
    if (!editMode || typeof lookupCustomer !== 'function') return
    if (draftCustomer === undefined && draftPhone === undefined) return
    if (skipLookupRef.current) {
      skipLookupRef.current = false
      return
    }

    const name = (draftCustomer ?? '').trim()
    const phone = (draftPhone ?? '').trim()
    const phoneDigits = (draftPhone ?? '').replace(/\D/g, '')

    if (name.length < 2 && phoneDigits.length < 3) {
      lookupSeqRef.current += 1
      const timer = setTimeout(() => {
        setLookupStatus('idle')
        setMatchedName('')
        setMatchList([])
      }, 0)
      return () => clearTimeout(timer)
    }

    const seq = ++lookupSeqRef.current
    const timer = setTimeout(() => {
      setLookupStatus('loading')
      Promise.resolve(lookupCustomer({ name, phone }))
        .then((result) => {
          if (seq !== lookupSeqRef.current) return
          applyLookup(result)
        })
        .catch(() => {
          if (seq !== lookupSeqRef.current) return
          setLookupStatus('idle')
        })
    }, Math.max(0, lookupDebounceMs))

    return () => clearTimeout(timer)
  }, [editMode, draftCustomer, draftPhone, lookupCustomer, lookupDebounceMs, applyLookup])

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
    } catch {
      setError('Could not update photos.')
    }
  }

  function activePhotoFor(order) {
    const photos = order.photos ?? []
    const selected = activePhotos[order.id]
    return selected && photos.includes(selected) ? selected : photos[0] ?? ''
  }

  function selectPhoto(order, filename) {
    setActivePhotos((prev) => ({ ...prev, [order.id]: filename }))
  }

  function captionFor(order, filename) {
    const caption = (order.photoMeta?.[filename] ?? '').trim()
    return caption || filename
  }

  function openLightbox(order, filename) {
    const index = (order.photos ?? []).indexOf(filename)
    if (index < 0) return
    setLightbox({ orderId: order.id, index })
  }

  function startCaption(order, filename) {
    setError('')
    setCaptionDraft(order.photoMeta?.[filename] ?? '')
    setCaptionEdit({ orderId: order.id, filename })
  }

  function cancelCaption() {
    setCaptionEdit(null)
    setCaptionDraft('')
  }

  async function handleSaveCaption(order, filename) {
    if (!savePhotoCaption) return
    const previous = order.photoMeta?.[filename] ?? ''
    const next = validateCaption(captionDraft)
    setError('')
    // Optimistic: close the editor and show the new caption immediately; a
    // failure rolls the line back and surfaces the error (App also toasts).
    setDetail((prev) => (prev ? withPhotoCaption(prev, order.id, filename, next) : prev))
    setCaptionEdit(null)
    setCaptionDraft('')
    try {
      await savePhotoCaption(order.id, filename, next)
    } catch {
      setDetail((prev) =>
        prev ? withPhotoCaption(prev, order.id, filename, previous) : prev
      )
      setError('Could not save the caption.')
    }
  }

  function startProfileEdit() {
    if (!detail) return
    setError('')
    setProfileNote('')
    setProfileDraft(activeProfileText)
    setEditingProfile(true)
  }

  function cancelProfileEdit() {
    setProfileDraft(activeProfileText)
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
      const result = await saveCustomerProfile(customerRecord, nextText)
      const savedText = profileTextFrom(result) || nextText
      setDetail((prev) => (prev ? { ...prev, profileText: savedText } : prev))
      if (editMode) {
        setDraft((prev) => (prev ? { ...prev, profileText: savedText } : prev))
      }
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

  function startEdit() {
    if (!detail || !saveEdit) return
    skipLookupRef.current = typeof lookupCustomer === 'function'
    setError('')
    setEditError('')
    setConfirmDiscard(false)
    setDraft(draftFromDetail(detail))
    setDirty(false)
    setLookupStatus('idle')
    setMatchedName('')
    setMatchList([])
    setEditMode(true)
  }

  function exitEdit() {
    setEditMode(false)
    setDraft(null)
    setDirty(false)
    setConfirmDiscard(false)
    setEditError('')
    setLookupStatus('idle')
    setMatchedName('')
    setMatchList([])
  }

  function updateDraft(patch) {
    setDirty(true)
    setEditError('')
    setConfirmDiscard(false)
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  function handleCustomerChange(value) {
    updateDraft({ customer: value, customerRecord: null })
  }

  function handlePhoneChange(value) {
    updateDraft({ phone: value, customerRecord: null })
  }

  function chooseMatch(match) {
    setDirty(true)
    setMatchedName(match.name ?? '')
    setMatchList([])
    setLookupStatus('matched')
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            customerRecord: match.id,
            customer: prev.customer.trim() ? prev.customer : match.name ?? '',
            profileText: match.profileText ?? '',
          }
        : prev
    )
  }

  function useNewCustomer() {
    setDirty(true)
    setMatchedName('')
    setMatchList([])
    setLookupStatus('none')
    setDraft((prev) => (prev ? { ...prev, customerRecord: null } : prev))
  }

  function updateOrderDraft(key, patch) {
    setDirty(true)
    setEditError('')
    setConfirmDiscard(false)
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            orders: prev.orders.map((order) =>
              order.key === key ? { ...order, ...patch } : order
            ),
          }
        : prev
    )
  }

  function moveOrderDraft(key, direction) {
    setDirty(true)
    setEditError('')
    setConfirmDiscard(false)
    setDraft((prev) => {
      if (!prev) return prev
      const list = [...prev.orders]
      const index = list.findIndex((order) => order.key === key)
      const target = direction === 'up' ? index - 1 : index + 1
      if (index < 0 || target < 0 || target >= list.length) return prev
      ;[list[index], list[target]] = [list[target], list[index]]
      return { ...prev, orders: assignPositions(list) }
    })
  }

  function removeOrderDraft(key) {
    setDirty(true)
    setEditError('')
    setConfirmDiscard(false)
    setDraft((prev) =>
      prev
        ? { ...prev, orders: assignPositions(prev.orders.filter((order) => order.key !== key)) }
        : prev
    )
  }

  function addOrderDraft() {
    setDirty(true)
    setEditError('')
    setConfirmDiscard(false)
    setDraft((prev) => {
      if (!prev) return prev
      const key = `new-${++newOrderKeyRef.current}`
      const blank = {
        key,
        id: null,
        title: '',
        note: '',
        status: 'YET_TO_START',
        deadline: '',
        photos: [],
      }
      return { ...prev, orders: assignPositions([...prev.orders, blank]) }
    })
  }

  function requestCancel() {
    if (savingEdit) return
    if (dirty) setConfirmDiscard(true)
    else exitEdit()
  }

  useEffect(() => {
    requestCancelRef.current = requestCancel
  })

  async function handleSaveEdit() {
    if (!draft || !saveEdit || savingEdit) return
    const validationError = validateEdit({
      customer: draft.customer,
      batchDeadline: draft.deadline,
      orders: draft.orders ?? detail?.orders ?? [],
    })
    if (validationError) {
      setEditError(validationError)
      return
    }

    setSavingEdit(true)
    setEditError('')
    try {
      const payload = editPayloadFromDraft(draft)
      const result = await saveEdit(detail.id, payload)
      setDetail((prev) => {
        if (!prev) return prev
        if (result && typeof result === 'object') return { ...prev, ...result }
        const local = editPayloadFromDraft(draft)
        return {
          ...prev,
          customer: local.customer,
          customerRecord: local.customerRecord,
          deadline: local.deadline,
          consignmentText: local.consignmentText,
        }
      })
      exitEdit()
    } catch {
      setEditError('Could not save the changes.')
    } finally {
      setSavingEdit(false)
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
        ref={lightbox ? null : trapRef}
        className="drawer-sheet fixed inset-y-0 right-0 z-40 w-full md:w-[460px] bg-charcoal border-l hairline-strong shadow-drawer overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Consignment detail"
        data-testid="detail-drawer"
      >
        <div className="drawer-sheet-header sticky top-0 z-10 flex items-start justify-between gap-3 px-6 py-5 bg-carbon/95 backdrop-blur-md border-b hairline">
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
            {editMode ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className={primaryBandBtn}
                >
                  {savingEdit ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={requestCancel}
                  disabled={savingEdit}
                  className={bandGhostBtn}
                >
                  Cancel
                </button>
              </>
            ) : (
              canEdit && (
                <button type="button" onClick={startEdit} className={bandActionBtn}>
                  Edit
                </button>
              )
            )}
            {!editMode && archivable && (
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
              disabled={editMode}
              aria-label="Close drawer"
              className="drawer-sheet-close p-2 rounded-lg text-bandMuted hover:text-bandText hover:bg-white/5 transition-colors border-0 bg-transparent shrink-0 disabled:opacity-40"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-sheet-body px-6 py-5 space-y-4">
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

          {editError && (
            <p role="alert" className="text-xs text-crimson m-0" data-testid="edit-error">
              {editError}
            </p>
          )}

          {editMode && confirmDiscard && (
            <div
              role="alert"
              data-testid="discard-confirm"
              className="border hairline border-crimson/40 bg-crimson/5 px-4 py-3 rounded-none space-y-2"
            >
              <p className="m-0 text-xs text-ivory">Discard unsaved changes?</p>
              <p className="m-0 text-[11px] text-stone">This cannot be undone.</p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={exitEdit}
                  className="rounded-none border border-crimson bg-crimson px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.1em] text-ivory hover:bg-transparent hover:text-crimson transition-colors"
                >
                  Discard changes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className={ghostBtn}
                >
                  Keep editing
                </button>
              </div>
            </div>
          )}

          {editMode && draft && (
            <div className="space-y-4" data-testid="drawer-edit-fields">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label htmlFor={`drawer-edit-${detail.id}-customer`} className={editLabel}>
                  Customer
                  <input
                    id={`drawer-edit-${detail.id}-customer`}
                    type="text"
                    value={draft.customer}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    placeholder="e.g., Rhea Malhotra"
                    className={editField}
                  />
                </label>
                <label htmlFor={`drawer-edit-${detail.id}-deadline`} className={editLabel}>
                  Consignment deadline
                  <input
                    id={`drawer-edit-${detail.id}-deadline`}
                    type="date"
                    value={draft.deadline}
                    onChange={(e) => updateDraft({ deadline: e.target.value })}
                    className={`${editField} font-mono`}
                  />
                </label>
                <label
                  htmlFor={`drawer-edit-${detail.id}-phone`}
                  className={`${editLabel} sm:col-span-2`}
                >
                  Phone
                  <input
                    id={`drawer-edit-${detail.id}-phone`}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={draft.phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="Add or update the customer phone (optional)"
                    className={`${editField} font-mono`}
                  />
                </label>
              </div>

              {lookupStatus === 'loading' && (
                <p role="status" className="m-0 text-[11px] font-mono uppercase tracking-[0.14em] text-stone">
                  Looking up customer…
                </p>
              )}
              {lookupStatus === 'matched' && matchedName && (
                <p role="status" className="m-0 text-[11px] font-mono uppercase tracking-[0.14em] text-sage">
                  Matched {matchedName}
                </p>
              )}
              {lookupStatus === 'none' && (
                <p role="status" className="m-0 text-[11px] font-mono uppercase tracking-[0.14em] text-stone">
                  New customer — a record will be created on save.
                </p>
              )}
              {lookupStatus === 'ambiguous' && (
                <div
                  role="group"
                  aria-label="Ambiguous customer matches"
                  data-testid="drawer-customer-picker"
                  className="border hairline bg-obsidian/70 p-3.5 space-y-2 rounded-none"
                >
                  <p className="m-0 text-[11px] font-mono uppercase tracking-[0.14em] text-ivory">
                    Multiple customers match — choose one
                  </p>
                  <ul className="m-0 p-0 list-none space-y-1.5">
                    {matchList.map((match) => (
                      <li key={match.id}>
                        <button
                          type="button"
                          onClick={() => chooseMatch(match)}
                          className="w-full rounded-none border hairline bg-charcoal px-3 py-2 text-left text-xs text-ivory hover:border-terracotta/60 transition-colors"
                        >
                          {match.name}
                          {match.phone ? ` · ${match.phone}` : ''}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={useNewCustomer} className={ghostBtn}>
                    None of these — new customer
                  </button>
                </div>
              )}
            </div>
          )}

          {detail && (
            <CustomerSections
              idPrefix={`drawer-${detail.id}`}
              profileText={profileEditable ? profileDraft : activeProfileText}
              consignmentText={editMode ? draft?.consignmentText ?? '' : detail.consignmentText ?? ''}
              onProfileChange={profileEditable ? setProfileDraft : undefined}
              onConsignmentChange={
                editMode ? (value) => updateDraft({ consignmentText: value }) : undefined
              }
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

          {editMode && draft ? (
            <div className="space-y-3" data-testid="drawer-order-editors">
              {draft.orders.map((order, index) => (
                <OrderEditRow
                  key={order.key}
                  order={order}
                  index={index}
                  count={draft.orders.length}
                  onChange={(patch) => updateOrderDraft(order.key, patch)}
                  onMove={(direction) => moveOrderDraft(order.key, direction)}
                  onRemove={() => removeOrderDraft(order.key)}
                />
              ))}
              <button
                type="button"
                onClick={addOrderDraft}
                className={`${actionBtn} inline-flex items-center gap-1.5`}
              >
                <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
                Add garment
              </button>
            </div>
          ) : (
            detail?.orders.map((order) => {
            const cd = getCountdownMeta(order.deadline || detail.deadline)
            const activePhoto = activePhotoFor(order)
            const highlighted = highlightOrderId === order.id
            return (
              <article
                key={order.id}
                className={`drawer-card rounded-xl bg-elevated/95 border hairline p-4${
                  highlighted ? ' drawer-card--highlight' : ''
                }`}
                data-highlighted={highlighted ? 'true' : undefined}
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
                  <div className="mt-3 space-y-2" data-testid={`order-photos-${order.id}`}>
                    <button
                      type="button"
                      onClick={() => openLightbox(order, activePhoto)}
                      aria-label={`View ${activePhoto} full screen`}
                      className="photo-frame block w-full overflow-hidden rounded-none border hairline bg-obsidian p-0 hover:border-ivory/30 transition-colors"
                    >
                      <img
                        src={photoUrl(order.id, activePhoto, false)}
                        alt=""
                        className="w-full h-44 object-cover"
                        loading="lazy"
                      />
                    </button>

                    {captionEdit?.orderId === order.id && captionEdit.filename === activePhoto ? (
                      <div className="space-y-2" data-testid={`caption-editor-${order.id}`}>
                        <label
                          htmlFor={`photo-caption-input-${order.id}-${activePhoto}`}
                          className={editLabel}
                        >
                          Caption
                        </label>
                        <textarea
                          id={`photo-caption-input-${order.id}-${activePhoto}`}
                          aria-label={`Caption for ${activePhoto}`}
                          value={captionDraft}
                          maxLength={CAPTION_MAX_LENGTH}
                          onChange={(e) => setCaptionDraft(e.target.value)}
                          className={`${editField} min-h-[64px] resize-y font-sans`}
                        />
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleSaveCaption(order, activePhoto)}
                            className={actionBtn}
                          >
                            Save caption
                          </button>
                          <button
                            type="button"
                            onClick={cancelCaption}
                            className={ghostBtn}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <p
                          data-testid={`photo-caption-${order.id}`}
                          className="m-0 text-[11px] text-stone leading-relaxed break-words"
                        >
                          {captionFor(order, activePhoto)}
                        </p>
                        {canCaption && (
                          <button
                            type="button"
                            onClick={() => startCaption(order, activePhoto)}
                            aria-label={`Edit caption for ${activePhoto}`}
                            className={`${ghostBtn} shrink-0`}
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {(order.photos ?? []).map((filename) => (
                        <div key={filename} className="relative w-16 h-16">
                          <button
                            type="button"
                            onClick={() => selectPhoto(order, filename)}
                            aria-label={`Show ${filename}`}
                            aria-pressed={filename === activePhoto}
                            className={`photo-frame w-16 h-16 overflow-hidden rounded-none border p-0 bg-obsidian transition-colors ${
                              filename === activePhoto
                                ? 'border-terracotta/60'
                                : 'hairline hover:border-ivory/30'
                            }`}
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
            })
          )}
        </div>
      </aside>

      {lightboxOrder && (lightboxOrder.photos ?? []).length > 0 && (
        <PhotoLightbox
          photos={lightboxOrder.photos}
          initialIndex={lightbox?.index ?? 0}
          title={lightboxOrder.title}
          captionFor={(filename) => captionFor(lightboxOrder, filename)}
          urlFor={(filename) => photoUrl(lightboxOrder.id, filename, false)}
          onClose={() => setLightbox(null)}
        />
      )}
    </>
  )
}
