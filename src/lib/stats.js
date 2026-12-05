import { diffDays, todayIso } from './dates'

export function getConsignmentStats(consignment, baseIso = todayIso()) {
  const orders = consignment.orders ?? []
  const total = orders.length
  const finished = orders.filter((o) => o.status === 'FINISHED').length
  const inProgress = orders.filter((o) => o.status === 'IN_PROGRESS').length
  const yetToStart = total - finished - inProgress
  const isReady = total > 0 && finished === total
  const days = diffDays(consignment.deadline, baseIso)
  const isOverdue =
    !isReady &&
    (days < 0 ||
      orders.some(
        (o) => o.status !== 'FINISHED' && diffDays(o.deadline || consignment.deadline, baseIso) < 0
      ))
  const isDueSoon =
    !isReady &&
    !isOverdue &&
    (days <= 2 ||
      orders.some(
        (o) =>
          o.status !== 'FINISHED' && diffDays(o.deadline || consignment.deadline, baseIso) <= 2
      ))

  return { total, finished, inProgress, yetToStart, isReady, isOverdue, isDueSoon, days }
}

export function filterAndSort(consignments, filter, baseIso = todayIso()) {
  const active = consignments.filter((c) => !c.archived)

  const filtered = active.filter((c) => {
    const stats = getConsignmentStats(c, baseIso)
    if (filter === 'due_soon') return stats.isDueSoon || stats.isOverdue
    if (filter === 'overdue') return stats.isOverdue
    if (filter === 'ready') return stats.isReady
    return true
  })

  return filtered.sort((a, b) => {
    if (filter === 'all') {
      const sa = getConsignmentStats(a, baseIso)
      const sb = getConsignmentStats(b, baseIso)
      if (sa.isReady !== sb.isReady) return sa.isReady ? 1 : -1
    }
    return diffDays(a.deadline, baseIso) - diffDays(b.deadline, baseIso)
  })
}

export function getKpiSummary(consignments, baseIso = todayIso()) {
  const active = consignments.filter((c) => !c.archived)
  let inProgressPieces = 0
  let due48hPieces = 0
  let readyConsignments = 0

  active.forEach((c) => {
    if (getConsignmentStats(c, baseIso).isReady) readyConsignments++
    c.orders.forEach((o) => {
      if (o.status === 'IN_PROGRESS') inProgressPieces++
      if (o.status !== 'FINISHED' && diffDays(o.deadline || c.deadline, baseIso) <= 2) {
        due48hPieces++
      }
    })
  })

  return { activeCount: active.length, inProgressPieces, due48hPieces, readyConsignments }
}
