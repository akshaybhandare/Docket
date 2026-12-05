import { Paperclip } from 'lucide-react'

export function UnassignedStrip({ orders, onAttach }) {
  if (orders.length === 0) return null
  return (
    <div
      className="mb-4 px-4 py-3 rounded-xl bg-elevated/70 border hairline flex flex-wrap items-center gap-2"
      data-testid="unassigned-strip"
    >
      <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-stone mr-1">
        Unassigned ({orders.length})
      </span>
      {orders.map((o) => (
        <span
          key={o.id}
          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-obsidian border hairline text-xs text-ivory/90"
        >
          <Paperclip size={11} className="text-stone" />
          {o.title}
          <button
            type="button"
            onClick={() => onAttach(o)}
            className="action-link text-terracotta hover:text-terracotta/80 text-[11px] font-mono uppercase tracking-wider bg-transparent border-0 p-0 cursor-pointer"
          >
            Attach
          </button>
        </span>
      ))}
    </div>
  )
}
