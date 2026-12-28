import { createElement, listElements, parseElement } from "@/lib/elements"
import { answerElement } from "@/lib/server/element-response"
import { requireMember } from "@/lib/server/session"

/** The organization's characters, places and products. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ elements: await listElements(member.orgId) })
}

/** Keeps a character, place or product every member can call with @. */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const input = parseElement(
    member.orgId,
    await request.json().catch(() => null)
  )
  if ("problem" in input) {
    return Response.json({ error: input.problem }, { status: 400 })
  }

  return answerElement(async () =>
    Response.json({
      element: await createElement(member.orgId, member.userId, input),
    })
  )
}
