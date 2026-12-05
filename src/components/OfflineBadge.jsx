import { useEffect, useState } from 'react'
import { createOfflineTracker } from '../lib/pwa'

function initiallyOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export function OfflineBadge() {
  const [offline, setOffline] = useState(initiallyOffline)

  useEffect(() => createOfflineTracker({ onChange: (online) => setOffline(!online) }), [])

  if (!offline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-badge"
      className="fixed inset-x-0 top-0 z-40 flex items-center justify-center gap-2 border-b border-bandWarn/40 bg-carbon px-4 py-2 text-[11px] font-mono uppercase tracking-[0.18em] text-bandText"
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-bandWarn" aria-hidden="true" />
      Offline — showing last loaded data
    </div>
  )
}
