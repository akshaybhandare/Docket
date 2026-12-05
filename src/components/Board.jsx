import { getConsignmentStats } from '../lib/stats'
import { ConsignmentRow } from './ConsignmentRow'

const columnMeta = [
  { status: 'YET_TO_START', label: 'Yet to Start', dot: 'bg-slateMuted', headerClass: 'text-stone', badgeClass: 'badge-neutral bg-charcoal border hairline text-stone' },
  { status: 'IN_PROGRESS', label: 'In Progress', dot: 'bg-terracotta', headerClass: 'text-terracotta/90', badgeClass: 'badge-due bg-terracotta/10 border border-terracotta/25 text-terracotta' },
  { status: 'FINISHED', label: 'Finished', dot: 'bg-sage', headerClass: 'text-sage/90', badgeClass: 'badge-ready bg-sage/10 border border-sage/25 text-sage' },
]

export function Board({
  consignments,
  collapsedIds,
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
  const totals = { YET_TO_START: 0, IN_PROGRESS: 0, FINISHED: 0 }
  consignments.forEach((c) => {
    const s = getConsignmentStats(c)
    totals.YET_TO_START += s.yetToStart
    totals.IN_PROGRESS += s.inProgress
    totals.FINISHED += s.finished
  })

  return (
    <div className="overflow-x-auto pb-4">
      <div className="board-frame min-w-0 md:min-w-[960px]">
        {/* Phone-only lane totals; the desktop grid head is hidden below md. */}
        <div
          className="md:hidden mb-3 flex flex-wrap items-center gap-2"
          data-testid="board-mobile-summary"
        >
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-stone">
            {consignments.length} active
          </span>
          {columnMeta.map((col) => (
            <span
              key={col.status}
              className={`inline-flex items-center gap-1.5 border hairline px-2 py-1 text-[10px] font-mono uppercase tracking-[0.12em] ${col.headerClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${col.dot}`} />
              {col.label}
              <span className="tabular-nums">{totals[col.status]}</span>
            </span>
          ))}
        </div>

        <div className="board-head hidden md:grid sticky top-0 z-20 grid-cols-[270px_1fr_1fr_1fr] gap-3 py-3 px-2 bg-obsidian/90 backdrop-blur-md border-b hairline mb-3">
          <div className="customer-head flex items-center justify-between px-2">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone">
              Consignment
            </span>
            <span className="text-[11px] font-mono text-stone/70">{consignments.length} active</span>
          </div>
          {columnMeta.map((col, i) => (
            <div key={col.status} className="lane-head flex items-center justify-between px-3">
              <div className="flex items-center gap-2">
                <span className="lane-index" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className={`lane-dot w-2 h-2 rounded-full ${col.dot}`} />
                <span className={`lane-label text-[11px] font-mono uppercase tracking-[0.2em] ${col.headerClass}`}>
                  {col.label}
                </span>
              </div>
              <span className={`lane-count px-2 py-0.5 rounded-full text-[11px] font-mono ${col.badgeClass}`}>
                {totals[col.status]}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-3.5" data-testid="swimlane-rows">
          {consignments.map((c) => (
            <ConsignmentRow
              key={c.id}
              consignment={c}
              collapsed={collapsedIds.has(c.id)}
              onToggleCollapse={() => onToggleCollapse(c.id)}
              onStep={onStep}
              onOpenDrawer={onOpenDrawer}
              onArchive={onArchive}
              drag={drag}
              onCardDragStart={onCardDragStart}
              onCardDragEnd={onCardDragEnd}
              onZoneDragOver={onZoneDragOver}
              onZoneDragLeave={onZoneDragLeave}
              onZoneDrop={onZoneDrop}
              overZone={overZone}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
