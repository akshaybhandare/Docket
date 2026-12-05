import { ChevronDown } from 'lucide-react'
import { formatShortDate, getCountdownMeta } from '../lib/dates'
import { canArchive } from '../lib/lifecycle'
import { getConsignmentStats } from '../lib/stats'
import { STATUSES } from '../lib/status'
import { OrderCard } from './OrderCard'

const LANE_LABELS = {
  YET_TO_START: 'Yet to Start',
  IN_PROGRESS: 'In Progress',
  FINISHED: 'Finished',
}

function StackedBar({ stats }) {
  const pctFinished = stats.total ? (stats.finished / stats.total) * 100 : 0
  const pctProgress = stats.total ? (stats.inProgress / stats.total) * 100 : 0
  const pctYet = Math.max(0, 100 - pctFinished - pctProgress)
  return (
    <div className="stacked-bar w-full h-1.5 rounded-full bg-obsidian overflow-hidden flex gap-[2px]">
      {pctFinished > 0 && <div className="h-full bg-sage transition-all duration-300" style={{ width: `${pctFinished}%` }} />}
      {pctProgress > 0 && (
        <div className="h-full bg-terracotta transition-all duration-300" style={{ width: `${pctProgress}%` }} />
      )}
      {pctYet > 0 && <div className="h-full bg-white/10 transition-all duration-300" style={{ width: `${pctYet}%` }} />}
    </div>
  )
}

export function ConsignmentRow({
  consignment,
  collapsed,
  onToggleCollapse,
  onStep,
  onOpenDrawer,
  onArchive,
  drag,
  onCardDragStart,
  onCardDragEnd,
  onZoneDragOver,
  onZoneDragLeave,
  onZoneDrop,
  overZone,
}) {
  const stats = getConsignmentStats(consignment)
  const cd = getCountdownMeta(consignment.deadline)
  const archivable = canArchive({ isReady: stats.isReady, archived: consignment.archived })

  const badgeClass = stats.isReady
    ? 'badge badge-ready bg-sage/12 text-sage border-sage/30'
    : cd.tone === 'crimson'
      ? 'badge badge-overdue bg-crimson/15 text-crimson border-crimson/35'
      : cd.tone === 'terracotta'
        ? 'badge badge-due bg-terracotta/15 text-terracotta border-terracotta/35'
        : 'badge badge-neutral bg-obsidian text-stone border-white/10'

  const dimmed = drag && drag.consignmentId !== consignment.id
  const rowMatches = drag && drag.consignmentId === consignment.id

  const lane = (status) => {
    const orders = consignment.orders.filter((o) => o.status === status)
    const zoneKey = `${consignment.id}:${status}`
    const isOver = overZone === zoneKey
    const overClass = isOver
      ? status === 'FINISHED'
        ? 'drag-over-finished'
        : 'drag-over'
      : ''
    return (
      <div
        key={status}
        className={`lane dropzone rounded-xl p-2 bg-obsidian/35 border hairline space-y-2.5 min-h-[126px] ${rowMatches ? 'valid-target' : ''} ${overClass}`}
        data-testid={`zone-${status}`}
        data-lane-label={LANE_LABELS[status]}
        data-lane-count={orders.length}
        data-drop-consignment={consignment.id}
        data-drop-status={status}
        onDragOver={(e) => onZoneDragOver(e, consignment.id, status)}
        onDragLeave={(e) => onZoneDragLeave(e, consignment.id, status)}
        onDrop={(e) => onZoneDrop(e, consignment.id, status)}
      >
        {orders.length ? (
          orders.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              consignment={consignment}
              onStep={(order, delta) => onStep(order, delta, consignment.id)}
              dragging={drag?.orderId === o.id}
              onDragStart={(e, order) => onCardDragStart(e, order, consignment.id)}
              onDragEnd={onCardDragEnd}
            />
          ))
        ) : (
          <div className="empty-slot h-full min-h-[108px] flex items-center justify-center rounded-lg border border-dashed border-white/[0.05] text-[11px] font-mono text-stone/35">
            <span className="empty-dark">Drop here</span>
            <span className="empty-light" aria-hidden="true">
              — Empty —
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={`swimlane-row rounded-2xl bg-charcoal/85 border transition-all cursor-pointer ${
        stats.isReady ? 'border-sage/35 ready-glow' : 'hairline'
      } ${dimmed ? 'swimlane-dimmed' : ''}`}
      data-swimlane-id={consignment.id}
      data-testid={`row-${consignment.id}`}
      onClick={(e) => {
        if (e.target.closest('button') || e.target.closest('input') || e.target.closest('a')) return
        onOpenDrawer?.(consignment.id)
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-[270px_1fr_1fr_1fr] gap-3 p-3">
        <div className="summary-panel flex flex-col justify-between p-2.5 rounded-xl bg-obsidian/55 border hairline">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="record-code font-mono text-[10px] uppercase tracking-[0.16em] text-stone/75">
                  #{consignment.id}
                </span>
                <h3 className="customer-name font-editorial text-[23px] leading-tight text-ivory font-medium mt-0.5 mb-0">
                  <button
                    type="button"
                    onClick={() => onOpenDrawer?.(consignment.id)}
                    aria-label={`Open details for ${consignment.customer}`}
                    className="customer-name bg-transparent border-0 p-0 text-left font-editorial text-[23px] leading-tight text-ivory font-medium hover:text-ivory/85 transition-colors"
                  >
                    {consignment.customer}
                  </button>
                </h3>
              </div>
              <button
                type="button"
                onClick={onToggleCollapse}
                title={collapsed ? 'Expand row' : 'Collapse row'}
                aria-label={collapsed ? 'Expand row' : 'Collapse row'}
                className="p-1.5 rounded-lg text-stone hover:text-ivory hover:bg-white/5 transition-colors border-0 bg-transparent"
              >
                <ChevronDown
                  size={16}
                  strokeWidth={1.8}
                  className={`transition-transform ${collapsed ? '-rotate-90' : ''}`}
                />
              </button>
            </div>

            <div
              className={`deadline-stamp mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${badgeClass}`}
            >
              <span>{formatShortDate(consignment.deadline)}</span>
              <span className="opacity-50">·</span>
              <span>{stats.isReady ? 'Ready' : cd.label}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="progress-meta flex items-center justify-between text-[11px] font-mono">
              <span className={stats.isReady ? 'text-sage' : 'text-stone'}>
                {stats.finished}/{stats.total} Done
              </span>
              <span className="text-stone/60">
                {stats.inProgress > 0
                  ? `${stats.inProgress} active`
                  : stats.isReady
                    ? '100%'
                    : 'Queued'}
              </span>
            </div>
            <StackedBar stats={stats} />
            {stats.isReady && (
              <div className="mt-2.5 flex items-stretch gap-2">
                <div className="ready-stamp badge badge-ready flex-1 py-2 px-3 rounded-xl bg-sage/15 border border-sage/40 text-sage text-[11px] font-mono uppercase tracking-[0.1em] font-medium text-center">
                  Ready for Pickup
                </div>
                {archivable && (
                  <button
                    type="button"
                    onClick={() => onArchive?.(consignment.id)}
                    className="archive-action inline-flex items-center justify-center px-3 rounded-none border border-ivory bg-ivory text-obsidian text-[11px] font-mono uppercase tracking-[0.1em] font-medium hover:bg-transparent hover:text-ivory transition-colors"
                  >
                    Archive
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {collapsed ? (
          <div className="md:col-span-3 flex items-center justify-between px-5 py-3 rounded-xl bg-obsidian/30 border hairline border-dashed">
            <div className="flex flex-wrap items-center gap-2">
              {consignment.orders.map((o) => (
                <span
                  key={o.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-elevated border hairline text-xs text-ivory/85"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      o.status === 'FINISHED'
                        ? 'bg-sage'
                        : o.status === 'IN_PROGRESS'
                          ? 'bg-terracotta'
                          : 'bg-slateMuted'
                    }`}
                  />
                  {o.title}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="text-xs font-mono text-stone hover:text-ivory ml-4 shrink-0 bg-transparent border-0 p-0"
            >
              Expand →
            </button>
          </div>
        ) : (
          STATUSES.map((status) => lane(status))
        )}
      </div>
    </div>
  )
}
