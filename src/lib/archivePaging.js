// R2 Perf T3 — archive paging helpers.
//
// The archive is fetched one PocketBase page at a time (50 rows by default).
// These helpers keep the paging math pure and shared by the API layer, the
// fixtures path, and the Archive screen so every caller agrees on the shape:
// `{ items, total, page, perPage }`.

export const ARCHIVE_PAGE_SIZE = 50

function positiveInt(value, fallback) {
  const number = Math.floor(Number(value))
  return Number.isFinite(number) && number > 0 ? number : fallback
}

export function paginateArchiveList(items, { page = 1, perPage = ARCHIVE_PAGE_SIZE } = {}) {
  const rows = Array.isArray(items) ? items : []
  const safePage = positiveInt(page, 1)
  const safePerPage = positiveInt(perPage, ARCHIVE_PAGE_SIZE)
  const start = (safePage - 1) * safePerPage

  return {
    items: rows.slice(start, start + safePerPage),
    total: rows.length,
    page: safePage,
    perPage: safePerPage,
  }
}

// Accept both the new paged shape and the old plain-array loader so callers
// and tests from before T3 keep working while production only ever pages.
export function normalizeArchivePage(result, { page = 1, perPage = ARCHIVE_PAGE_SIZE } = {}) {
  const safePage = positiveInt(page, 1)
  const safePerPage = positiveInt(perPage, ARCHIVE_PAGE_SIZE)

  if (Array.isArray(result)) {
    return { items: result, total: result.length, page: safePage, perPage: safePerPage }
  }

  const items = Array.isArray(result?.items) ? result.items : []
  return {
    items,
    total: typeof result?.total === 'number' ? result.total : items.length,
    page: positiveInt(result?.page ?? safePage, safePage),
    perPage: positiveInt(result?.perPage ?? safePerPage, safePerPage),
  }
}

export function appendUniqueRows(existing, incoming) {
  const rows = Array.isArray(existing) ? [...existing] : []
  const seen = new Set(rows.map((row) => row?.id).filter(Boolean))

  for (const row of Array.isArray(incoming) ? incoming : []) {
    if (!row?.id || seen.has(row.id)) continue
    seen.add(row.id)
    rows.push(row)
  }

  return rows
}

// R2 search extension: the next page to fetch when the palette has no archived
// match yet. Returns null once every archive row is loaded (or when the total
// is unknown/empty) so an interaction can never fetch past the archive end.
export function nextArchivePage(
  loadedCount,
  total,
  perPage = ARCHIVE_PAGE_SIZE
) {
  const loaded = Math.max(0, Math.floor(Number(loadedCount) || 0))
  const count = Math.floor(Number(total))
  const size = positiveInt(perPage, ARCHIVE_PAGE_SIZE)

  if (!Number.isFinite(count) || count <= 0 || loaded >= count) return null
  if (loaded <= 0) return 1
  return Math.floor((loaded - 1) / size) + 2
}

// Apply a scoped realtime consignment event to the Archive screen's loaded
// page state. Rows carry their orders from the archive fetch, so an update
// event (summary only) must preserve them.
export function applyArchiveRealtime(state, event) {
  const rows = Array.isArray(state?.rows) ? state.rows : []
  const total = typeof state?.total === 'number' ? state.total : rows.length
  const action = event?.action
  const consignment = event?.consignment
  const id = consignment?.id
  if (!id) return { rows, total }

  const existing = rows.find((row) => row.id === id)

  if (action === 'delete') {
    if (!existing) return { rows, total }
    return { rows: rows.filter((row) => row.id !== id), total: Math.max(0, total - 1) }
  }

  if (action !== 'create' && action !== 'update') return { rows, total }

  if (!consignment.archived) {
    if (!existing) return { rows, total }
    return { rows: rows.filter((row) => row.id !== id), total: Math.max(0, total - 1) }
  }

  if (existing) {
    return {
      rows: rows.map((row) =>
        row.id === id
          ? {
              ...row,
              ...consignment,
              orders: row.orders?.length ? row.orders : consignment.orders ?? [],
            }
          : row
      ),
      total,
    }
  }

  // A create is a brand-new archived record; an update for an unseen id was
  // already included in the server total, so only creates bump it.
  return {
    rows: [consignment, ...rows],
    total: action === 'create' ? total + 1 : total,
  }
}
