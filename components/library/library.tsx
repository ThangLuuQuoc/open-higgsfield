"use client"

import { useEffect, useState } from "react"
import {
  AudioLinesIcon,
  EllipsisIcon,
  FolderIcon,
  FolderPlusIcon,
  HeartIcon,
  PencilIcon,
  PlayIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react"

import { ClipPlayer } from "@/components/audio/clip-player"
import { useAuth } from "@/components/auth/auth-provider"
import {
  DeleteFolderDialog,
  FolderNameDialog,
} from "@/components/library/folder-dialogs"
import { LibraryTabs } from "@/components/library/library-tabs"
import { describeJob } from "@/components/studio/describe-job"
import { JobMenu } from "@/components/studio/job-menu"
import { MediaViewer } from "@/components/studio/media-viewer"
import { RunStatus } from "@/components/studio/run-status"
import { TileButtons, revealClass } from "@/components/studio/tile-buttons"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useFolders } from "@/lib/folder-store"
import type { Job } from "@/lib/generation"
import { useLibrary, type LibraryView } from "@/lib/library"
import { mediaOf, type Folder, type Media } from "@/lib/media"
import { outputName } from "@/lib/montage"
import { cn } from "@/lib/utils"

const SEARCH_DELAY_MS = 300

const MEDIA: { value: Media | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "audio", label: "Audio" },
]

const tileClass =
  "group relative flex aspect-square min-w-0 flex-col overflow-clip rounded-xl border bg-card"

/** One image or clip. Its viewer steps through the rest of its batch. */
function MediaTile({ job, index }: { job: Job; index: number }) {
  const [viewing, setViewing] = useState<number | null>(null)
  const { title, type } = describeJob(job)
  const { settings } = job
  const { url } = job.outputs[index]
  // A montage makes one video for each opening in each shape.
  const line =
    settings.kind === "montage"
      ? outputName(settings, index)
      : settings.prompt || type

  return (
    <li className={cn(tileClass, "on-media bg-black")}>
      <button
        type="button"
        aria-label={`Open ${title}`}
        onClick={() => setViewing(index)}
        className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {mediaOf(job.settings.kind) === "image" ? (
          // Served through a signed redirect, which the image optimizer cannot follow.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={job.settings.prompt}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <>
            {/* The first frame as a still; the viewer does the playing. */}
            <video
              src={`${url}#t=0.1`}
              preload="metadata"
              muted
              playsInline
              tabIndex={-1}
              aria-hidden="true"
              className="pointer-events-none size-full object-cover"
            />
            <span className="absolute top-1/2 left-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-full bg-background/55 backdrop-blur-sm">
              <PlayIcon className="size-4 translate-x-0.5 fill-current" />
            </span>
          </>
        )}
        <span
          className={cn(
            "absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-b from-transparent to-background/90 p-3 pt-10 text-left",
            revealClass
          )}
        >
          <span className="truncate text-[13px]/4 font-semibold">{title}</span>
          <span className="truncate text-[11px]/3.5 text-soft">{line}</span>
        </span>
      </button>
      <TileButtons job={job} index={index} />
      <MediaViewer job={job} index={viewing} onIndexChange={setViewing} />
    </li>
  )
}

function AudioTile({ job }: { job: Job }) {
  const { title } = describeJob(job)

  return (
    <li className={cn(tileClass, "justify-between gap-3 p-3.5")}>
      <div className="flex min-h-8 items-center gap-2 pr-20">
        <AudioLinesIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-primary"
        />
        <p className="truncate text-[13px]/4 font-semibold">{title}</p>
      </div>
      <p className="line-clamp-4 text-xs/4.5 text-muted-foreground">
        {job.settings.prompt}
      </p>
      <div className="flex">
        <ClipPlayer src={job.outputs[0].url} label={`${title} clip`} />
      </div>
      <TileButtons job={job} />
    </li>
  )
}

/** A generation with nothing to show yet, or nothing at all. */
function StatusTile({ job }: { job: Job }) {
  const { type } = describeJob(job)

  return (
    <li
      className={cn(
        tileClass,
        "items-center justify-center gap-2.5 px-5 text-center"
      )}
    >
      {job.status === "error" ? (
        <>
          <TriangleAlertIcon
            aria-hidden="true"
            className="size-7 text-destructive"
          />
          <p className="line-clamp-4 text-xs/4.5 text-muted-foreground">
            {job.error} Your credits were refunded.
          </p>
        </>
      ) : (
        <RunStatus job={job}>
          {({ step, lost }) => (
            <>
              {!lost && <Spinner className="size-8 text-primary" />}
              <p className="font-heading text-sm/4.5 font-bold uppercase">
                {lost ? "Lost the connection" : (step ?? "Starting")}
              </p>
              <p className="text-xs/4 text-muted-foreground">
                {lost ? "Reload to check on it again." : type}
              </p>
            </>
          )}
        </RunStatus>
      )}
      <JobMenu job={job} className="absolute top-2 right-2" />
    </li>
  )
}

function JobTiles({ job, favorites }: { job: Job; favorites: boolean }) {
  if (job.status !== "completed" || job.outputs.length === 0) {
    return <StatusTile job={job} />
  }
  if (mediaOf(job.settings.kind) === "audio") return <AudioTile job={job} />

  return job.outputs.map(
    (output, index) =>
      // One of a batch can be a favorite without the others.
      (!favorites || job.favorites.includes(index)) && (
        <MediaTile key={output.key} job={job} index={index} />
      )
  )
}

const chipClass =
  "h-8 shrink-0 gap-1.5 rounded-full border border-input px-3 text-xs font-semibold text-muted-foreground aria-pressed:border-transparent aria-pressed:bg-secondary aria-pressed:text-foreground"

/** The organization's folders as a row of chips, and what can be done to one. */
function FolderBar({
  folders,
  value,
  onValueChange,
}: {
  folders: Folder[]
  value: string | null
  onValueChange: (id: string | null) => void
}) {
  const [naming, setNaming] = useState<"new" | "rename" | null>(null)
  const [deleting, setDeleting] = useState(false)
  const active = folders.find((folder) => folder.id === value)

  return (
    <div className="flex items-center gap-1.5">
      <ScrollArea className="min-w-0">
        <div role="group" aria-label="Folders" className="flex w-max gap-1.5">
          <Toggle
            pressed={value === null}
            onPressedChange={() => onValueChange(null)}
            className={chipClass}
          >
            All folders
          </Toggle>
          {folders.map((folder) => (
            <Toggle
              key={folder.id}
              pressed={folder.id === value}
              onPressedChange={(pressed) =>
                onValueChange(pressed ? folder.id : null)
              }
              className={chipClass}
            >
              <FolderIcon data-icon="inline-start" />
              <span className="max-w-40 truncate">{folder.name}</span>
              <span className="font-normal text-faint tabular-nums">
                {folder.count}
              </span>
            </Toggle>
          ))}
        </div>
      </ScrollArea>
      {active && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Change ${active.name}`}
                className="shrink-0 rounded-full"
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => setNaming("rename")}>
                <PencilIcon />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeleting(true)}
              >
                <Trash2Icon />
                Delete folder
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setNaming("new")}
        className="shrink-0 rounded-full text-xs font-semibold text-muted-foreground"
      >
        <FolderPlusIcon data-icon="inline-start" />
        New folder
      </Button>

      <FolderNameDialog
        folder={naming === "rename" ? active : undefined}
        open={naming !== null}
        onOpenChange={(open) => !open && setNaming(null)}
        onDone={(folder) => onValueChange(folder.id)}
      />
      {active && (
        <DeleteFolderDialog
          folder={active}
          open={deleting}
          onOpenChange={setDeleting}
          onDone={() => onValueChange(null)}
        />
      )}
    </div>
  )
}

function Nothing({ view }: { view: LibraryView }) {
  const [title, description] = view.query
    ? [
        "No match",
        `Nothing here was made from a prompt with “${view.query}” in it.`,
      ]
    : view.favorites
      ? [
          "No favorites yet",
          "Press the heart on a result to find it here again.",
        ]
      : view.folderId
        ? [
            "This folder is empty",
            "Put a result in it from the menu on its tile.",
          ]
        : [
            "Nothing here yet",
            "Everything your organization makes shows up here.",
          ]

  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle className="font-heading font-bold uppercase">
          {title}
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** Everything the organization has made, on any screen, in one place. */
export function Library() {
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()
  const folders = useFolders()
  const [media, setMedia] = useState<Media | null>(null)
  const [favorites, setFavorites] = useState(false)
  const [folderId, setFolderId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")

  // The search runs once the typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])

  const view: LibraryView = { media, query, folderId, favorites }
  const { jobs, failed, retry, hasMore, loadingMore, loadMore } =
    useLibrary(view)
  // A change made here takes a tile out of the view before the server says so.
  const shown = jobs?.filter(
    (job) =>
      (!folderId || job.folderId === folderId) &&
      (!favorites || job.favorites.length > 0)
  )

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex min-h-full w-full max-w-page flex-col gap-4 px-4 pt-4 pb-8">
        <h1 className="sr-only">Library</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <LibraryTabs />
          <InputGroup className="h-9 max-w-90 min-w-56 flex-1 sm:ml-auto">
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

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <ToggleGroup
            value={[media ?? "all"]}
            onValueChange={([next]) =>
              next && setMedia(next === "all" ? null : (next as Media))
            }
            spacing={1}
            aria-label="Type"
            className="rounded-[12px] bg-card p-1"
          >
            {MEDIA.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="rounded-lg px-3 text-[13px] text-muted-foreground aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Toggle
            pressed={favorites}
            onPressedChange={setFavorites}
            aria-label="Favorites"
            className={cn(chipClass, "h-9")}
          >
            <HeartIcon
              data-icon="inline-start"
              className={cn(favorites && "fill-primary text-primary")}
            />
            <span className="max-sm:hidden">Favorites</span>
          </Toggle>
          {orgId && (
            <div className="min-w-0 max-sm:w-full">
              <FolderBar
                folders={folders}
                value={folderId}
                onValueChange={setFolderId}
              />
            </div>
          )}
        </div>

        {isLoaded && !orgId ? (
          <Empty className="flex-1">
            <EmptyHeader>
              <EmptyTitle className="font-heading font-bold uppercase">
                Your organization&apos;s work, in one place
              </EmptyTitle>
              <EmptyDescription>
                Every image, video and voiceover, to find again and build on.
              </EmptyDescription>
            </EmptyHeader>
            {!isSignedIn && <Button onClick={openSignIn}>Sign in</Button>}
          </Empty>
        ) : failed ? (
          <Empty className="flex-1">
            <EmptyHeader>
              <EmptyTitle className="font-heading font-bold uppercase">
                The library did not load
              </EmptyTitle>
              <EmptyDescription>
                Check your connection and try again.
              </EmptyDescription>
            </EmptyHeader>
            <Button variant="secondary" onClick={() => void retry()}>
              Try again
            </Button>
          </Empty>
        ) : !shown ? (
          <div className="flex flex-1 items-center justify-center py-20">
            <Spinner className="size-7 text-muted-foreground" />
          </div>
        ) : shown.length === 0 && !hasMore ? (
          <Nothing view={view} />
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-3">
              {shown.map((job) => (
                <JobTiles key={job.id} job={job} favorites={favorites} />
              ))}
            </ul>
            {hasMore && (
              <Button
                variant="secondary"
                size="lg"
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="self-center px-5 font-semibold"
              >
                {loadingMore && <Spinner data-icon="inline-start" />}
                Show more
              </Button>
            )}
          </>
        )}
      </div>
    </ScrollArea>
  )
}
