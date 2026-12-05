// Pure lifecycle guards/helpers for the manual Archive flow.
// No timers, no background archiving — callers decide when to act.

export function canArchive({ isReady, archived } = {}) {
  return Boolean(isReady) && !archived
}

export function nextReadyAt({ isReady, total } = {}, currentReadyAt, nowIso) {
  const ready = Boolean(isReady) && Number(total ?? 0) > 0
  if (!ready) return null
  return currentReadyAt || nowIso
}

export function archivePatch(nowIso) {
  return { archived: true, archived_at: nowIso }
}

export function restorePatch() {
  return { archived: false, archived_at: null }
}
