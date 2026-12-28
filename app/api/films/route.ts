import { FilmError, createFilm, listFilms } from "@/lib/films"
import { requireMember } from "@/lib/server/session"

/** The organization's films, the last one worked on first. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ films: await listFilms(member.orgId) })
}

/** Starts an empty film every member of the organization can work on. */
export async function POST() {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  try {
    return Response.json({
      film: await createFilm(member.orgId, member.userId),
    })
  } catch (error) {
    if (!(error instanceof FilmError)) throw error
    return Response.json({ error: error.message }, { status: 409 })
  }
}
