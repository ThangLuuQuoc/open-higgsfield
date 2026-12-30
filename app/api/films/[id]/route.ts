import { isUuid } from "@/lib/db"
import { parseFilm } from "@/lib/film"
import { deleteFilm, getFilm, saveFilm } from "@/lib/films"
import { listJobsFor } from "@/lib/generations"
import { requireMember } from "@/lib/server/session"

function gone() {
  return Response.json({ error: "This film was deleted." }, { status: 404 })
}

/** One of the organization's films, with everything generated for it. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/films/[id]">
) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const { id } = await params
  if (!isUuid(id)) return gone()
  // The jobs first: a run that ended in between has then changed the film too.
  const jobs = await listJobsFor(member.orgId, member.userId, "filmId", id)
  const film = await getFilm(member.orgId, id)
  return film ? Response.json({ film, jobs }) : gone()
}

/**
 * Saves a film anew, all of it. Answers 409 with the film as it is when the
 * member was working on an older version of it.
 */
export async function PUT(
  request: Request,
  { params }: RouteContext<"/api/films/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  const input = parseFilm(await request.json().catch(() => null))
  if (!input) {
    return Response.json({ error: "Invalid film." }, { status: 400 })
  }

  const result = isUuid(id)
    ? await saveFilm(member.orgId, { id, ...input })
    : undefined
  if (!result) return gone()
  return result.saved
    ? Response.json({ film: result.film })
    : Response.json(
        { error: "This film was changed somewhere else.", film: result.film },
        { status: 409 }
      )
}

/** Deletes a film. What was generated for it stays in the library. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/films/[id]">
) {
  const member = await requireMember("generation:delete")
  if (member.error) return member.error

  const { id } = await params
  if (isUuid(id)) await deleteFilm(member.orgId, id)
  return new Response(null, { status: 204 })
}
