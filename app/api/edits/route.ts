import { listRecentEdits, listVersions } from "@/lib/generations"
import { requireMember } from "@/lib/server/session"
import { ownsKey } from "@/lib/storage"

/**
 * For the editing room: every version of one file, `?file=` and its key, or
 * without it the files the organization worked on last.
 */
export async function GET(request: Request) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const file = new URL(request.url).searchParams.get("file")
  if (!file) {
    return Response.json({
      jobs: await listRecentEdits(member.orgId, member.userId),
    })
  }
  if (!ownsKey(member.orgId, file)) {
    return Response.json({ error: "File not found." }, { status: 404 })
  }
  return Response.json(await listVersions(member.orgId, member.userId, file))
}
