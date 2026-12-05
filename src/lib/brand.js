// New product key (Docket). Deliberately NOT migrated from the old
// 'missfits.brandName' key: a fresh default is the point of the rename, so a
// stored old wordmark is ignored and the brand starts as DOCKET.
const STORAGE_KEY = 'docket.brandName'
export const DEFAULT_BRAND = 'DOCKET'

export function loadBrand() {
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_BRAND
  } catch {
    return DEFAULT_BRAND
  }
}

export function saveBrand(name) {
  try {
    localStorage.setItem(STORAGE_KEY, name)
  } catch {
    // storage unavailable — keep session value only
  }
}
