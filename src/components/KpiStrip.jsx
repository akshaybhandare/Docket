export function KpiStrip({ summary }) {
  const { activeCount, inProgressPieces, due48hPieces, readyConsignments } = summary

  return (
    <section className="kpi-section">
      <div className="kpi-head" aria-hidden="true">
        <span className="kpi-head-title">Atelier ledger</span>
        <span className="kpi-head-meta">
          <span className="kpi-live-dot" />
          Live summary
        </span>
      </div>

      <div className="kpi-strip" data-testid="kpi-strip">
        <div className="kpi-hero kpi-cell" data-kpi="activeCount">
          <div className="kpi-meta">
            <span className="kpi-index">01</span>
            <span className="kpi-label">Active Consignments</span>
          </div>
          <span className="kpi-value kpi-hero-value tabular-nums">{activeCount}</span>
          <div className="kpi-hero-foot">
            <span className="kpi-hero-rule" aria-hidden="true" />
            <span className="kpi-hero-note">Batches on the bench</span>
          </div>
        </div>

        <div className="kpi-readouts">
          <div className="kpi-row kpi-cell" data-kpi="inProgressPieces">
            <span className="kpi-index">02</span>
            <span className="kpi-label kpi-row-label">Pieces in progress</span>
            <span className="kpi-row-rule" aria-hidden="true" />
            <span className="kpi-value tabular-nums">{inProgressPieces}</span>
            <span className="kpi-unit">pieces</span>
          </div>

          <div className="kpi-row kpi-row-warn kpi-cell" data-kpi="due48hPieces">
            <span className="kpi-index">03</span>
            <span className="kpi-label kpi-row-label">Due within 48h</span>
            <span className="kpi-row-rule" aria-hidden="true" />
            <span className="kpi-value tabular-nums">{due48hPieces}</span>
            <span className="kpi-unit">pieces</span>
          </div>

          <div className="kpi-row kpi-row-ready kpi-cell" data-kpi="readyConsignments">
            <span className="kpi-index">04</span>
            <span className="kpi-label kpi-row-label">Ready for pickup</span>
            <span className="kpi-row-rule" aria-hidden="true" />
            <span className="kpi-value tabular-nums">{readyConsignments}</span>
            <span className="kpi-unit">batches</span>
          </div>
        </div>
      </div>
    </section>
  )
}
