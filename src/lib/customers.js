export function normalizePhone(phone) {
  return String(phone == null ? '' : phone).replace(/\D/g, '')
}

export function normalizeName(name) {
  return String(name == null ? '' : name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function keysFor({ name, phone } = {}) {
  return {
    nameKey: normalizeName(name),
    phoneKey: normalizePhone(phone),
  }
}

function customerPhoneKey(customer) {
  const stored = customer?.phoneKey
  return normalizePhone(stored == null || stored === '' ? customer?.phone : stored)
}

function customerNameKey(customer) {
  const stored = customer?.nameKey
  return normalizeName(stored == null || stored === '' ? customer?.name : stored)
}

export function matchCustomer(customers = [], { name = '', phone = '' } = {}) {
  const list = Array.isArray(customers) ? customers : []
  const phoneKey = normalizePhone(phone)
  const nameKey = normalizeName(name)

  if (phoneKey) {
    const matches = list.filter((customer) => customerPhoneKey(customer) === phoneKey)
    if (matches.length === 1) return { status: 'phone', customer: matches[0], matches }
    if (matches.length > 1) return { status: 'ambiguous', customer: undefined, matches }
  }

  if (nameKey) {
    const matches = list.filter((customer) => customerNameKey(customer) === nameKey)
    if (matches.length === 1) return { status: 'name', customer: matches[0], matches }
    if (matches.length > 1) return { status: 'ambiguous', customer: undefined, matches }
  }

  return { status: 'none', customer: undefined, matches: [] }
}

export function snapshotProfile(customer) {
  return customer?.profileText ?? ''
}
