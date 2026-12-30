import { getCastMember } from "@/lib/cast"
import { castElement } from "@/lib/elements"
import { answerElement } from "@/lib/server/element-response"
import { requireMember } from "@/lib/server/session"

/** Gives the organization a ready-made person as a character of its own. */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const body = await request.json().catch(() => null)
  const person = getCastMember((body as { id?: unknown } | null)?.id)
  if (!person) {
    return Response.json({ error: "There is nobody like that." }, { status: 400 })
  }

  return answerElement(async () =>
    Response.json({
      element: await castElement(member.orgId, member.userId, person),
    })
  )
}
