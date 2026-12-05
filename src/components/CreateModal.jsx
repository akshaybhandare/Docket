import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Plus, X } from 'lucide-react'
import { diffDays, todayIso } from '../lib/dates'
import { useFocusTrap } from '../lib/useFocusTrap'
import { DropZone } from './DropZone'

function defaultDeadline() {
  const d = new Date()
  d.setDate(d.getDate() + 10)
  return todayIso(d)
}

let rowKey = 0
function blankRow() {
  return { key: ++rowKey, title: '', note: '', deadline: '', files: [] }
}

export function CreateModal({ onClose, onSubmit, allowPhotos = false, submitting = false }) {
  const [customer, setCustomer] = useState('')
  const [deadline, setDeadline] = useState(defaultDeadline)
  const [rows, setRows] = useState(() => [blankRow(), blankRow()])
  const [error, setError] = useState('')
  const customerRef = useRef(null)
  const trapRef = useFocusTrap()

  useEffect(() => {
    const t = setTimeout(() => customerRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  const hasLaterOrder = rows.some(
    (r) => r.deadline && deadline && diffDays(r.deadline, deadline) > 0
  )

  function update(key, patch) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function submit(e) {
    e.preventDefault()
    const clean = rows.filter((r) => r.title.trim())
    if (!customer.trim() || !deadline || clean.length === 0) {
      setError('Customer, deadline, and at least one garment title are required.')
      return
    }
    onSubmit({
      customer: customer.trim(),
      deadline,
      orders: clean.map((r) => ({ title: r.title.trim(), note: r.note.trim(), deadline: r.deadline || deadline })),
      photos: clean.map((r) => r.files),
    })
  }

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-obsidian border hairline text-sm text-ivory placeholder:text-stone/50 focus:outline-none focus:border-terracotta/60 transition-colors'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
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
        className="modal-animate w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-charcoal border hairline-strong shadow-modal overflow-hidden"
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
            className="p-2 rounded-lg text-stone hover:text-ivory hover:bg-white/5 transition-colors border-0 bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
                Customer Name *
              </span>
              <input
                ref={customerRef}
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="e.g., Rhea Malhotra"
                className={inputClass}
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
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) => update(row.key, { title: e.target.value })}
                      placeholder="Garment title (e.g., Zari Silk Blouse)"
                      aria-label="Garment title"
                      className={`${inputClass} flex-1`}
                    />
                    <input
                      type="date"
                      title="Optional individual garment deadline"
                      aria-label="Garment deadline"
                      value={row.deadline}
                      onChange={(e) => update(row.key, { deadline: e.target.value })}
                      className={`${inputClass} w-36 font-mono`}
                    />
                    <button
                      type="button"
                      title="Remove garment"
                      aria-label="Remove garment"
                      disabled={rows.length === 1}
                      onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                      className="p-2 rounded-lg text-stone hover:text-crimson hover:bg-crimson/10 transition-colors border-0 bg-transparent disabled:opacity-30"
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
      </div>
    </div>
  )
}
