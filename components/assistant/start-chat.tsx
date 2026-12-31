"use client"

import { useRouter } from "next/navigation"

import { MessageBox } from "@/components/assistant/message-box"
import { ASSISTANT_PATH } from "@/lib/assistant"

const EXAMPLES = [
  "Three product photos and a short ad for the bag in this picture",
  "A 5 second clip of a rainy street in Hanoi at night",
  "Make this person say hello to my customers",
]

/** The first message of a new conversation, which then opens. */
export function StartChat({
  examples = false,
  autoFocus,
}: {
  examples?: boolean
  autoFocus?: boolean
}) {
  const router = useRouter()
  return (
    <MessageBox
      chatId={null}
      onSaid={({ id }) => router.push(`${ASSISTANT_PATH}/${id}`)}
      examples={examples ? EXAMPLES : undefined}
      autoFocus={autoFocus}
    />
  )
}
