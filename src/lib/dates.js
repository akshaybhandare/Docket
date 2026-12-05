function parseDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayIso(base = new Date()) {
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function diffDays(targetIso, baseIso = todayIso()) {
  const msPerDay = 1000 * 60 * 60 * 24
  return Math.round((parseDate(targetIso) - parseDate(baseIso)) / msPerDay)
}

export function formatShortDate(iso) {
  return parseDate(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
}

export function getCountdownMeta(iso, baseIso = todayIso()) {
  const days = diffDays(iso, baseIso)
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: 'crimson', days }
  if (days === 0) return { label: 'Due today', tone: 'crimson', days }
  if (days === 1) return { label: 'Due tomorrow', tone: 'terracotta', days }
  if (days <= 2) return { label: `${days}d left`, tone: 'terracotta', days }
  return { label: `${days}d left`, tone: 'stone', days }
}
