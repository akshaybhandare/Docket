import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { DropZone } from './DropZone'
import { useFocusTrap } from '../lib/useFocusTrap'

export function OrderModal({ onClose, onSubmit, consignments = [], allowPhotos = false, submitting = false }) {
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [deadline, setDeadline] = useState('')
  const [consignment, setConsignment] = useState('')
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const titleRef = useRef(null)
  const trapRef = useFocusTrap()

  useEffect(() => {
    const t = setTimeout(() => titleRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  function submit(e) {
    e.preventDefault()
    if (!title.trim()) {
      setError('A garment title is required.')
      return
    }
    onSubmit({
      title: title.trim(),
      note: note.trim(),
      deadline: deadline || null,
      consignment: consignment || null,
      files,
    })
  }

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-obsidian border hairline text-sm text-ivory placeholder:text-stone/50 focus:outline-none focus:border-terracotta/60 transition-colors'

  return (
    <div
      className="sheet-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
      data-testid="order-modal"
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-modal-title"
        className="sheet-modal modal-animate w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-charcoal border hairline-strong shadow-modal overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b hairline bg-elevated/50">
          <div>
            <h2 id="order-modal-title" className="font-editorial text-2xl text-ivory font-medium m-0">New Garment Order</h2>
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-stone mt-0.5 mb-0">
              Standalone piece — attach to a consignment now or later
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

        <form onSubmit={submit} className="p-6 overflow-y-auto space-y-4">
          <label className="block">
            <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
              Garment Title *
            </span>
            <input
              ref={titleRef}
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Zari Silk Blouse"
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
              Stitching Notes
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Neckline, lining, motif…"
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
                Deadline
              </span>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
                Consignment
              </span>
              <select
                value={consignment}
                onChange={(e) => setConsignment(e.target.value)}
                className={`${inputClass} font-mono`}
              >
                <option value="">None — attach later</option>
                {consignments.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customer} (#{c.id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {allowPhotos && (
            <DropZone
              files={files}
              onFiles={(next) => setFiles((prev) => [...prev, ...next])}
              onRemove={(i) => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
            />
          )}

          {error && (
            <p role="alert" className="text-xs text-crimson m-0" data-testid="order-error">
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
              {submitting ? 'Creating…' : 'Create Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
