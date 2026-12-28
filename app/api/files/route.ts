import { requireMember } from "@/lib/server/session"
import { ownsKey, signUrl } from "@/lib/storage"

/** How long a signed bucket link works, in seconds. */
const LINK_TTL = 60 * 60

/**
 * One of the organization's stored files by its key, `?key=`: the references
 * a form is filled with when a result is used again or made again.
 */
export async function GET(request: Request) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const key = new URL(request.url).searchParams.get("key")
  if (!key || !ownsKey(member.orgId, key)) {
    return new Response("File not found.", { status: 404 })
  }

  return new Response(null, {
    status: 307,
    headers: {
      Location: await signUrl(key, { expiresIn: LINK_TTL }),
      "Cache-Control": `private, max-age=${LINK_TTL - 10 * 60}`,
    },
  })
}
