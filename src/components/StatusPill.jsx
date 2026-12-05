const styles = {
  YET_TO_START: 'badge-neutral bg-slateMuted/15 border-slateMuted/30 text-slateMuted',
  IN_PROGRESS: 'badge-due bg-terracotta/15 border-terracotta/30 text-terracotta',
  FINISHED: 'badge-ready bg-sage/15 border-sage/30 text-sage',
}

const labels = {
  YET_TO_START: 'Queued',
  IN_PROGRESS: 'In progress',
  FINISHED: 'Finished',
}

export function StatusPill({ status }) {
  return (
    <span
      className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono uppercase tracking-wider ${styles[status] ?? styles.YET_TO_START}`}
      data-testid={`status-${status}`}
    >
      {labels[status] ?? status}
    </span>
  )
}
