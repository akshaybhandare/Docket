import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Plus, Search, X } from 'lucide-react'
import { diffDays, todayIso } from '../lib/dates'
import { findCustomer, listCustomers } from '../lib/api'
import { useFocusTrap } from '../lib/useFocusTrap'
import { CustomerSections } from './CustomerSections'
import { DropZone } from './DropZone'

function defaultDeadline() {
  const d = new Date()
  d.setDate(d.getDate() + 10)
  return todayIso(d)
}

const defaultLookup = (query) => findCustomer(query)
const defaultListCustomers = () => listCustomers()

const PICKER_ID = 'create-customer-listbox'
const pickerOptionId = (index) => `${PICKER_ID}-opt-${index}`
const PICKER_CAP = 8

let rowKey = 0
function blankRow() {
  return { key: ++rowKey, title: '', note: '', deadline: '', files: [] }
}

export function CreateModal({
  onClose,
  onSubmit,
  allowPhotos = false,
  submitting = false,
  lookupCustomer = defaultLookup,
  listCustomers = defaultListCustomers,
  lookupDebounceMs = 250,
  initialCustomer = null,
}) {
  const initial = initialCustomer ?? null
  const [customer, setCustomer] = useState(initial?.name ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [deadline, setDeadline] = useState(defaultDeadline)
  const [rows, setRows] = useState(() => [blankRow(), blankRow()])
  const [profileText, setProfileText] = useState(initial?.profileText ?? '')
  const [consignmentText, setConsignmentText] = useState('')
  const [matchedCustomer, setMatchedCustomer] = useState(
    initial?.id
      ? {
          id: initial.id,
          name: initial.name ?? '',
          phone: initial.phone ?? '',
          profileText: initial.profileText ?? '',
        }
      : null
  )
  const [matchList, setMatchList] = useState([])
  const [lookupStatus, setLookupStatus] = useState(initial?.id ? 'matched' : 'idle')
  const [profileEditing, setProfileEditing] = useState(false)
  const [rememberProfile, setRememberProfile] = useState(false)
  const [error, setError] = useState('')
  // R-039/R-041: the existing-customer picker. The source list is loaded
  // lazily on first open and cached for the lifetime of this modal (one fetch
  // per session); R-041 never renders the whole thing at once.
  const [customers, setCustomers] = useState([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerActive, setPickerActive] = useState(-1)
  const customersLoadedRef = useRef(false)
  const customerRef = useRef(null)
  const pickerTriggerRef = useRef(null)
  const pickerSearchRef = useRef(null)
  const matchedIdRef = useRef(initial?.id ?? null)
  const profileSourceRef = useRef(initial?.profileText ? 'remembered' : null)
  // A deep-link prefill already knows the customer; skip the first auto-lookup
  // so it cannot clear that match before the owner edits the field.
  const skipLookupRef = useRef(Boolean(initial?.id))
  const lookupSeqRef = useRef(0)
  const trapRef = useFocusTrap()
  const pickerTrapRef = useFocusTrap(pickerOpen)

  useEffect(() => {
    const t = setTimeout(() => customerRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [])

  // R-041: the search box is the first and only place to start once the
  // picker is open. The picker trap restores focus to the trigger on close.
  useEffect(() => {
    if (!pickerOpen) return
    pickerSearchRef.current?.focus()
  }, [pickerOpen])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  // R-041: search-first. Nothing is listed until the owner types; matching by
  // name or phone then caps the rendered rows at PICKER_CAP.
  const pickerResults = useMemo(() => {
    const query = pickerQuery.trim().toLowerCase()
    const digits = pickerQuery.replace(/\D/g, '')
    if (!query && !digits) return []
    return customers.filter((record) => {
      const nameMatch =
        query && String(record.name ?? '').toLowerCase().includes(query)
      const phoneMatch =
        digits && String(record.phone ?? '').replace(/\D/g, '').includes(digits)
      return Boolean(nameMatch || phoneMatch)
    })
  }, [customers, pickerQuery])

  const visiblePickerResults = pickerResults.slice(0, PICKER_CAP)
  const hasPickerResults = visiblePickerResults.length > 0

  const loadCustomers = useCallback(() => {
    if (customersLoadedRef.current) return
    customersLoadedRef.current = true
    setCustomersLoading(true)
    Promise.resolve(listCustomers())
      .then((list) => setCustomers(Array.isArray(list) ? list : []))
      .catch(() => setCustomers([]))
      .finally(() => setCustomersLoading(false))
  }, [listCustomers])

  // The button opens the picker; the focused row is the button so the trap can
  // hand focus back there when the picker closes.
  const openPicker = useCallback(() => {
    pickerTriggerRef.current?.focus()
    setPickerQuery('')
    setPickerActive(-1)
    setPickerOpen(true)
    loadCustomers()
  }, [loadCustomers])

  const closePicker = useCallback(() => {
    setPickerOpen(false)
    setPickerActive(-1)
  }, [])

  const clearRememberedProfile = useCallback(() => {
    if (profileSourceRef.current !== 'remembered') return
    setProfileText('')
    setProfileEditing(false)
    setRememberProfile(false)
    profileSourceRef.current = null
  }, [])

  const applyLookup = useCallback(
    (result) => {
      if (result?.status === 'ambiguous') {
        matchedIdRef.current = null
        setMatchedCustomer(null)
        setMatchList(result.matches ?? [])
        setLookupStatus('ambiguous')
        clearRememberedProfile()
        return
      }

      const next = result?.customer
      if (!next) {
        matchedIdRef.current = null
        setMatchedCustomer(null)
        setMatchList([])
        setLookupStatus('none')
        clearRememberedProfile()
        return
      }

      if (matchedIdRef.current !== next.id) {
        matchedIdRef.current = next.id
        profileSourceRef.current = 'remembered'
        setProfileText(next.profileText ?? '')
        setProfileEditing(false)
        setRememberProfile(false)
      }
      // A phone-only lookup still needs a customer name for validation/submit.
      setCustomer((prev) => (prev.trim() ? prev : next.name ?? ''))
      setMatchedCustomer(next)
      setMatchList([])
      setLookupStatus('matched')
    },
    [clearRememberedProfile]
  )

  useEffect(() => {
    if (skipLookupRef.current) {
      skipLookupRef.current = false
      return
    }

    const name = customer.trim()
    const phoneValue = phone.trim()
    const phoneDigits = phone.replace(/\D/g, '')

    if (name.length < 2 && phoneDigits.length < 3) {
      lookupSeqRef.current += 1
      const idleTimer = setTimeout(() => {
        if (matchedIdRef.current) {
          matchedIdRef.current = null
          setMatchedCustomer(null)
          setMatchList([])
          clearRememberedProfile()
        }
        setLookupStatus('idle')
      }, 0)
      return () => clearTimeout(idleTimer)
    }

    const seq = ++lookupSeqRef.current
    const timer = setTimeout(() => {
      setLookupStatus('loading')
      Promise.resolve(lookupCustomer({ name, phone: phoneValue }))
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
  }, [customer, phone, lookupCustomer, lookupDebounceMs, applyLookup, clearRememberedProfile])

  const hasLaterOrder = rows.some(
    (r) => r.deadline && deadline && diffDays(r.deadline, deadline) > 0
  )

  function update(key, patch) {
    // If the owner sets a garment deadline while the consignment deadline is
    // empty, use it as the batch deadline instead of blocking submit.
    if (patch.deadline && !deadline) setDeadline(patch.deadline)
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function resetMatchOnQueryChange() {
    if (!matchedIdRef.current && matchList.length === 0) return
    lookupSeqRef.current += 1
    matchedIdRef.current = null
    setMatchedCustomer(null)
    setMatchList([])
    setLookupStatus('idle')
    clearRememberedProfile()
  }

  function handleCustomerChange(value) {
    setCustomer(value)
    resetMatchOnQueryChange()
  }

  function handlePhoneChange(value) {
    setPhone(value)
    resetMatchOnQueryChange()
  }

  function handleProfileChange(value) {
    profileSourceRef.current = 'manual'
    setProfileText(value)
  }

  function chooseMatch(match) {
    lookupSeqRef.current += 1
    matchedIdRef.current = match.id
    profileSourceRef.current = 'remembered'
    setCustomer((prev) => (prev.trim() ? prev : match.name ?? ''))
    setMatchedCustomer(match)
    setProfileText(match.profileText ?? '')
    setProfileEditing(false)
    setRememberProfile(false)
    setMatchList([])
    setLookupStatus('matched')
  }

  // R-039/R-041: picking a saved customer is the zero-typing path. It copies
  // the record verbatim (name, phone, remembered profile) and marks it matched.
  function chooseCustomer(record) {
    if (!record) return
    lookupSeqRef.current += 1
    skipLookupRef.current = true
    matchedIdRef.current = record.id
    profileSourceRef.current = 'remembered'
    setCustomer(record.name ?? '')
    setPhone(record.phone ?? '')
    setMatchedCustomer(record)
    setProfileText(record.profileText ?? '')
    setProfileEditing(false)
    setRememberProfile(false)
    setMatchList([])
    setLookupStatus('matched')
    setPickerOpen(false)
    setPickerQuery('')
    setPickerActive(-1)
  }

  function handlePickerSearchChange(value) {
    setPickerQuery(value)
    setPickerActive(-1)
  }

  function handlePickerSearchKeyDown(e) {
    if (e.key === 'ArrowDown') {
      if (visiblePickerResults.length === 0) return
      e.preventDefault()
      setPickerActive((prev) =>
        prev < 0 ? 0 : Math.min(prev + 1, visiblePickerResults.length - 1)
      )
      return
    }

    if (e.key === 'ArrowUp') {
      if (visiblePickerResults.length === 0) return
      e.preventDefault()
      setPickerActive((prev) =>
        prev <= 0 ? visiblePickerResults.length - 1 : prev - 1
      )
      return
    }

    if (e.key === 'Enter') {
      // Never let Enter inside the picker submit the surrounding create form.
      e.preventDefault()
      const picked =
        visiblePickerResults[pickerActive] ??
        (visiblePickerResults.length === 1 ? visiblePickerResults[0] : null)
      if (picked) chooseCustomer(picked)
    }
  }

  function handlePickerKeyDown(e) {
    if (e.key !== 'Escape') return
    e.preventDefault()
    // Keep the picker's Escape from reaching the create modal's window handler.
    e.stopPropagation()
    closePicker()
  }

  function useNewCustomer() {
    lookupSeqRef.current += 1
    matchedIdRef.current = null
    profileSourceRef.current = null
    setMatchedCustomer(null)
    setProfileText('')
    setProfileEditing(false)
    setRememberProfile(false)
    setMatchList([])
    setLookupStatus('none')
  }

  function submit(e) {
    e.preventDefault()
    const clean = rows.filter((r) => r.title.trim())
    const derivedDeadline = deadline || clean.find((r) => r.deadline)?.deadline || ''
    const missing = []
    if (!customer.trim()) missing.push('customer name')
    if (!derivedDeadline) missing.push('consignment deadline')
    if (!clean.length) missing.push('at least one garment title')
    if (missing.length > 0) {
      const list =
        missing.length === 1
          ? missing[0]
          : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`
      setError(`${list.charAt(0).toUpperCase()}${list.slice(1)} ${missing.length === 1 ? 'is' : 'are'} required.`)
      return
    }
    onSubmit({
      customer: customer.trim(),
      phone: phone.trim(),
      deadline: derivedDeadline,
      orders: clean.map((r) => ({ title: r.title.trim(), note: r.note.trim(), deadline: r.deadline || derivedDeadline })),
      photos: clean.map((r) => r.files),
      profileText: profileText.trim(),
      consignmentText: consignmentText.trim(),
      rememberProfile: Boolean(matchedCustomer && rememberProfile),
      ...(matchedCustomer ? { customerId: matchedCustomer.id } : {}),
    })
  }

  const inputBaseClass =
    'px-3.5 py-2.5 rounded-xl bg-obsidian border hairline text-sm text-ivory placeholder:text-stone/50 focus:outline-none focus:border-terracotta/60 transition-colors'
  const inputClass = `${inputBaseClass} w-full`

  return (
    <div
      className="sheet-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
      data-testid="create-modal"
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-modal-title"
        className="sheet-modal modal-animate relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-charcoal border hairline-strong shadow-modal overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b hairline bg-elevated/50">
          <div>
            <h2 id="create-modal-title" className="font-editorial text-2xl text-ivory font-medium m-0">New Bespoke Consignment</h2>
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-stone mt-0.5 mb-0">
              Assign customer batch &amp; individual garment pieces
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            disabled={submitting}
            className="sheet-close p-2 rounded-lg text-stone hover:text-ivory hover:bg-white/5 transition-colors border-0 bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="block">
              <label
                htmlFor="create-customer-name"
                className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5"
              >
                Customer Name *
              </label>
              <input
                id="create-customer-name"
                ref={customerRef}
                type="text"
                value={customer}
                onChange={(e) => handleCustomerChange(e.target.value)}
                placeholder="e.g., Rhea Malhotra"
                className={inputClass}
              />
              <button
                type="button"
                ref={pickerTriggerRef}
                onClick={openPicker}
                aria-haspopup="dialog"
                className="mt-1.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border hairline bg-elevated px-3 text-xs font-medium text-ivory transition-colors hover:border-ivory/25 hover:text-ivory"
              >
                <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                Add existing customer
              </button>
            </div>
            <label className="block">
              <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
                Phone (optional)
              </span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="e.g., +91 98765 43210"
                className={`${inputClass} font-mono`}
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
                Consignment Deadline *
              </span>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </label>
          </div>

          {lookupStatus === 'loading' && (
            <p role="status" className="text-[11px] font-mono uppercase tracking-[0.14em] text-stone m-0">
              Looking up customer…
            </p>
          )}
          {lookupStatus === 'matched' && matchedCustomer && (
            <p role="status" className="text-[11px] font-mono uppercase tracking-[0.14em] text-sage m-0">
              Matched {matchedCustomer.name}
              {matchedCustomer.phone ? ` · ${matchedCustomer.phone}` : ''}
            </p>
          )}
          {lookupStatus === 'ambiguous' && (
            <div
              data-testid="customer-picker"
              role="group"
              aria-label="Ambiguous customer matches"
              className="border hairline bg-obsidian/70 p-3.5 space-y-2"
            >
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-ivory m-0">
                Multiple customers match — choose one
              </p>
              <ul className="space-y-1.5 list-none m-0 p-0">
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
              <button
                type="button"
                onClick={useNewCustomer}
                className="rounded-none border-0 bg-transparent p-0 text-[11px] font-mono uppercase tracking-[0.12em] text-stone hover:text-ivory transition-colors"
              >
                None of these — new customer
              </button>
            </div>
          )}

          <CustomerSections
            idPrefix="create-customer"
            profileText={profileText}
            consignmentText={consignmentText}
            onProfileChange={handleProfileChange}
            onConsignmentChange={setConsignmentText}
            profileReadOnly={Boolean(matchedCustomer) && !profileEditing}
            onEditProfile={() => setProfileEditing(true)}
            showRemember={Boolean(matchedCustomer)}
            rememberProfile={rememberProfile}
            onRememberChange={setRememberProfile}
            customerName={matchedCustomer?.name ?? ''}
            disabled={submitting}
          />

          {hasLaterOrder && (
            <div
              role="alert"
              data-testid="deadline-warning"
              className="alert-amber px-3.5 py-2.5 rounded-xl bg-terracotta/10 border border-terracotta/30 text-xs text-terracotta flex items-center gap-2"
            >
              <AlertTriangle size={16} className="shrink-0" />
              <span>One or more garment deadlines are set after the parent consignment deadline.</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-stone">
                Garment Orders
              </span>
              <button
                type="button"
                onClick={() => setRows((prev) => [...prev, blankRow()])}
                className="action-link inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:text-terracotta/80 transition-colors bg-transparent border-0 p-0"
              >
                <Plus size={14} strokeWidth={2.2} />
                Add Garment
              </button>
            </div>

            <div className="space-y-3">
              {rows.map((row) => (
                <div key={row.key} className="p-3.5 rounded-xl bg-obsidian/70 border hairline space-y-2.5">
                  <div className="garment-row flex items-center gap-2">
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) => update(row.key, { title: e.target.value })}
                      placeholder="Garment title (e.g., Zari Silk Blouse)"
                      aria-label="Garment title"
                      className={`garment-title ${inputBaseClass} min-w-0 flex-1`}
                    />
                    <input
                      type="date"
                      title="Optional individual garment deadline"
                      aria-label="Garment deadline"
                      value={row.deadline}
                      onChange={(e) => update(row.key, { deadline: e.target.value })}
                      className={`garment-deadline ${inputBaseClass} w-36 shrink-0 font-mono`}
                    />
                    <button
                      type="button"
                      title="Remove garment"
                      aria-label="Remove garment"
                      disabled={rows.length === 1}
                      onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                      className="garment-remove p-2 rounded-lg text-stone hover:text-crimson hover:bg-crimson/10 transition-colors border-0 bg-transparent disabled:opacity-30"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={row.note}
                    onChange={(e) => update(row.key, { note: e.target.value })}
                    placeholder="Stitching notes (measurements, neckline, lining, motif…)"
                    aria-label="Stitching notes"
                    className={inputClass}
                  />
                  {allowPhotos && (
                    <DropZone
                      files={row.files}
                      onFiles={(files) => update(row.key, { files: [...row.files, ...files] })}
                      onRemove={(i) => update(row.key, { files: row.files.filter((_, idx) => idx !== i) })}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-crimson m-0" data-testid="create-error">
              {error}
            </p>
          )}

          <div className="pt-4 border-t hairline flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-elevated border hairline text-xs font-medium text-stone hover:text-ivory transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary px-5 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors shadow-lg shadow-black/30 border-0 disabled:opacity-60"
            >
              {submitting ? 'Creating…' : 'Create Consignment'}
            </button>
          </div>
        </form>

        {pickerOpen && (
          <div
            className="customer-picker-overlay absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
            data-testid="customer-picker-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closePicker()
            }}
          >
            <div
              ref={pickerTrapRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-picker-title"
              data-testid="customer-picker-dialog"
              onKeyDown={handlePickerKeyDown}
              className="sheet-modal modal-animate flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border hairline-strong bg-charcoal shadow-modal"
            >
              <h2 id="customer-picker-title" className="sr-only">
                Add existing customer
              </h2>

              <div className="flex shrink-0 items-center gap-2 border-b hairline px-4 py-3">
                <Search size={16} aria-hidden="true" className="shrink-0 text-stone" />
                <input
                  ref={pickerSearchRef}
                  type="search"
                  value={pickerQuery}
                  onChange={(e) => handlePickerSearchChange(e.target.value)}
                  onKeyDown={handlePickerSearchKeyDown}
                  role="combobox"
                  aria-label="Search by name or phone"
                  aria-autocomplete="list"
                  aria-expanded={hasPickerResults}
                  aria-controls={hasPickerResults ? PICKER_ID : undefined}
                  aria-activedescendant={
                    pickerActive >= 0 && visiblePickerResults[pickerActive]
                      ? pickerOptionId(pickerActive)
                      : undefined
                  }
                  placeholder="Search by name or phone"
                  className="min-w-0 flex-1 border-0 bg-transparent font-mono text-sm text-ivory outline-none placeholder:text-stone/50"
                />
                <button
                  type="button"
                  onClick={closePicker}
                  aria-label="Close customer picker"
                  className="shrink-0 border-0 bg-transparent p-1.5 text-stone transition-colors hover:text-ivory"
                >
                  <X size={16} />
                </button>
              </div>

              <div
                className="min-h-0 flex-1 overflow-y-auto"
                tabIndex={hasPickerResults ? 0 : undefined}
                role={hasPickerResults ? 'group' : undefined}
                aria-label={hasPickerResults ? 'Customer results' : undefined}
              >
                {hasPickerResults ? (
                  <ul
                    id={PICKER_ID}
                    role="listbox"
                    aria-label="Existing customers"
                    className="list-none m-0 p-1.5 space-y-1"
                  >
                    {visiblePickerResults.map((record, index) => (
                      <li
                        key={record.id}
                        id={pickerOptionId(index)}
                        role="option"
                        aria-selected={pickerActive === index}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => chooseCustomer(record)}
                        className={`flex cursor-pointer items-baseline justify-between gap-3 border px-3 py-2 text-xs transition-colors ${
                          pickerActive === index
                            ? 'border-terracotta/60 bg-elevated text-ivory'
                            : 'border-transparent text-ivory hover:border-terracotta/60'
                        }`}
                      >
                        <span className="font-medium">{record.name}</span>
                        {record.phone ? (
                          <span className="font-mono text-[11px] text-stone">{record.phone}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : pickerQuery.trim() ? (
                  customersLoading ? (
                    <p
                      role="status"
                      className="m-0 px-4 py-10 text-center text-[11px] font-mono uppercase tracking-[0.14em] text-stone"
                    >
                      Loading customers…
                    </p>
                  ) : (
                    <p className="m-0 px-4 py-10 text-center text-[11px] font-mono uppercase tracking-[0.14em] text-stone">
                      No customers match “{pickerQuery.trim()}”. Submitting this name will create a
                      new customer.
                    </p>
                  )
                ) : (
                  <p className="m-0 px-4 py-10 text-center text-[11px] font-mono uppercase tracking-[0.14em] text-stone">
                    Type a name or phone to search
                  </p>
                )}
              </div>

              {pickerResults.length > PICKER_CAP ? (
                <p className="m-0 shrink-0 border-t hairline px-4 py-2 text-[11px] font-mono uppercase tracking-[0.14em] text-stone">
                  Showing {PICKER_CAP} of {pickerResults.length} — keep typing to narrow
                </p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
