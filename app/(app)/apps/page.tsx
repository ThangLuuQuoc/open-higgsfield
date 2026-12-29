import type { Metadata } from "next"

import { AppsGallery } from "@/components/apps/app-cards"
import { ScrollArea } from "@/components/ui/scroll-area"

export const metadata: Metadata = { title: "Apps" }

export default function AppsPage() {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 pt-3 pb-8">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs/4 font-semibold tracking-[0.08em] text-muted-foreground uppercase">
            One-tap apps
          </p>
          <h1 className="font-heading text-2xl/7 font-bold tracking-[-0.02em] uppercase sm:text-3xl/8">
            Pick a look, drop your idea
          </h1>
          <p className="max-w-140 text-sm/5 text-muted-foreground">
            Ready-made presets for video, ads, portraits and edits. Each opens
            its studio with camera, format or lighting already set up.
          </p>
        </div>

        <AppsGallery />
      </div>
    </ScrollArea>
  )
}
