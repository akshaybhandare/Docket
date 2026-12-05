// R2 Search — pure matching, grouping, highlight, and deep-link helpers.
//
// Matching is client-side substring matching over already-loaded data:
// - case-insensitive, whitespace-normalized
// - multi-token queries are AND (every token must match somewhere in the item)
// - phone matching reuses the customer normalization (digits)
//
// `searchAll` returns each group with `items` capped at 8 (for the palette's
// first paint), `allItems` (the uncapped deterministic list used by "Show all
// N"), and `total` (the uncapped count).

import { normalizePhone } from './customers'

export const GROUP_CAP = 8

export const GROUP_LABELS = {
  customers: 'Customers',
  consignments: 'Consignments',
  garments: 'Garments',
}

export function normalizeForSearch(text) {
  return String(text == null ? '' : text)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function tokensOf(query) {
  const normalized = normalizeForSearch(query)
  return normalized ? normalized.split(' ') : []
}

// Build a normalized haystack plus a map from each normalized char back to the
// original string index, so highlight ranges apply to the original text even
// when whitespace runs collapse.
function searchable(text) {
  const source = String(text == null ? '' : text)
  const lower = source.toLowerCase()
  let normalized = ''
  const map = []
  let previousWasSpace = false

  for (let index = 0; index < lower.length; index += 1) {
    const char = lower[index]
    if (/\s/.test(char)) {
      if (!previousWasSpace && normalized.length > 0) {
        normalized += ' '
        map.push(index)
        previousWasSpace = true
      }
    } else {
      normalized += char
      map.push(index)
      previousWasSpace = false
    }
  }

  // Drop a trailing collapsed space (and its mapping) to keep ranges tight.
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1)
    map.pop()
  }

  return { text: normalized, map, length: source.length }
}

function mapRange(map, originalLength, start, end) {
  if (end <= start) return { start: map[start] ?? 0, end: map[start] ?? 0 }
  return {
    start: map[start] ?? 0,
    end: (map[end - 1] ?? originalLength - 1) + 1,
  }
}

function findOccurrences(haystack, needle) {
  const ranges = []
  if (!needle) return ranges
  let from = 0
  while (from <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, from)
    if (index === -1) break
    ranges.push({ start: index, end: index + needle.length })
    from = index + needle.length
  }
  return ranges
}

function mergeRanges(ranges) {
  const sorted = ranges
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start || b.end - a.end)

  const merged = []
  for (const range of sorted) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end)
    } else {
      merged.push({ ...range })
    }
  }
  return merged
}

function digitSearchable(text) {
  const source = String(text == null ? '' : text)
  // Reuse the customer phone normalization (digits only) for searching.
  const normalized = normalizePhone(source)
  const map = []
  for (let index = 0; index < source.length; index += 1) {
    if (/\d/.test(source[index])) map.push(index)
  }
  return { text: normalized, map, length: source.length }
}

function fieldVariants(field) {
  const variants = [searchable(field.value)]
  if (field.digits) variants.push(digitSearchable(field.value))
  return variants
}

function rangesForToken(field, token) {
  const variants = fieldVariants(field)
  const digitToken = token.replace(/\D/g, '')
  const ranges = []

  for (const variant of variants) {
    const needle = variant === variants[1] ? digitToken : token
    if (!needle) continue
    for (const found of findOccurrences(variant.text, needle)) {
      ranges.push(mapRange(variant.map, variant.length, found.start, found.end))
    }
  }

  return ranges
}

function rangesForField(field, tokens) {
  const ranges = []
  for (const token of tokens) {
    ranges.push(...rangesForToken(field, token))
  }
  return mergeRanges(ranges)
}

// Every token must appear in at least one field. Returns per-field ranges, or
// null when the item does not match.
function matchFields(fields, tokens) {
  if (tokens.length === 0) return {}

  const ranges = {}
  for (const field of fields) ranges[field.key] = []

  for (const token of tokens) {
    let found = false
    for (const field of fields) {
      const fieldRanges = rangesForToken(field, token)
      if (fieldRanges.length > 0) {
        found = true
        ranges[field.key].push(...fieldRanges)
      }
    }
    if (!found) return null
  }

  for (const key of Object.keys(ranges)) ranges[key] = mergeRanges(ranges[key])
  return ranges
}

function highlightField(text, query, options = {}) {
  const tokens = tokensOf(query)
  if (tokens.length === 0) return []
  return rangesForField({ value: text, digits: Boolean(options.digits) }, tokens)
}

export function matchTokens(text, query) {
  const tokens = tokensOf(query)
  if (tokens.length === 0) return { ranges: [] }
  if (!tokens.every((token) => rangesForToken({ value: text }, token).length > 0)) return null
  return { ranges: rangesForField({ value: text }, tokens) }
}

function timestamp(...values) {
  for (const value of values) {
    if (!value) continue
    const parsed = Date.parse(value)
    if (!Number.isNaN(parsed)) return parsed
  }
  return 0
}

function recencyOf(entity) {
  return timestamp(entity?.updated, entity?.created, entity?.archivedAt, entity?.archived_at)
}

function compareItems(a, b) {
  const archived = (a.archived ? 1 : 0) - (b.archived ? 1 : 0)
  if (archived !== 0) return archived
  if (b.recency !== a.recency) return b.recency - a.recency
  return String(a.id).localeCompare(String(b.id))
}

function isArchived(entity) {
  return Boolean(entity?.archived || entity?.archivedAt || entity?.archived_at)
}

function buildGroup(id, items) {
  const sorted = [...items].sort(compareItems)
  return {
    id,
    label: GROUP_LABELS[id],
    items: sorted.slice(0, GROUP_CAP),
    allItems: sorted,
    total: sorted.length,
  }
}

function dedupeConsignments(consignments) {
  const map = new Map()
  for (const consignment of Array.isArray(consignments) ? consignments : []) {
    if (consignment?.id != null && !map.has(consignment.id)) map.set(consignment.id, consignment)
  }
  return [...map.values()]
}

function relatedConsignments(customer, consignments) {
  const nameKey = normalizeForSearch(customer?.name)
  const customerId = customer?.id
  return consignments.filter((consignment) => {
    if (customerId && consignment.customerRecord === customerId) return true
    return nameKey && normalizeForSearch(consignment.customer) === nameKey
  })
}

function customerTarget(item) {
  const customer = {
    id: item.customerId ?? item.id,
    name: item.customerName ?? item.primary ?? '',
    phone: item.customerPhone ?? '',
  }

  if (item.consignmentId) {
    return {
      kind: item.archived ? 'archive-detail' : 'consignment',
      consignmentId: item.consignmentId,
      customer,
    }
  }

  return { kind: 'create-customer', customer }
}

export function resolveTarget(item = {}) {
  if (item.groupId === 'garments' || (item.orderId && !item.customerId)) {
    return {
      kind: 'garment',
      consignmentId: item.consignmentId,
      orderId: item.orderId,
    }
  }

  if (item.groupId === 'customers' || item.customerId) {
    return customerTarget(item)
  }

  return {
    kind: item.archived ? 'archive-detail' : 'consignment',
    consignmentId: item.consignmentId ?? item.id,
  }
}

// T3 — archive results are searched over loaded pages only. If a deep-link
// target is not on a loaded page, resolve it by id on demand instead of
// fetching every archived page.
export async function resolveArchivedConsignment(consignmentId, loaded = [], fetchById) {
  if (!consignmentId) return null
  const rows = Array.isArray(loaded) ? loaded : []
  const hit = rows.find((consignment) => consignment?.id === consignmentId)
  if (hit) return hit
  if (typeof fetchById !== 'function') return null
  return fetchById(consignmentId)
}

function extractPhotoCaptions(order) {
  const captions = []
  const add = (value) => {
    if (typeof value === 'string' && value.trim()) captions.push(value)
    else if (value && typeof value === 'object' && typeof value.caption === 'string' && value.caption.trim()) {
      captions.push(value.caption)
    }
  }
  const addCollection = (collection) => {
    if (Array.isArray(collection)) collection.forEach(add)
    else if (collection && typeof collection === 'object') Object.values(collection).forEach(add)
  }

  addCollection(order?.photoCaptions)
  addCollection(order?.photoMeta)
  return [...new Set(captions)]
}

function buildCustomers(customers, consignments, query, tokens) {
  return customers
    .map((customer) => {
      const fields = [
        { key: 'name', value: customer.name },
        { key: 'phone', value: customer.phone, digits: true },
      ]
      const ranges = matchFields(fields, tokens)
      if (!ranges) return null

      const related = relatedConsignments(customer, consignments).sort((a, b) => {
        const archived = (isArchived(a) ? 1 : 0) - (isArchived(b) ? 1 : 0)
        if (archived !== 0) return archived
        return recencyOf(b) - recencyOf(a)
      })
      const latest = related[0]

      const item = {
        id: customer.id,
        groupId: 'customers',
        primary: customer.name || customer.phone || 'Customer',
        secondary: customer.phone || '',
        customerId: customer.id,
        customerName: customer.name || '',
        customerPhone: customer.phone || '',
        consignmentId: latest?.id,
        archived: latest ? isArchived(latest) || undefined : undefined,
        highlight: {
          primary: ranges.name ?? [],
          secondary: ranges.phone ?? [],
        },
        recency: recencyOf(customer),
      }
      item.target = customerTarget(item)
      return item
    })
    .filter(Boolean)
}

function buildConsignments(consignments, query, tokens) {
  return consignments
    .map((consignment) => {
      const archived = isArchived(consignment)
      const fields = [
        { key: 'code', value: `#${consignment.id}` },
        { key: 'customer', value: consignment.customer },
        { key: 'profileText', value: consignment.profileText },
        { key: 'consignmentText', value: consignment.consignmentText },
      ]
      const ranges = matchFields(fields, tokens)
      if (!ranges) return null

      const freeText = tokens.length
        ? ranges.profileText?.length
          ? { text: consignment.profileText, ranges: ranges.profileText }
          : ranges.consignmentText?.length
            ? { text: consignment.consignmentText, ranges: ranges.consignmentText }
            : null
        : null

      const primary = consignment.customer || `#${consignment.id}`
      const secondary = freeText?.text || `#${consignment.id}`

      const item = {
        id: consignment.id,
        groupId: 'consignments',
        primary,
        secondary,
        consignmentId: consignment.id,
        archived: archived || undefined,
        archivedAt: consignment.archivedAt ?? consignment.archived_at ?? null,
        highlight: {
          primary: ranges.customer?.length ? ranges.customer : highlightField(primary, query),
          secondary: freeText?.ranges ?? ranges.code ?? [],
        },
        recency: recencyOf(consignment),
      }
      item.target = resolveTarget(item)
      return item
    })
    .filter(Boolean)
}

function buildGarments(consignments, query, tokens) {
  const items = []

  for (const consignment of consignments) {
    const archived = isArchived(consignment)
    for (const order of Array.isArray(consignment.orders) ? consignment.orders : []) {
      const captions = extractPhotoCaptions(order)
      const fields = [
        { key: 'title', value: order.title },
        { key: 'note', value: order.note },
        ...captions.map((caption, index) => ({ key: `caption-${index}`, value: caption })),
      ]
      const ranges = matchFields(fields, tokens)
      if (!ranges) continue

      const captionIndex = captions.findIndex((_, index) => ranges[`caption-${index}`]?.length)
      const matchedCaption = captionIndex >= 0 ? captions[captionIndex] : null
      const noteMatched = ranges.note?.length > 0

      let secondary = order.note || `#${consignment.id}`
      let secondaryRanges = ranges.note ?? []
      if (tokens.length && matchedCaption) {
        secondary = matchedCaption
        secondaryRanges = ranges[`caption-${captionIndex}`]
      } else if (tokens.length && noteMatched) {
        secondary = order.note
        secondaryRanges = ranges.note
      }

      const label = order.title || 'Untitled garment'
      const item = {
        id: order.id,
        groupId: 'garments',
        primary: label,
        secondary,
        orderId: order.id,
        consignmentId: consignment.id,
        label,
        archived: archived || undefined,
        highlight: {
          primary: ranges.title ?? highlightField(label, query),
          secondary: secondaryRanges,
        },
        recency: timestamp(
          order.updated,
          order.created,
          consignment.updated,
          consignment.created,
          order.archivedAt,
          consignment.archivedAt
        ),
      }
      item.target = resolveTarget(item)
      items.push(item)
    }
  }

  return items
}

export function searchAll({ customers = [], consignments = [], query = '', archivedIncluded = true } = {}) {
  const tokens = tokensOf(query)
  const allConsignments = dedupeConsignments(consignments)
  const visibleConsignments = archivedIncluded === false ? allConsignments.filter((c) => !isArchived(c)) : allConsignments

  const customerGroup = buildGroup('customers', buildCustomers(customers, allConsignments, query, tokens))
  const consignmentGroup = buildGroup('consignments', buildConsignments(visibleConsignments, query, tokens))
  const garmentGroup = buildGroup('garments', buildGarments(visibleConsignments, query, tokens))

  return {
    groups: [customerGroup, consignmentGroup, garmentGroup],
    total: customerGroup.total + consignmentGroup.total + garmentGroup.total,
  }
}
