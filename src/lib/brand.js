const STORAGE_KEY = 'missfits.brandName'
export const DEFAULT_BRAND = 'MISSFITS BOUTIQUE'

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
