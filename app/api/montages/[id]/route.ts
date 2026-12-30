import { isUuid } from "@/lib/db"
import { listJobsFor } from "@/lib/generations"
import { parseMontage } from "@/lib/montage"
import { deleteMontage, getMontage, saveMontage } from "@/lib/montages"
import { requireMember } from "@/lib/server/session"
import { montagePrefix } from "@/lib/storage"

function gone() {
  return Response.json({ error: "This montage was deleted." }, { status: 404 })
}

/** One of the organization's montages, with everything generated for it. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/montages/[id]">
) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error
  const { orgId, userId } = member

  const { id } = await params
  if (!isUuid(id)) return gone()
  // The jobs first: a run that ended in between has then changed it too.
  const jobs = await listJobsFor(orgId, userId, "montageId", id)
  const montage = await getMontage(orgId, id)
  return montage ? Response.json({ montage, jobs }) : gone()
}

/**
 * Saves a montage anew, all of it. Answers 409 with the montage as it is when
 * the member was working on an older version of it.
 */
export async function PUT(
  request: Request,
  { params }: RouteContext<"/api/montages/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error
  const { orgId } = member

  const { id } = await params
  if (!isUuid(id)) return gone()
  const own = montagePrefix({ id, orgId })
  const input = parseMontage(
    await request.json().catch(() => null),
    (file) => file.startsWith(own) && !file.includes("..")
  )
  if (!input) {
    return Response.json({ error: "Invalid montage." }, { status: 400 })
  }

  const result = await saveMontage(orgId, { id, ...input })
  if (!result) return gone()
  return result.saved
    ? Response.json({ montage: result.montage })
    : Response.json(
        {
          error: "This montage was changed somewhere else.",
          montage: result.montage,
        },
        { status: 409 }
      )
}

/** Deletes a montage. The videos made of it stay in the library. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/montages/[id]">
) {
  const member = await requireMember("generation:delete")
  if (member.error) return member.error

  const { id } = await params
  if (isUuid(id)) await deleteMontage(member.orgId, id)
  return new Response(null, { status: 204 })
}
