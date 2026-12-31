import { FILM_SCRIPT_MAX } from "@/lib/film"
import { FilmError, createFilm, listFilms } from "@/lib/films"
import { requireMember } from "@/lib/server/session"

/** The organization's films, the last one worked on first. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ films: await listFilms(member.orgId) })
}

/**
 * Starts a film every member of the organization can work on. It is empty but
 * for a `script` that was sent along.
 */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const body = await request.json().catch(() => null)
  const script = body?.script ?? ""
  if (typeof script !== "string" || script.length > FILM_SCRIPT_MAX) {
    return Response.json({ error: "That script is too long." }, { status: 400 })
  }

  try {
    return Response.json({
      film: await createFilm(member.orgId, member.userId, script),
    })
  } catch (error) {
    if (!(error instanceof FilmError)) throw error
    return Response.json({ error: error.message }, { status: 409 })
  }
}
