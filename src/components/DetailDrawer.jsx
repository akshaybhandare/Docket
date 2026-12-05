import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { formatShortDate, getCountdownMeta } from '../lib/dates'
import { canArchive } from '../lib/lifecycle'
import { getConsignmentStats } from '../lib/stats'
import { assignPositions, validateEdit } from '../lib/editing'
import { photoUrl } from '../lib/api'
import { useFocusTrap } from '../lib/useFocusTrap'
import { StatusPill } from './StatusPill'
import { DropZone } from './DropZone'
import { CustomerSections } from './CustomerSections'
import { OrderEditRow } from './OrderEditRow'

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
  saveEdit,
  lookupCustomer,
  lookupDebounceMs = 250,
}) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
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
      if (e.key !== 'Escape') return
      if (preview) {
        setPreview(null)
        return
      }
      if (editMode) {
        if (confirmDiscard) setConfirmDiscard(false)
        else requestCancelRef.current?.()
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, preview, editMode, confirmDiscard])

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
      if (preview?.filename === filename) setPreview(null)
    } catch {
      setError('Could not update photos.')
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
        ref={trapRef}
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
                <button type="button" onClick={startEdit} className={actionBtn}>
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
              className="p-2 rounded-lg text-bandMuted hover:text-bandText hover:bg-white/5 transition-colors border-0 bg-transparent shrink-0 disabled:opacity-40"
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
            })
          )}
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
