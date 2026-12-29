"use client"

import { useEffect, useState } from "react"
import { SearchIcon } from "lucide-react"

import { ClipPlayer } from "@/components/audio/clip-player"
import { describeJob } from "@/components/studio/describe-job"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useLibrary } from "@/lib/library"
import type { Job } from "@/lib/generation"
import { mediaOf, type Media } from "@/lib/media"

const NAMES: Record<Media, string> = {
  image: "Images",
  video: "Videos",
  audio: "Audio",
}

type PickerProps = {
  /** What can be picked, the first of them shown first. */
  media: readonly Media[]
  onPick: (job: Job, index: number) => void
}

function Results({
  media,
  query,
  onPick,
}: Omit<PickerProps, "media"> & { media: Media; query: string }) {
  const { jobs, failed, retry, hasMore, loadingMore, loadMore } = useLibrary({
    media,
    query,
    folderId: null,
    favorites: false,
  })
  const done = jobs?.filter((job) => job.status === "completed")

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-[13px] text-muted-foreground">
        The library did not load.
        <Button variant="secondary" onClick={() => void retry()}>
          Try again
        </Button>
      </div>
    )
  }
  if (!done) {
    return <Spinner className="mx-auto my-20 size-7 text-muted-foreground" />
  }
  if (done.length === 0 && !hasMore) {
    return (
      <p className="py-16 text-center text-[13px] text-muted-foreground">
        {query ? "No match." : "Nothing here yet."}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {media === "audio" ? (
        <ul className="flex flex-col gap-2">
          {done.map((job) => (
            <li
              key={job.id}
              className="flex items-center gap-3 rounded-xl border bg-card p-3 max-sm:flex-col max-sm:items-stretch"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <ClipPlayer
                  src={job.outputs[0].url}
                  label={describeJob(job).title}
                />
                <p className="truncate text-xs/4 text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {describeJob(job).title}
                  </span>{" "}
                  {job.settings.prompt}
                </p>
              </div>
              <Button variant="secondary" onClick={() => onPick(job, 0)}>
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {done.flatMap((job) =>
            job.outputs.map((output, index) => (
              <li key={output.key}>
                <button
                  type="button"
                  aria-label={job.settings.prompt || describeJob(job).title}
                  onClick={() => onPick(job, index)}
                  className="block aspect-square w-full overflow-clip rounded-lg border bg-black outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {mediaOf(job.settings.kind) === "video" ? (
                    <video
                      src={`${output.url}#t=0.1`}
                      preload="metadata"
                      muted
                      playsInline
                      tabIndex={-1}
                      aria-hidden="true"
                      className="pointer-events-none size-full object-cover"
                    />
                  ) : (
                    // Served through a signed redirect, which the image optimizer cannot follow.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={output.url}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {hasMore && (
        <Button
          variant="secondary"
          disabled={loadingMore}
          onClick={() => void loadMore()}
          className="self-center"
        >
          {loadingMore && <Spinner data-icon="inline-start" />}
          Show more
        </Button>
      )}
    </div>
  )
}

function Picker({ media, onPick }: PickerProps) {
  const [shown, setShown] = useState(media[0])
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")

  // The search runs once the typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {media.length > 1 && (
          <ToggleGroup
            value={[shown]}
            onValueChange={([next]) => next && setShown(next as Media)}
            spacing={1}
            aria-label="Type"
            className="rounded-[12px] bg-card p-1"
          >
            {media.map((option) => (
              <ToggleGroupItem
                key={option}
                value={option}
                className="rounded-lg px-3 text-[13px] text-muted-foreground aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground"
              >
                {NAMES[option]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        <InputGroup className="h-9 min-w-40 flex-1">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search prompts"
            aria-label="Search prompts"
          />
        </InputGroup>
      </div>
      <ScrollArea className="-mr-3 h-[min(60dvh,34rem)] pr-3">
        <Results media={shown} query={query} onPick={onPick} />
      </ScrollArea>
    </>
  )
}

/** Picks one thing the organization has made. */
export function LibraryPicker({
  open,
  onOpenChange,
  onPick,
  ...props
}: PickerProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 p-5 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Pick from the library
          </DialogTitle>
          <DialogDescription>
            Everything your organization has made.
          </DialogDescription>
        </DialogHeader>
        <Picker
          onPick={(job, index) => {
            onOpenChange(false)
            onPick(job, index)
          }}
          {...props}
        />
      </DialogContent>
    </Dialog>
  )
}
