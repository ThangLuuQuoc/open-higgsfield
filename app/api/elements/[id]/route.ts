import { isUuid } from "@/lib/db"
import { deleteElement, parseElement, updateElement } from "@/lib/elements"
import { answerElement } from "@/lib/server/element-response"
import { requireMember } from "@/lib/server/session"

/** Saves one of the organization's elements anew, all of it. */
export async function PUT(
  request: Request,
  { params }: RouteContext<"/api/elements/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  const input = parseElement(
    member.orgId,
    await request.json().catch(() => null)
  )
  if ("problem" in input) {
    return Response.json({ error: input.problem }, { status: 400 })
  }

  return answerElement(async () => {
    const element = isUuid(id)
      ? await updateElement(member.orgId, id, input)
      : undefined
    return element
      ? Response.json({ element })
      : Response.json({ error: "That one was deleted." }, { status: 404 })
  })
}

/** Deletes an element and its pictures. What was made with it stays. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/elements/[id]">
) {
  const member = await requireMember("generation:delete")
  if (member.error) return member.error

  const { id } = await params
  if (isUuid(id)) await deleteElement(member.orgId, id)
  return new Response(null, { status: 204 })
}
