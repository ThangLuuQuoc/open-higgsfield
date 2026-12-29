export const SHARE_EXPIRIES = [
  { id: "24h", label: "24 hours", ms: 24 * 60 * 60 * 1000 },
  { id: "7d", label: "7 days", ms: 7 * 24 * 60 * 60 * 1000 },
  { id: "30d", label: "30 days", ms: 30 * 24 * 60 * 60 * 1000 },
] as const

export type ShareExpiry = (typeof SHARE_EXPIRIES)[number]["id"]

export const DEFAULT_SHARE_EXPIRY: ShareExpiry = "7d"

export function expiryMs(id: unknown): number | null {
  const found = SHARE_EXPIRIES.find((option) => option.id === id)
  return found ? found.ms : null
}

export type ShareLinkItem = {
  id: string
  token: string
  url: string
  expiresAt: string
  createdAt: string
}
