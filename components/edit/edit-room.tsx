"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AudioLinesIcon,
  CaptionsIcon,
  BrushIcon,
  FolderOpenIcon,
  LibraryIcon,
  MountainIcon,
  RatioIcon,
  SunIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { MaskPainter } from "@/components/edit/mask-painter"
import {
  ImageRetouchForm,
  VideoRetouchForm,
  type Measured,
} from "@/components/edit/retouch-form"
import { CaptionsForm } from "@/components/edit/captions-form"
import { SoundForm } from "@/components/edit/sound-form"
import { Still, VersionStrip } from "@/components/edit/version-strip"
import { LibraryPicker } from "@/components/library/library-picker"
import { describeJob } from "@/components/studio/describe-job"
import { FavoriteButton } from "@/components/studio/favorite-button"
import { JobMenu } from "@/components/studio/job-menu"
import { formatTimestamp } from "@/components/studio/job-meta"
import { Rail, StudioLayout } from "@/components/studio/studio-layout"
import { UploadSlot } from "@/components/studio/upload-slot"
import { VideoPlayer } from "@/components/studio/video-player"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Panel, PanelHeader } from "@/components/video/panel"
import { useDraft } from "@/lib/draft"
import { useRecentEdits, useVersions } from "@/lib/edits"
import type { Job } from "@/lib/generation"
import type { Stroke } from "@/lib/mask"
import { fileUrl, mediaOfFile, type Media, type Versions } from "@/lib/media"
import {
  RETOUCH_TOOLS,
  CAPTIONS_TOOL,
  SOUND_TOOL,
  editPath,
  editTools,
  type EditTool,
} from "@/lib/retouch"
import { cn } from "@/lib/utils"

const ICONS: Record<EditTool, LucideIcon> = {
  person: UserRoundIcon,
  background: MountainIcon,
  relight: SunIcon,
  area: BrushIcon,
  reframe: RatioIcon,
  sound: AudioLinesIcon,
  captions: CaptionsIcon,
}

/** Goes to another version or tool without a step for the back button. */
function show(file: string, tool: EditTool) {
  window.history.replaceState(null, "", editPath(file, tool))
}

// ------------------------------------------------------------- choosing a file

/** The tools that work on videos alone. */
const VIDEO_TOOLS = [SOUND_TOOL, CAPTIONS_TOOL]

/** For a tool that only takes videos, only videos. */
function RecentEdits({ videoTool }: { videoTool?: EditTool }) {
  const jobs = useRecentEdits().filter(
    (job) => !videoTool || mediaOfFile(job.outputs[0].key) === "video"
  )
  if (jobs.length === 0) return null

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-lg/5.5 font-bold uppercase">
        Recent edits
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] sm:gap-3">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link
              href={editPath(job.outputs[0].key, videoTool)}
              className="group on-media relative block aspect-square overflow-clip rounded-xl border bg-black outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Still file={job.outputs[0].key} />
              <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-b from-transparent to-background/90 p-3 pt-10">
                <span className="truncate text-[13px]/4 font-semibold">
                  {describeJob(job).title}
                </span>
                <span className="truncate text-[11px]/3.5 text-soft">
                  {formatTimestamp(job.createdAt)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Where a file to work on is picked. */
function Entrance({ tool }: { tool: string | null }) {
  const router = useRouter()
  const { isSignedIn, openSignIn } = useAuth()
  const [picking, setPicking] = useState(false)
  const [waiting] = useDraft("soundtrack").settings.tracks ?? []
  const sound = tool === SOUND_TOOL.id
  const videoTool = VIDEO_TOOLS.find(({ id }) => id === tool)
  const asked = [...RETOUCH_TOOLS, ...VIDEO_TOOLS].find(({ id }) => id === tool)

  // The tool that was asked for stays picked; the room falls back to another
  // one if this file cannot take it.
  const open = (file: string) => router.push(editPath(file, asked?.id))

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-4 pt-6 pb-8 lg:pt-10">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="font-heading text-[30px]/8.5 font-bold tracking-[-0.02em] uppercase sm:text-[40px]/11">
              {sound
                ? "Add sound to a video"
                : videoTool
                  ? "Write captions on a video"
                  : "Edit an image or a video"}
            </h1>
            <p className="text-sm/5.25 text-muted-foreground">
              {sound && waiting
                ? `Pick the video that “${waiting.name}” goes under.`
                : asked && !sound
                  ? `Pick a file for “${asked.name}”. The original stays as it is.`
                  : "Every change is a new version. The original stays as it is."}
            </p>
          </div>
          <UploadSlot
            kind={videoTool ? "video" : "any"}
            label={
              videoTool
                ? "Upload an MP4 or MOV, up to 100 MB"
                : "Upload a JPEG, PNG or WebP image, or an MP4 or MOV video"
            }
            value={null}
            onChange={(upload) => upload && open(upload.key)}
            className="h-44 rounded-xl"
          />
          <Button
            variant="secondary"
            size="lg"
            onClick={() => (isSignedIn ? setPicking(true) : openSignIn())}
            className="h-11 rounded-[12px] font-semibold"
          >
            <LibraryIcon data-icon="inline-start" />
            Pick from the library
          </Button>
          <LibraryPicker
            media={videoTool ? ["video"] : ["image", "video"]}
            open={picking}
            onOpenChange={setPicking}
            onPick={(job, index) => open(job.outputs[index].key)}
          />
        </div>

        {!videoTool && (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[...RETOUCH_TOOLS, ...VIDEO_TOOLS].map(
              ({ id, name, description }) => {
                const Icon = ICONS[id]
                return (
                  <li
                    key={id}
                    className="flex items-start gap-3 rounded-xl border bg-card p-3.5"
                  >
                    <Icon
                      aria-hidden="true"
                      className="mt-0.5 size-4.5 shrink-0 text-primary"
                    />
                    <div className="flex flex-col gap-0.5">
                      <h2 className="text-[13px]/4.5 font-semibold">{name}</h2>
                      <p className="text-xs/4.5 text-muted-foreground">
                        {description}
                      </p>
                    </div>
                  </li>
                )
              }
            )}
          </ul>
        )}
        <RecentEdits videoTool={videoTool?.id} />
      </div>
    </ScrollArea>
  )
}

// ----------------------------------------------------------- working on a file

/** Which version a file is: its id, null for the original, or undefined. */
function versionOf({ versions }: Versions, file: string) {
  const made = versions.find((job) =>
    job.outputs.some((output) => output.key === file)
  )
  if (made) return made.id
  // An edit keeps its own copy of what it was made from.
  const used = versions.find(
    ({ settings }) => "source" in settings && settings.source === file
  )
  if (!used?.parentId) return null
  return versions.some((job) => job.id === used.parentId)
    ? used.parentId
    : undefined
}

function ToolPicker({
  media,
  value,
  onValueChange,
}: {
  media: Media
  value: EditTool
  onValueChange: (tool: EditTool) => void
}) {
  const tools = editTools(media)
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <ToggleGroup
        value={[value]}
        onValueChange={([next]) => next && onValueChange(next as EditTool)}
        spacing={1.5}
        aria-label="Tool"
        className="grid w-full grid-cols-3"
      >
        {tools.map(({ id, name }) => {
          const Icon = ICONS[id]
          return (
            <ToggleGroupItem
              key={id}
              value={id}
              className="h-17 min-w-0 flex-col gap-1.5 rounded-[12px] border-[1.5px] border-transparent bg-card px-1 text-xs font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:bg-card aria-pressed:text-foreground"
            >
              <Icon aria-hidden="true" className="size-4.5" />
              <span className="max-w-full truncate">{name}</span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
      <p className="text-xs/4.25 text-muted-foreground">
        {tools.find((tool) => tool.id === value)?.description}
      </p>
    </div>
  )
}

function Gone() {
  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle className="font-heading font-bold uppercase">
          This file is no longer here
        </EmptyTitle>
        <EmptyDescription>
          It was removed, or it belongs to another organization. Uploads that
          nothing was made from are deleted after a day.
        </EmptyDescription>
      </EmptyHeader>
      <Link
        href={editPath()}
        className={buttonVariants({ variant: "secondary" })}
      >
        Pick another file
      </Link>
    </Empty>
  )
}

const NO_STROKES: Stroke[] = []

function Workbench({ file, tool }: { file: string; tool: EditTool }) {
  const media = mediaOfFile(file)
  const { original, versions, failed } = useVersions(file)
  const loaded = original !== undefined && versions !== undefined
  const line = loaded ? { original, versions } : undefined
  const currentId = line && versionOf(line, file)
  const current = versions?.find((job) => job.id === currentId)

  /** What each file turned out to be, by its address. */
  const [measured, setMeasured] = useState<Record<string, Measured>>({})
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [broken, setBroken] = useState<string>()

  /** The file whose earlier state is looked at, so another one opens as it is. */
  const [comparing, setComparing] = useState<string>()
  const source =
    current && "source" in current.settings
      ? current.settings.source
      : undefined
  const before = comparing === file && source !== undefined
  const url = fileUrl(before ? source : file)
  const picture = measured[fileUrl(file)]
  const measure = (url: string, picture: Measured) =>
    setMeasured((known) => ({ ...known, [url]: picture }))

  // What was painted only means something on the file it was painted on.
  const [painted, setPainted] = useState({ file, strokes: NO_STROKES })
  const strokes = painted.file === file ? painted.strokes : NO_STROKES
  const setStrokes = (strokes: Stroke[]) => setPainted({ file, strokes })
  const [brush, setBrush] = useState(0.07)
  const draft = useDraft("image-retouch")
  const [dropped, setDropped] = useState<number>()
  const stored =
    strokes.length === 0 &&
    draft.settings.source === file &&
    dropped !== draft.id
      ? draft.settings.mask
      : undefined

  // The new version opens by itself, if its original is still what is open
  // and nothing else has been started on it.
  const [awaited, setAwaited] = useState<{ file: string; id: string }>()
  const finished =
    awaited?.file === file && strokes.length === 0
      ? versions?.find(
          (job) => job.id === awaited.id && job.status === "completed"
        )?.outputs[0]?.key
      : undefined
  useEffect(() => {
    if (finished) show(finished, tool)
  }, [finished, tool])

  function started(job: Job) {
    setAwaited({ file, id: job.id })
    setStrokes(NO_STROKES)
  }

  if (failed || broken === fileUrl(file) || media === "audio") return <Gone />

  const ratio = measured[url]
    ? measured[url].width / measured[url].height
    : picture
      ? picture.width / picture.height
      : 1
  const label = current?.settings.prompt || "The file being edited"

  return (
    <StudioLayout>
      <Rail>
        <ToolPicker
          media={media}
          value={tool}
          onValueChange={(next) => {
            setComparing(undefined)
            show(file, next)
          }}
        />
        {tool === "sound" ? (
          <SoundForm
            file={file}
            picture={picture}
            // The original plays the way it is.
            video={before ? null : video}
            onStarted={started}
          />
        ) : tool === "captions" ? (
          <CaptionsForm
            file={file}
            picture={picture}
            video={before ? null : video}
            current={current}
            onStarted={started}
          />
        ) : media === "video" && tool !== "area" ? (
          <VideoRetouchForm
            tool={tool}
            file={file}
            picture={picture}
            onStarted={started}
          />
        ) : (
          <ImageRetouchForm
            tool={tool}
            file={file}
            picture={picture}
            painting={{
              strokes,
              stored,
              brush,
              onBrushChange: setBrush,
              onUndo: () => setStrokes(strokes.slice(0, -1)),
              onClear: () => {
                setStrokes(NO_STROKES)
                setDropped(draft.id)
              },
            }}
            onStarted={started}
          />
        )}
      </Rail>

      {/* On phones the picture comes first, then what to do with it. */}
      <Panel className="max-lg:order-first">
        <PanelHeader className="gap-2">
          <div className="flex min-w-0 flex-col gap-px">
            <h1 className="truncate font-heading text-lg/5.5 font-bold uppercase">
              {current ? describeJob(current).title : "Original"}
            </h1>
            {current && (
              <p className="truncate text-xs/4 text-muted-foreground">
                {current.settings.prompt || formatTimestamp(current.createdAt)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {source && (
              <Toggle
                variant="outline"
                pressed={before}
                onPressedChange={(pressed) =>
                  setComparing(pressed ? file : undefined)
                }
                className="rounded-md text-[13px] aria-pressed:border-primary"
              >
                Before
              </Toggle>
            )}
            {current && (
              <>
                <FavoriteButton job={current} index={0} />
                <JobMenu job={current} />
              </>
            )}
            <Link
              href={editPath()}
              className={cn(
                buttonVariants({ variant: "secondary" }),
                "rounded-md text-[13px] font-semibold max-sm:w-8 max-sm:px-0"
              )}
            >
              <FolderOpenIcon aria-hidden="true" className="sm:hidden" />
              <span className="max-sm:sr-only">Other file</span>
            </Link>
          </div>
        </PanelHeader>

        <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-4 [container-type:size] max-lg:h-[52dvh] max-lg:flex-none">
          {/* As large as fits, at the picture's own shape: what is painted
              over it has to lie exactly on it. */}
          <div
            style={{ "--ratio": ratio } as React.CSSProperties}
            className="relative aspect-(--ratio) w-[min(100cqw,calc(100cqh*var(--ratio)))] overflow-clip rounded-[14px] bg-black"
          >
            {media === "video" ? (
              <VideoPlayer
                key={url}
                src={url}
                label={label}
                onReady={(video) => {
                  const {
                    videoWidth: width,
                    videoHeight: height,
                    duration,
                  } = video
                  measure(url, { width, height, duration })
                  setVideo(video)
                }}
                onError={() => setBroken(url)}
                className="size-full"
              />
            ) : (
              // Served through a signed redirect, which the image optimizer cannot follow.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={url}
                src={url}
                alt={label}
                draggable={false}
                onLoad={({ currentTarget: image }) =>
                  measure(url, {
                    width: image.naturalWidth,
                    height: image.naturalHeight,
                  })
                }
                onError={() => setBroken(url)}
                className="size-full object-contain"
              />
            )}
            {!measured[url] && (
              <Spinner className="absolute top-1/2 left-1/2 size-8 -translate-1/2 text-muted-foreground" />
            )}
            {tool === "area" && picture && !before && (
              <>
                {stored && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fileUrl(stored)}
                    alt=""
                    className="pointer-events-none absolute inset-0 size-full opacity-55 mix-blend-screen"
                  />
                )}
                <MaskPainter
                  ratio={ratio}
                  size={brush}
                  strokes={strokes}
                  onChange={setStrokes}
                />
              </>
            )}
          </div>
        </div>

        {line && (
          <VersionStrip
            versions={line}
            current={currentId}
            onOpen={(next) => show(next, tool)}
          />
        )}
      </Panel>
    </StudioLayout>
  )
}

function Room() {
  const params = useSearchParams()
  const { isLoaded, isSignedIn, openSignIn } = useAuth()
  const file = params.get("file")
  const asked = params.get("tool")

  if (!file) return <Entrance tool={asked} />
  if (!isLoaded) return <Loading />
  if (!isSignedIn) {
    return (
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyTitle className="font-heading font-bold uppercase">
            Sign in to go on
          </EmptyTitle>
          <EmptyDescription>
            This file belongs to an organization.
          </EmptyDescription>
        </EmptyHeader>
        <Button onClick={openSignIn}>Sign in</Button>
      </Empty>
    )
  }

  const tools = editTools(mediaOfFile(file))
  const tool = tools.find((candidate) => candidate.id === asked) ?? tools[0]
  return <Workbench file={file} tool={tool.id} />
}

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <Spinner className="size-8 text-muted-foreground" />
    </div>
  )
}

/**
 * The editing room: one image or video, the tools that change it, and every
 * version made of it. The address says which file and tool are open, so any
 * other screen can link to it.
 */
export function EditRoom() {
  return (
    <Suspense fallback={<Loading />}>
      <Room />
    </Suspense>
  )
}
