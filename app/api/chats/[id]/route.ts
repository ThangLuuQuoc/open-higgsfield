import { deleteChat, getChat } from "@/lib/chats"
import { isUuid } from "@/lib/db"
import { answerSaid } from "@/lib/server/chat-response"
import { requireMember } from "@/lib/server/session"

function gone() {
  return Response.json(
    { error: "This conversation was deleted." },
    { status: 404 }
  )
}

/** One of the member's conversations, with everything made from its plans. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/chats/[id]">
) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const { id } = await params
  const chat = isUuid(id) ? await getChat(member, id) : undefined
  return chat ? Response.json(chat) : gone()
}

/** Says something in a conversation. The answer is written in the background. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/chats/[id]">
) {
  const { id } = await params
  return isUuid(id) ? answerSaid(request, id) : gone()
}

/** Deletes a conversation. What was made from it stays in the library. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/chats/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  if (isUuid(id)) await deleteChat(member, id)
  return new Response(null, { status: 204 })
}
