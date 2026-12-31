"use client"

import { useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { ArrowUpRightIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  APP_CATEGORIES,
  FEATURED_APPS,
  ONE_TAP_APPS,
  type AppCategory,
  type OneTapApp,
} from "@/lib/apps"
import { openDraft, type DraftSettings } from "@/lib/draft"
import { cn } from "@/lib/utils"

function OneTapAppCard({
  app,
  onOpen,
}: {
  app: OneTapApp
  onOpen: (app: OneTapApp) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(app)}
      className="group relative flex flex-col overflow-clip rounded-2xl border bg-card text-left outline-none transition-colors hover:border-primary/40 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="on-media relative aspect-16/10 w-full overflow-clip bg-muted">
        <Image
          src={app.image}
          alt={app.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent"
        />
        <Badge
          variant="secondary"
          className="absolute top-2.5 left-2.5 bg-background/80 text-[11px] backdrop-blur-xs"
        >
          {app.badge}
        </Badge>
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 flex size-7 items-center justify-center rounded-full bg-background/75 text-foreground opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ArrowUpRightIcon className="size-4" />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <h3 className="text-[14px]/4.5 font-semibold">{app.name}</h3>
        <p className="line-clamp-2 text-[12.5px]/4.25 text-muted-foreground">
          {app.description}
        </p>
      </div>
    </button>
  )
}

function useLaunchApp() {
  const router = useRouter()
  const { orgId } = useAuth()

  return (app: OneTapApp) => {
    const href = openDraft(app.kind, orgId, app.settings)
    // The editing room takes an image or a clip, and each has its own form.
    if (app.kind === "image-retouch") {
      const { tool, light, prompt } =
        app.settings as DraftSettings<"image-retouch">
      if (tool !== "area") {
        openDraft("video-retouch", orgId, { tool, light, prompt })
      }
    }
    router.push(href)
  }
}

/** Six featured one-tap apps shown on the Explore page. */
export function FeaturedAppsRail() {
  const launch = useLaunchApp()

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {FEATURED_APPS.map((app) => (
        <OneTapAppCard key={app.slug} app={app} onOpen={launch} />
      ))}
    </div>
  )
}

/** Full filterable grid of one-tap apps for `/apps`. */
export function AppsGallery() {
  const [category, setCategory] = useState<AppCategory | "all">("all")
  const launch = useLaunchApp()

  const items =
    category === "all"
      ? ONE_TAP_APPS
      : ONE_TAP_APPS.filter((entry) => entry.category === category)

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="App categories"
        className="flex flex-wrap gap-2"
      >
        {APP_CATEGORIES.map((tab) => {
          const active = category === tab.id
          return (
            <Button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              variant={active ? "default" : "secondary"}
              size="sm"
              onClick={() => setCategory(tab.id)}
              className={cn("rounded-full px-3.5 text-[13px]")}
            >
              {tab.label}
            </Button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((app) => (
          <OneTapAppCard key={app.slug} app={app} onOpen={launch} />
        ))}
      </div>
    </div>
  )
}
