import { AlertTriangle, Check, ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react'
import { diffDays, formatShortDate } from '../lib/dates'
import { STATUSES, stepStatus } from '../lib/status'
import { photoUrl } from '../lib/api'

function DeadlineBadge({ order, consignment }) {
  const effective = order.deadline || consignment.deadline
  const days = diffDays(effective)
  const earlierThanParent =
    order.deadline && diffDays(order.deadline, consignment.deadline) < 0

  if (order.status === 'FINISHED') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-sage/85">
        <Check size={12} strokeWidth={2.2} />
        Done · {formatShortDate(effective)}
      </span>
    )
  }

  if (days < 0) {
    return (
      <span className="badge badge-overdue inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-crimson/15 border border-crimson/35 text-[11px] font-mono text-crimson">
        <AlertTriangle size={11} strokeWidth={2.2} />
        Due {formatShortDate(effective)}
      </span>
    )
  }

  if (days <= 2 || earlierThanParent) {
    return (
      <span className="badge badge-due inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-terracotta/15 border border-terracotta/35 text-[11px] font-mono text-terracotta">
        <AlertTriangle size={11} strokeWidth={2.2} />
        Due {formatShortDate(effective)}
      </span>
    )
  }

  return (
    <span className="text-[11px] font-mono text-stone/80">Due {formatShortDate(effective)}</span>
  )
}

const stripe = {
  FINISHED: 'border-l-sage/70',
  IN_PROGRESS: 'border-l-terracotta/80',
  YET_TO_START: 'border-l-slateMuted/50',
}

export function OrderCard({ order, consignment, onStep, dragging, onDragStart, onDragEnd }) {
  const canBack = STATUSES.indexOf(order.status) > 0
  const canForward = stepStatus(order.status, 1) !== null

  return (
    <div
      className={`order-card group relative rounded-xl bg-elevated/95 border hairline border-l-2 ${stripe[order.status]} p-3.5 cursor-grab active:cursor-grabbing select-none ${
        dragging ? 'dragging' : ''
      }`}
      draggable
      data-status={order.status}
      data-testid={`order-${order.id}`}
      onDragStart={(e) => onDragStart(e, order)}
      onDragEnd={onDragEnd}
    >
      <div className="flex items-start gap-2.5">
        {order.photos?.length > 0 && (
          <img
            src={photoUrl(order.id, order.photos[0], true)}
            alt=""
            loading="lazy"
            className="order-thumb w-10 h-10 rounded-md object-cover border hairline shrink-0"
            data-testid={`thumb-${order.id}`}
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4
              className={`order-title text-[13px] font-medium text-ivory leading-snug m-0 ${
                order.status === 'FINISHED' ? 'text-ivory/80' : ''
              }`}
            >
              {order.title}
            </h4>
            <div className="flex items-center gap-1 shrink-0 opacity-85 sm:opacity-40 group-hover:opacity-100 transition-opacity">
              {canBack && (
                <button
                  type="button"
                  onClick={() => onStep(order, -1)}
                  title="Move back"
                  aria-label={`Move ${order.title} back`}
                  className="w-6 h-6 rounded-md bg-charcoal border hairline flex items-center justify-center text-stone hover:text-ivory hover:border-ivory/25 transition-colors p-0"
                >
                  <ChevronLeft size={14} />
                </button>
              )}
              {canForward && (
                <button
                  type="button"
                  onClick={() => onStep(order, 1)}
                  title="Advance stage"
                  aria-label={`Advance ${order.title}`}
                  className="w-6 h-6 rounded-md bg-charcoal border hairline flex items-center justify-center text-stone hover:text-ivory hover:border-ivory/25 transition-colors p-0"
                >
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
          </div>

          {order.note && (
            <p className="mt-1.5 text-[11px] text-stone leading-relaxed line-clamp-2 m-0">{order.note}</p>
          )}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t hairline flex items-center justify-between gap-2">
        <DeadlineBadge order={order} consignment={consignment} />
        <span className="flex items-center gap-2.5 shrink-0">
          {order.photos?.length > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-mono text-stone/70"
              title={`${order.photos.length} photo${order.photos.length > 1 ? 's' : ''}`}
            >
              <ImageIcon size={11} />
              {order.photos.length}
            </span>
          )}
          <span className="text-[10px] font-mono text-stone/40 uppercase tracking-widest select-none" aria-hidden="true">
            ⋮⋮
          </span>
        </span>
      </div>
    </div>
  )
}
