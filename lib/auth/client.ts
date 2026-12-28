import {
  AUTH_APP_KEY,
  AUTH_URL,
  ORG_COOKIE,
} from "@/lib/auth/config"

/** The platform saying no, with its message, and its code when it gives one. */
export class AuthError extends Error {
  constructor(
    message: string,
    public code?: string,
    public providerId?: string
  ) {
    super(message)
  }
}

/** Calls the platform from the browser, which holds its session cookie. */
async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${AUTH_URL}/api/auth${path}`, {
    method: body === undefined ? "GET" : "POST",
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new AuthError("The sign-in service cannot be reached. Try again shortly.")
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new AuthError(
      result?.message || "Something went wrong. Try again.",
      result?.code,
      result?.providerId
    )
  }
  return result as T
}

export type Organization = { id: string; name: string; role: string }

export type AuthUser = {
  id: string
  name: string
  email: string
  isSuperAdmin: boolean
}

export type Account = {
  user: AuthUser
  organizations: Organization[]
  /** The active organization, or null when the user has yet to choose one. */
  orgId: string | null
}

function rememberedOrg() {
  const pair = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${ORG_COOKIE}=`))
  return pair?.slice(ORG_COOKIE.length + 1)
}

function rememberOrg(orgId: string) {
  document.cookie = `${ORG_COOKIE}=${orgId}; path=/; max-age=31536000; samesite=lax`
}

/** Makes this the organization every request is for. */
export async function selectOrganization(orgId: string) {
  await call("/organization/set-active", { organizationId: orgId })
  rememberOrg(orgId)
}

/**
 * Who is signed in, or null. One session serves every app of the platform, so
 * another app may have made one of its own organizations active; the one last
 * used here, or the only one there is, is then made active again.
 */
export async function loadAccount(): Promise<Account | null> {
  // POST also extends a session that is about to expire; GET does not.
  const current = await call<{
    session: { activeOrganizationId?: string | null }
    user: { id: string; name: string; email: string; role?: string | null }
  } | null>("/get-session", {})
  if (!current) return null

  const { organizations } = await call<{ organizations: Organization[] }>(
    `/tenant/my-organizations?appKey=${AUTH_APP_KEY}`
  )
  const find = (id: string | null | undefined) =>
    organizations.find((organization) => organization.id === id)

  let active = find(current.session.activeOrganizationId)
  if (active) {
    rememberOrg(active.id)
  } else {
    active =
      find(rememberedOrg()) ??
      (organizations.length === 1 ? organizations[0] : undefined)
    if (active) await selectOrganization(active.id)
  }

  const { id, name, email, role } = current.user
  return {
    user: { id, name, email, isSuperAdmin: role === "super-admin" },
    organizations,
    orgId: active?.id ?? null,
  }
}

function slugify(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${slug || "org"}-${crypto.randomUUID().slice(0, 6)}`
}

/** Creates an organization, with its creator as owner, and makes it active. */
export async function createOrganization(name: string) {
  const { id } = await call<{ id: string }>("/organization/create", {
    name,
    slug: slugify(name),
    // Ties the organization to this app, which also gives it the app's roles.
    metadata: { appKey: AUTH_APP_KEY },
  })
  rememberOrg(id)
}

export type SignInMethod =
  | { authType: "sso"; providerId: string; enforceSso: boolean }
  | { authType: "password" }

/** How this email signs in: its company's single sign-on, or a password. */
export function discoverSignIn(email: string) {
  return call<SignInMethod>("/sso/discover", { email })
}

export async function signInWithPassword(email: string, password: string) {
  await call("/sign-in/email", { email, password })
}

/** Sends the browser to the company's identity provider. */
export async function startSso(providerId: string, returnTo: string) {
  const { url } = await call<{ url: string }>("/sign-in/sso", {
    providerId,
    callbackURL: `${location.origin}${returnTo}`,
    // The platform adds `?error=` to this one.
    errorCallbackURL: `${location.origin}/sign-in`,
  })
  location.assign(url)
}

export async function signUp(name: string, email: string, password: string) {
  await call("/sign-up/email", {
    name,
    email,
    password,
    callbackURL: `${location.origin}/sign-in`,
  })
}

export async function resendVerification(email: string) {
  await call("/send-verification-email", {
    email,
    callbackURL: `${location.origin}/sign-in`,
  })
}

export async function requestPasswordReset(email: string) {
  await call("/request-password-reset", {
    email,
    redirectTo: `${location.origin}/reset-password`,
  })
}

export async function resetPassword(token: string, newPassword: string) {
  await call("/reset-password", { token, newPassword })
}

export async function signOut() {
  await call("/sign-out", {})
  document.cookie = `${ORG_COOKIE}=; path=/; max-age=0`
}

/** What a sign-in or a link from an email came back with in `?error=`. */
const RETURN_ERRORS: Record<string, string> = {
  token_expired: "That link has expired. Sign in to get a new one.",
  invalid_token: "That link is no longer valid. Sign in to get a new one.",
  domain_mismatch: "Your company's sign-in may not be used for this email.",
  tenant_inactive: "Your organization is suspended.",
  member_disabled: "Your account is disabled in your organization.",
  account_not_linked:
    "An account with this email exists but is not linked to your company's sign-in. Ask your administrator.",
  access_denied: "The sign-in was cancelled.",
  state_mismatch: "The sign-in took too long. Try again.",
  please_restart_the_process: "The sign-in took too long. Try again.",
}

export function returnErrorMessage(code: string) {
  return (
    RETURN_ERRORS[code.trim().toLowerCase().replace(/\s+/g, "_")] ??
    "The sign-in did not work. Try again, or ask your administrator."
  )
}

/** A path on this site to go back to; anything else becomes the home page. */
export function safeReturnTo(path: string | null) {
  return path && /^\/(?![/\\])/.test(path) ? path : "/"
}
