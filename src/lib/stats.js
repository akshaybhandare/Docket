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

function createdValue(consignment) {
  return String(consignment?.created ?? '')
}

export function sortNewest(consignments) {
  return [...consignments].sort((a, b) => {
    const ac = createdValue(a)
    const bc = createdValue(b)
    if (ac !== bc) return ac < bc ? 1 : -1
    return String(a.id).localeCompare(String(b.id))
  })
}

export function sortDueDate(consignments, filter = 'all', baseIso = todayIso()) {
  return [...consignments].sort((a, b) => {
    if (filter === 'all') {
      const sa = getConsignmentStats(a, baseIso)
      const sb = getConsignmentStats(b, baseIso)
      if (sa.isReady !== sb.isReady) return sa.isReady ? 1 : -1
    }
    return diffDays(a.deadline, baseIso) - diffDays(b.deadline, baseIso)
  })
}

export function sortCustomer(consignments) {
  return [...consignments].sort((a, b) => {
    const an = String(a.customer ?? '').toLowerCase()
    const bn = String(b.customer ?? '').toLowerCase()
    if (an !== bn) return an < bn ? -1 : 1
    const ac = createdValue(a)
    const bc = createdValue(b)
    if (ac !== bc) return ac < bc ? 1 : -1
    return String(a.id).localeCompare(String(b.id))
  })
}

export function filterAndSort(consignments, filter, baseIso = todayIso(), sortMode = 'newest') {
  const active = consignments.filter((c) => !c.archived)

  const filtered = active.filter((c) => {
    const stats = getConsignmentStats(c, baseIso)
    if (filter === 'due_soon') return stats.isDueSoon || stats.isOverdue
    if (filter === 'overdue') return stats.isOverdue
    if (filter === 'ready') return stats.isReady
    return true
  })

  if (sortMode === 'due-date') return sortDueDate(filtered, filter, baseIso)
  if (sortMode === 'customer') return sortCustomer(filtered)
  return sortNewest(filtered)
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
