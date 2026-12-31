import { Suspense } from "react"
import type { Metadata } from "next"

import { Conversation } from "@/components/assistant/conversation"

export const metadata: Metadata = { title: "Assistant" }

export default function ConversationPage({
  params,
}: PageProps<"/assistant/[id]">) {
  return (
    <Suspense>
      {params.then(({ id }) => (
        <Conversation key={id} id={id} />
      ))}
    </Suspense>
  )
}
