import { isUuid } from "@/lib/db"
import { listLibrary } from "@/lib/generations"
import { MEDIA_KINDS, type Media } from "@/lib/media"
import { requireMember } from "@/lib/server/session"

/** A cursor as `listLibrary` made it: a Postgres timestamp and a row's id. */
const CURSOR =
  /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?[+-]\d\d(?::\d\d)?)_(.+)$/

/**
 * Everything the organization has made, a page at a time, newest first;
 * `?media=&q=&folder=&favorites&cursor=`.
 */
export async function GET(request: Request) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const params = new URL(request.url).searchParams
  const media = params.get("media")
  const folderId = params.get("folder")
  const cursor = params.get("cursor")
  const at = cursor ? CURSOR.exec(cursor) : null

  if (
    (media && !Object.hasOwn(MEDIA_KINDS, media)) ||
    (folderId && !isUuid(folderId)) ||
    (cursor && !(at && isUuid(at[2])))
  ) {
    return Response.json({ error: "Invalid filter." }, { status: 400 })
  }

  return Response.json(
    await listLibrary(member.orgId, member.userId, {
      media: (media as Media | null) ?? undefined,
      query: params.get("q")?.trim().slice(0, 200) || undefined,
      folderId: folderId ?? undefined,
      favorites: params.has("favorites"),
      cursor: at ? { createdAt: at[1], id: at[2] } : undefined,
    })
  )
}
