import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useFocusTrap } from '../lib/useFocusTrap'

export function AttachOrderModal({ order, consignments = [], onClose, onAttach, submitting = false }) {
  const [target, setTarget] = useState('')
  const trapRef = useFocusTrap()
  const selectRef = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => selectRef.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  if (!order) return null

  return (
    <div
      className="sheet-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
      data-testid="attach-modal"
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="attach-modal-title"
        className="sheet-modal modal-animate w-full max-w-md rounded-2xl bg-charcoal border hairline-strong shadow-modal overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b hairline bg-elevated/50">
          <div>
            <h2 id="attach-modal-title" className="font-editorial text-2xl text-ivory font-medium m-0">Attach Order</h2>
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-stone mt-0.5 mb-0">
              {order.title}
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

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (target) onAttach(order.id, target)
          }}
          className="p-6 space-y-4"
        >
          <label className="block">
            <span className="block text-[11px] font-mono uppercase tracking-[0.15em] text-stone mb-1.5">
              Consignment *
            </span>
            <select
              ref={selectRef}
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-obsidian border hairline text-sm text-ivory focus:outline-none focus:border-terracotta/60 transition-colors font-mono"
            >
              <option value="">Choose a consignment…</option>
              {consignments.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer} (#{c.id}) — due {c.deadline?.slice(0, 10)}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-end gap-2.5">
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
              disabled={!target || submitting}
              className="btn-primary px-5 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors shadow-lg shadow-black/30 border-0 disabled:opacity-50"
            >
              {submitting ? 'Attaching…' : 'Attach'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
