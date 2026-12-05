export const STATUSES = ['YET_TO_START', 'IN_PROGRESS', 'FINISHED']

export function isValidStatus(status) {
  return STATUSES.includes(status)
}

export function stepStatus(status, delta) {
  const next = STATUSES.indexOf(status) + delta
  if (next < 0 || next >= STATUSES.length) return null
  return STATUSES[next]
}
