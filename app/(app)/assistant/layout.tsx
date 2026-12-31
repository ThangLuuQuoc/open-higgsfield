import { Suspense } from "react"

import { ChatList } from "@/components/assistant/chat-list"

/** The conversations, beside the one that is open. */
export default function AssistantLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 max-lg:flex-col lg:border-t">
      <Suspense>
        <ChatList />
      </Suspense>
      {children}
    </div>
  )
}
