"use client"

import { useEffect, useRef } from "react"
import { TriangleAlertIcon, XIcon } from "lucide-react"

import { describeJob } from "@/components/studio/describe-job"
import { RunStatus } from "@/components/studio/run-status"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { removeJob } from "@/lib/jobs"
import { fileUrl, mediaOfFile, type Versions } from "@/lib/media"
import { cn } from "@/lib/utils"

/** A stored picture, or the first frame of a clip as a still. */
export function Still({
  file,
  className,
}: {
  file: string
  className?: string
}) {
  const url = fileUrl(file)
  return mediaOfFile(file) === "video" ? (
    <video
      src={`${url}#t=0.1`}
      preload="metadata"
      muted
      playsInline
      tabIndex={-1}
      aria-hidden="true"
      className={cn("pointer-events-none size-full object-cover", className)}
    />
  ) : (
    // Served through a signed redirect, which the image optimizer cannot follow.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      loading="lazy"
      className={cn("size-full object-cover", className)}
    />
  )
}

const waitingClass =
  "flex h-16 w-44 items-center gap-2.5 rounded-lg border bg-card px-3 text-xs/4"

function Tile({
  name,
  file,
  current,
  onOpen,
}: {
  name: string
  file: string
  current: boolean
  onOpen: (file: string) => void
}) {
  const tile = useRef<HTMLButtonElement>(null)
  // Brought to the middle of the strip, without moving the page itself.
  useEffect(() => {
    const strip = tile.current?.closest('[data-slot="scroll-area-viewport"]')
    if (!current || !tile.current || !strip) return
    const { left, width } = tile.current.getBoundingClientRect()
    const box = strip.getBoundingClientRect()
    strip.scrollBy({
      left: left + width / 2 - (box.left + box.width / 2),
      behavior: "smooth",
    })
  }, [current])

  return (
    <button
      ref={tile}
      type="button"
      aria-current={current}
      onClick={() => onOpen(file)}
      className="group/version flex w-20 flex-col gap-1.5 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="h-16 overflow-clip rounded-lg border-2 border-transparent bg-black group-aria-[current=true]/version:border-primary">
        <Still file={file} />
      </span>
      <span className="truncate text-[11px]/3.5 text-muted-foreground group-aria-[current=true]/version:font-semibold group-aria-[current=true]/version:text-foreground">
        {name}
      </span>
    </button>
  )
}

/** The file as it was and everything made out of it, oldest first. */
export function VersionStrip({
  versions: { original, versions },
  current,
  onOpen,
}: {
  versions: Versions
  /** Id of the version on screen, null for the original. */
  current: string | null | undefined
  onOpen: (file: string) => void
}) {
  if (versions.length === 0) return null

  return (
    <ScrollArea className="shrink-0 border-t">
      <ol aria-label="Versions" className="flex w-max gap-2 p-3">
        <li>
          <Tile
            name="Original"
            file={original}
            current={current === null}
            onOpen={onOpen}
          />
        </li>
        {versions.map((job) => (
          <li key={job.id}>
            {job.status === "completed" && job.outputs[0] ? (
              <Tile
                name={describeJob(job).title}
                file={job.outputs[0].key}
                current={job.id === current}
                onOpen={onOpen}
              />
            ) : job.status === "error" ? (
              <div className={cn(waitingClass, "w-64")}>
                <TriangleAlertIcon
                  aria-hidden="true"
                  className="size-4.5 shrink-0 text-destructive"
                />
                <p className="line-clamp-3 flex-1 text-muted-foreground">
                  {job.error} Your credits were refunded.
                </p>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove"
                  onClick={() => void removeJob(job.settings.kind, job.id)}
                >
                  <XIcon />
                </Button>
              </div>
            ) : (
              <RunStatus job={job}>
                {({ step, lost }) => (
                  <div role="status" className={waitingClass}>
                    {!lost && (
                      <Spinner className="size-4.5 shrink-0 text-primary" />
                    )}
                    <p className="line-clamp-3 font-semibold">
                      {lost
                        ? "Lost the connection. Reload to check on it again."
                        : (step ?? "Starting")}
                    </p>
                  </div>
                )}
              </RunStatus>
            )}
          </li>
        ))}
      </ol>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  )
}
