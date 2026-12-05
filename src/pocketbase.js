import PocketBase from 'pocketbase'

const baseUrl = import.meta.env.VITE_POCKETBASE_URL
export const pb = baseUrl ? new PocketBase(baseUrl) : null

export const canUsePocketBase = () => Boolean(pb)
