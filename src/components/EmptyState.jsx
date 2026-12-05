export function EmptyState({ mode, onCreate, onResetFilter }) {
  if (mode === 'no-data') {
    return (
      <div className="py-20 text-center rounded-2xl bg-charcoal/60 border hairline" data-testid="empty-no-data">
        <p className="font-editorial text-2xl italic text-ivory/80 m-0">
          The board is waiting for its first piece
        </p>
        <p className="mt-1.5 text-xs text-stone m-0">
          Create a consignment to start tracking garments through the workshop.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="btn-primary mt-4 px-4 py-2 rounded-xl bg-ivory text-obsidian text-xs font-semibold hover:bg-ivory/90 transition-colors shadow-lg shadow-black/30 border-0"
        >
          New Consignment
        </button>
      </div>
    )
  }

  return (
    <div className="py-20 text-center rounded-2xl bg-charcoal/60 border hairline" data-testid="empty-filtered">
      <p className="font-editorial text-2xl italic text-ivory/80 m-0">No consignments match this filter</p>
      <p className="mt-1.5 text-xs text-stone m-0">
        Switch filters or create a new bespoke consignment to begin tracking.
      </p>
      <button
        type="button"
        onClick={onResetFilter}
        className="mt-4 px-4 py-2 rounded-xl bg-elevated border hairline text-xs font-medium text-ivory hover:border-ivory/25 transition-colors"
      >
        Show All Consignments
      </button>
    </div>
  )
}
