import type { Metadata } from "next"

import { StartChat } from "@/components/assistant/start-chat"
import { ScrollArea } from "@/components/ui/scroll-area"

export const metadata: Metadata = { title: "Assistant" }

export default function AssistantPage() {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-5 px-4 pt-[12vh] pb-8">
        <div className="flex flex-col gap-2 text-center">
          <h1 className="font-heading text-[28px]/8 font-bold tracking-[-0.02em] uppercase">
            What do you want to make?
          </h1>
          <p className="text-sm/5.25 text-muted-foreground">
            Say it in your own words, add pictures or a link to a product. You
            get a plan with prices, and nothing is made until you start it.
          </p>
        </div>
        <StartChat examples autoFocus />
      </div>
    </ScrollArea>
  )
}
