import { STATUSES } from '../lib/status'

const STATUS_LABELS = {
  YET_TO_START: 'Yet to start',
  IN_PROGRESS: 'In progress',
  FINISHED: 'Finished',
}

const labelClass =
  'block text-[10px] font-mono uppercase tracking-[0.14em] text-stone'

const fieldClass =
  'mt-1 block w-full rounded-none border hairline bg-obsidian px-3 py-2 text-sm text-ivory placeholder:text-stone/50 focus:outline-none focus:border-terracotta/60 transition-colors'

const rowAction =
  'rounded-none border hairline bg-transparent px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.08em] text-terracotta hover:text-ivory hover:border-terracotta/60 transition-colors disabled:opacity-40 disabled:hover:text-terracotta'

const removeAction =
  'rounded-none border hairline border-crimson/50 bg-transparent px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.08em] text-crimson hover:text-ivory hover:bg-crimson/20 transition-colors disabled:opacity-40'

function garmentLabel(order, index) {
  return (order?.title ?? '').trim() || `garment ${index + 1}`
}

/**
 * One editable garment row inside the drawer's edit mode.
 *
 * Pure presentation: every field change and structural action is reported to
 * the parent draft. Native buttons/inputs keep the row keyboard accessible.
 */
export function OrderEditRow({
  order,
  index,
  count,
  onChange,
  onMove,
  onRemove,
  disabled = false,
}) {
  const prefix = `order-edit-${order.key ?? order.id ?? index}`
  const label = garmentLabel(order, index)
  const isFirst = index === 0
  const isLast = index === count - 1

  return (
    <article
      className="rounded-none border hairline bg-elevated/60 p-3.5 space-y-2.5"
      data-testid={`order-edit-row-${order.id ?? order.key ?? index}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-stone">
          Piece {index + 1} / {count}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onMove('up')}
            disabled={disabled || isFirst}
            aria-label={`Move up ${label}`}
            className={rowAction}
          >
            Move up
          </button>
          <button
            type="button"
            onClick={() => onMove('down')}
            disabled={disabled || isLast}
            aria-label={`Move down ${label}`}
            className={rowAction}
          >
            Move down
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Remove ${label}`}
            className={removeAction}
          >
            Remove
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5">
        <label htmlFor={`${prefix}-title`} className={labelClass}>
          Title
          <input
            id={`${prefix}-title`}
            type="text"
            value={order.title ?? ''}
            onChange={(e) => onChange({ title: e.target.value })}
            disabled={disabled}
            aria-label={`Garment ${index + 1} title`}
            placeholder="Garment title"
            className={fieldClass}
          />
        </label>
        <label htmlFor={`${prefix}-status`} className={labelClass}>
          Status
          <select
            id={`${prefix}-status`}
            value={order.status ?? 'YET_TO_START'}
            onChange={(e) => onChange({ status: e.target.value })}
            disabled={disabled}
            aria-label={`Garment ${index + 1} status`}
            className={`${fieldClass} font-mono`}
          >
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status] ?? status}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-2.5">
        <label htmlFor={`${prefix}-deadline`} className={labelClass}>
          Deadline
          <input
            id={`${prefix}-deadline`}
            type="date"
            value={order.deadline ?? ''}
            onChange={(e) => onChange({ deadline: e.target.value })}
            disabled={disabled}
            aria-label={`Garment ${index + 1} deadline`}
            className={`${fieldClass} font-mono`}
          />
        </label>
        <label htmlFor={`${prefix}-note`} className={labelClass}>
          Stitching notes
          <input
            id={`${prefix}-note`}
            type="text"
            value={order.note ?? ''}
            onChange={(e) => onChange({ note: e.target.value })}
            disabled={disabled}
            aria-label={`Garment ${index + 1} stitching notes`}
            placeholder="Measurements, neckline, lining, motif…"
            className={fieldClass}
          />
        </label>
      </div>
    </article>
  )
}
