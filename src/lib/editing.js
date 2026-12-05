// Pure editing helpers for the R1 in-place editor.
// No PocketBase, no React — validation and position math only.

const CUSTOMER_REQUIRED = 'Customer name is required.'
const DEADLINE_REQUIRED = 'Consignment deadline is required.'
const ORDER_TITLE_REQUIRED = 'At least one garment title is required.'

function hasText(value) {
  return String(value == null ? '' : value).trim().length > 0
}

// Returns the first missing-field error (customer → batch deadline → ≥1
// garment title) or null when the edit is valid. Blank garment rows are
// ignored as long as at least one title is filled in.
export function validateEdit({ customer, batchDeadline, orders } = {}) {
  if (!hasText(customer)) return CUSTOMER_REQUIRED
  if (!hasText(batchDeadline)) return DEADLINE_REQUIRED
  const titles = Array.isArray(orders) ? orders : []
  if (!titles.some((order) => hasText(order?.title))) return ORDER_TITLE_REQUIRED
  return null
}

// Rewrites positions to gap-free 0..n-1 in the array's current order.
export function assignPositions(orders = []) {
  const list = Array.isArray(orders) ? orders : []
  return list.map((order, position) => ({ ...order, position }))
}

// Moves one order up/down, then reassigns gap-free positions. Unknown ids and
// edge moves are no-ops (but still return a gap-free copy).
export function moveOrder(orders = [], id, direction) {
  const list = Array.isArray(orders) ? [...orders] : []
  const index = list.findIndex((order) => order?.id === id)
  if (index < 0) return assignPositions(list)

  const target = direction === 'up' ? index - 1 : index + 1
  if (target < 0 || target >= list.length) return assignPositions(list)

  ;[list[index], list[target]] = [list[target], list[index]]
  return assignPositions(list)
}

// Maps an ordered id list to unique, gap-free positions. Duplicate/empty ids
// are dropped so the persisted mapping can never collide.
export function reorderedPositions(orderedIds = []) {
  const list = Array.isArray(orderedIds) ? orderedIds : []
  const seen = new Set()
  const result = []
  for (const id of list) {
    if (id == null || id === '' || seen.has(id)) continue
    seen.add(id)
    result.push({ id, position: result.length })
  }
  return result
}

// Detach semantics: clear the relation only — never delete the order.
export function detachOrderPatch() {
  return { consignment: null }
}
