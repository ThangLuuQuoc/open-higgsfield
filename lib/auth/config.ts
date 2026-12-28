/** Where the auth platform runs. The browser and this server both call it. */
export const AUTH_URL = (
  process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3100"
).replace(/\/+$/, "")

/** The platform's admin site, where owners manage their members. Optional. */
export const AUTH_ADMIN_URL = process.env.NEXT_PUBLIC_AUTH_ADMIN_URL || null

/** This app's key in the platform's catalog, and the `aud` of its tokens. */
export const AUTH_APP_KEY = "open-studio"

/**
 * The organization last chosen here, set by the browser. A preference only:
 * which organization a request is for always comes from the platform's token.
 */
export const ORG_COOKIE = "openstudio_org"

/** Permissions of the `open-studio` catalog on the platform. */
export type Permission =
  | "generation:create"
  | "generation:read"
  | "generation:delete"
  | "credit:read"
