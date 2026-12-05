const kpis = [
  { key: 'activeCount', label: 'Active Consignments', accent: 'text-ivory', dot: 'bg-ivory/50' },
  { key: 'inProgressPieces', label: 'Pieces In Progress', accent: 'text-terracotta', dot: 'bg-terracotta' },
  { key: 'due48hPieces', label: 'Due Within 48h', accent: 'text-stone', dot: 'bg-stone/50' },
  { key: 'readyConsignments', label: 'Ready for Pickup', accent: 'text-sage', dot: 'bg-sage' },
]

export function KpiStrip({ summary }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:gap-3" data-testid="kpi-strip">
      {kpis.map((k) => {
        const value = summary[k.key]
        const urgent = k.key === 'due48hPieces' && value > 0
        const accent = urgent ? 'text-crimson' : k.accent
        const dot = urgent ? 'bg-crimson' : k.dot
        return (
          <div
            key={k.key}
            className="px-3.5 py-2.5 rounded-xl bg-charcoal/90 border hairline flex flex-col justify-between min-w-[132px]"
          >
            <div className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-stone truncate">
                {k.label}
              </span>
            </div>
            <div className={`mt-1 font-mono text-xl font-semibold ${accent} tabular-nums`}>{value}</div>
          </div>
        )
      })}
    </div>
  )
}
