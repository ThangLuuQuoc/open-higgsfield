import { ChatError, parseMessage, say } from "@/lib/chats"
import { requireMember } from "@/lib/server/session"
import { MissingFileError } from "@/lib/storage"

/** Says what a request holds, in a conversation or a new one, and answers it. */
export async function answerSaid(request: Request, chatId: string | null) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const message = parseMessage(
    member.orgId,
    await request.json().catch(() => null)
  )
  if (!message) {
    return Response.json({ error: "Invalid message." }, { status: 400 })
  }

  try {
    const said = await say(member, chatId, message)
    return said
      ? Response.json(said)
      : Response.json(
          { error: "This conversation was deleted." },
          { status: 404 }
        )
  } catch (error) {
    if (error instanceof ChatError) {
      const { message, code } = error
      return Response.json(
        { error: message, code },
        { status: code ? 402 : 409 }
      )
    }
    if (error instanceof MissingFileError) {
      return Response.json(
        { error: "One of the pictures is no longer stored. Add it again." },
        { status: 409 }
      )
    }
    throw error
  }
}
