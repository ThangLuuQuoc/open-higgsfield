import { createRemoteJWKSet, jwtVerify } from "jose"
import { cookies } from "next/headers"

import {
  AUTH_APP_KEY,
  AUTH_URL,
  ORG_COOKIE,
  type Permission,
} from "@/lib/auth/config"

/** The platform's session cookie, over https and over http. */
const SESSION_COOKIES = [
  "__Secure-better-auth.session_token",
  "better-auth.session_token",
]

export type Session = {
  userId: string
  /** The active organization, or null when it is not one of this app's. */
  orgId: string | null
  /** What the member's role allows there, as `resource:action`. */
  permissions: string[]
  isSuperAdmin: boolean
}

type CookieStore = { get(name: string): { value: string } | undefined }

/** The platform's public keys, fetched on first use and kept. */
const jwks = createRemoteJWKSet(new URL(`${AUTH_URL}/api/auth/jwks`))

/**
 * How long a member's token is reused. Opening the library asks for a hundred
 * files at once; this makes that one call to the platform. It is also how long
 * someone who was signed out or removed can still get in.
 */
const REUSE_MS = 30 * 1000
const MAX_REUSED = 5_000
const reused = new Map<string, { session: Session; until: number }>()

/** The platform's session cookie alone: no other cookie of ours goes there. */
export function sessionCookie(store: CookieStore) {
  return SESSION_COOKIES.flatMap((name) => {
    const value = store.get(name)?.value
    return value ? [`${name}=${encodeURIComponent(value)}`] : []
  }).join("; ")
}

/** Trades the session cookie for a token, which names the organization. */
async function fetchSession(cookie: string): Promise<Session | null> {
  const response = await fetch(`${AUTH_URL}/api/auth/token`, {
    headers: { cookie },
    cache: "no-store",
  })
  if (response.status === 401) return null
  if (!response.ok) {
    throw new Error(`The auth platform answered ${response.status}.`)
  }

  const { token } = (await response.json()) as { token: string }
  const { payload } = await jwtVerify(token, jwks, { issuer: AUTH_URL })

  // One session serves every app of the platform, so the active organization
  // may be another app's. That still says who this is, but gives no access.
  const ours =
    payload.app === AUTH_APP_KEY &&
    [payload.aud].flat().includes(AUTH_APP_KEY) &&
    typeof payload.org_id === "string"

  return {
    userId: payload.sub!,
    orgId: ours ? (payload.org_id as string) : null,
    permissions: ours ? (payload.permissions as string[]) : [],
    isSuperAdmin: payload.role === "super-admin",
  }
}

/** Who is making the request, or null for a visitor. */
export async function readSession(store: CookieStore) {
  const cookie = sessionCookie(store)
  if (!cookie) return null

  // The browser changes the second part when it switches organization, so the
  // token of the previous one is not reused.
  const key = `${cookie}|${store.get(ORG_COOKIE)?.value ?? ""}`
  const now = Date.now()
  const known = reused.get(key)
  if (known && known.until > now) return known.session

  const session = await fetchSession(cookie)
  // Without an organization the next request may well have one: ask again.
  if (session?.orgId) {
    for (const [old, { until }] of reused) {
      if (until <= now || reused.size >= MAX_REUSED) reused.delete(old)
    }
    reused.set(key, { session, until: now + REUSE_MS })
  }
  return session
}

type Refused = { error: Response }
type Allowed<T> = T & { error?: undefined }

const refuse = (status: number, error: string): Refused => ({
  error: Response.json({ error }, { status }),
})

async function requireSession(): Promise<Refused | Allowed<Session>> {
  // Outside the try: while prerendering this rejects, and Next has to see it.
  const store = await cookies()
  let session
  try {
    session = await readSession(store)
  } catch (error) {
    console.error("Could not check the session", error)
    return refuse(503, "Sign-in is unavailable right now. Try again shortly.")
  }
  return session ?? refuse(401, "Sign in first.")
}

/**
 * The signed-in member and their active organization. Everything in the
 * studio belongs to an organization, so a request without one is refused, and
 * so is one the member's role does not allow.
 */
export async function requireMember(
  permission: Permission
): Promise<Refused | Allowed<{ userId: string; orgId: string }>> {
  const session = await requireSession()
  if (session.error) return session

  const { userId, orgId, permissions } = session
  if (!orgId) return refuse(403, "Choose an organization first.")
  if (!permissions.includes(permission)) {
    return refuse(403, "Your role in this organization does not allow this.")
  }
  return { userId, orgId }
}

/** The platform's operator, who gives organizations their plans. */
export async function requireSuperAdmin(): Promise<
  Refused | Allowed<{ userId: string }>
> {
  const session = await requireSession()
  if (session.error) return session
  if (!session.isSuperAdmin) {
    return refuse(403, "Only a super-admin can do this.")
  }
  return { userId: session.userId }
}
