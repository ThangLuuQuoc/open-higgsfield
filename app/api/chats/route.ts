import { listChats } from "@/lib/chats"
import { answerSaid } from "@/lib/server/chat-response"
import { requireMember } from "@/lib/server/session"

/** The member's conversations with the assistant, the last one first. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ chats: await listChats(member) })
}

/** Starts a conversation with its first message. */
export function POST(request: Request) {
  return answerSaid(request, null)
}
