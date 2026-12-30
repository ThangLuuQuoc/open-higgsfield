import { isUuid } from "@/lib/db"
import { MONTAGE_MAX_MEDIA } from "@/lib/montage"
import { MontageError, addMontageFiles } from "@/lib/montages"
import { requireMember } from "@/lib/server/session"
import { MissingFileError, ownsKey } from "@/lib/storage"

/** What a montage is cut from, and the music under it. */
const USABLE = /\.(jpg|png|webp|mp4|mov|mp3|wav)$/

/**
 * Gives a montage its own copy of uploads or of things from the library, and
 * answers with the copies in the same order. Saving the montage keeps them.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/montages/[id]/files">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error
  const { orgId } = member

  const { id } = await params
  const body: { files?: unknown } | null = await request
    .json()
    .catch(() => null)
  const files = body?.files
  if (
    !isUuid(id) ||
    !Array.isArray(files) ||
    files.length === 0 ||
    files.length > MONTAGE_MAX_MEDIA ||
    !files.every(
      (key) =>
        typeof key === "string" && USABLE.test(key) && ownsKey(orgId, key)
    )
  ) {
    return Response.json({ error: "Invalid files." }, { status: 400 })
  }

  try {
    return Response.json({ files: await addMontageFiles(orgId, id, files) })
  } catch (error) {
    if (error instanceof MontageError) {
      return Response.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof MissingFileError) {
      return Response.json(
        { error: "That file is no longer stored. Add it again." },
        { status: 409 }
      )
    }
    throw error
  }
}
