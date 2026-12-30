"use client"

import { useState } from "react"
import {
  AtSignIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  FolderIcon,
  ScalingIcon,
  Share2Icon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import { ElementDialog } from "@/components/elements/element-dialogs"
import { FolderNameDialog } from "@/components/library/folder-dialogs"
import { describeJob } from "@/components/studio/describe-job"
import { FavoriteButton } from "@/components/studio/favorite-button"
import { FolderMenuItems } from "@/components/studio/folder-menu"
import { ShareDialog } from "@/components/studio/share-dialog"
import { UpscaleDialog } from "@/components/studio/upscale-dialog"
import {
  canBeElement,
  canUpscale,
  useJobActions,
  type JobAction,
} from "@/components/studio/use-job-actions"
import { VideoPlayer } from "@/components/studio/video-player"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatCredits } from "@/lib/catalog"
import { moveJob, useFolders } from "@/lib/folder-store"
import type { Job } from "@/lib/generation"
import { removeJob } from "@/lib/jobs"
import { mediaOf } from "@/lib/media"
import { outputName } from "@/lib/montage"
import { cn } from "@/lib/utils"

function parseRatio(ratio: string) {
  const [width, height] = ratio.split(":").map(Number)
  return width && height ? width / height : 16 / 9
}

function CopyPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false)

  return (
    <Button
      variant="ghost"
      size="xs"
      onClick={async () => {
        await navigator.clipboard.writeText(prompt)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className="-mr-1.5 text-soft"
    >
      {copied ? (
        <CheckIcon data-icon="inline-start" />
      ) : (
        <CopyIcon data-icon="inline-start" />
      )}
      {copied ? "Copied" : "Copy"}
    </Button>
  )
}

function ActionButton({
  label,
  icon: Icon,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; icon: LucideIcon }) {
  return (
    <Button
      variant="secondary"
      className="h-10 min-w-0 justify-start rounded-[10px] px-3 text-[13px] font-semibold"
      {...props}
    >
      <Icon data-icon="inline-start" />
      <span className="truncate">{label}</span>
    </Button>
  )
}

/** What one result can be turned into, and where it is kept. */
function Actions({
  job,
  index,
  onLeave,
}: {
  job: Job
  index: number
  /** Called as an action goes to another screen; this one stays mounted. */
  onLeave: () => void
}) {
  const { uses, moreUses, recreate } = useJobActions(job, index)
  const folders = useFolders()
  const folder = folders.find((candidate) => candidate.id === job.folderId)
  const [upscaling, setUpscaling] = useState(false)
  const [naming, setNaming] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [sharing, setSharing] = useState(false)
  const outputType = job.outputs[index]?.contentType ?? ""
  const shareable =
    outputType.startsWith("image/") || outputType.startsWith("video/")

  const start = (action: JobAction) => () => {
    onLeave()
    action.run()
  }

  return (
    <section aria-label="Actions" className="grid grid-cols-2 gap-2">
      {uses.map((action) => (
        <ActionButton
          key={action.label}
          label={action.label}
          icon={action.icon}
          onClick={start(action)}
        />
      ))}
      {canUpscale(job, index) && (
        <ActionButton
          label="Upscale"
          icon={ScalingIcon}
          onClick={() => setUpscaling(true)}
        />
      )}
      {canBeElement(job, index) && (
        <ActionButton
          label="Save as element"
          icon={AtSignIcon}
          onClick={() => setKeeping(true)}
        />
      )}
      {recreate && (
        <ActionButton
          label={recreate.label}
          icon={recreate.icon}
          onClick={start(recreate)}
        />
      )}
      {moreUses.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<ActionButton label="Use it in" icon={ChevronDownIcon} />}
          />
          <DropdownMenuContent className="w-60">
            <DropdownMenuGroup>
              {moreUses.map((action) => (
                <DropdownMenuItem key={action.label} onClick={start(action)}>
                  <action.icon />
                  {action.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {shareable && (
        <ActionButton
          label="Share"
          icon={Share2Icon}
          onClick={() => setSharing(true)}
        />
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <ActionButton label={folder?.name ?? "Add to folder"} icon={FolderIcon} />
          }
        />
        <DropdownMenuContent className="w-56">
          <FolderMenuItems job={job} onNew={() => setNaming(true)} />
        </DropdownMenuContent>
      </DropdownMenu>

      <ShareDialog
        generationId={job.id}
        output={index}
        open={sharing}
        onOpenChange={setSharing}
      />

      <UpscaleDialog
        job={job}
        index={index}
        open={upscaling}
        onOpenChange={setUpscaling}
        onStarted={onLeave}
      />
      <ElementDialog
        picture={job.outputs[index]?.key}
        open={keeping}
        onOpenChange={setKeeping}
      />
      <FolderNameDialog
        open={naming}
        onOpenChange={setNaming}
        onDone={(created) => void moveJob(job, created.id)}
      />
    </section>
  )
}

const stepClass = "size-11 shrink-0 rounded-full max-lg:absolute max-lg:top-1/2 max-lg:z-10 max-lg:-translate-y-1/2 max-lg:bg-background/60"

type MediaViewerProps = {
  job: Job
  /** Which of the job's outputs to show; null keeps the viewer closed. */
  index: number | null
  onIndexChange: (index: number | null) => void
}

/**
 * Opens one generated video or image over the page: the media on the left
 * with its own controls, and what made it on the right.
 */
export function MediaViewer({ job, index, onIndexChange }: MediaViewerProps) {
  const { title, type, ratio, details } = describeJob(job)
  // The requested ratio until the media reports its own.
  const [measured, setMeasured] = useState<{ url: string; ratio: number }>()

  const count = job.outputs.length
  const output = index === null ? undefined : job.outputs[index]
  const isImage = mediaOf(job.settings.kind) === "image"
  const noun = isImage ? "image" : "video"
  const name =
    job.settings.kind === "montage" && index !== null
      ? outputName(job.settings, index)
      : null
  const shown =
    output && measured?.url === output.url ? measured.ratio : parseRatio(ratio)

  const step = (by: number) =>
    index !== null && onIndexChange((index + by + count) % count)

  return (
    <Dialog
      open={output !== undefined}
      onOpenChange={(open) => {
        if (!open) onIndexChange(null)
      }}
    >
      <DialogContent
        showCloseButton={false}
        onKeyDown={(event) => {
          if (!isImage || count < 2) return
          if (event.key === "ArrowLeft") step(-1)
          if (event.key === "ArrowRight") step(1)
        }}
        className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-background/85 p-0 ring-0 sm:max-w-none lg:flex-row"
      >
        {output && (
          <>
            <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center gap-4 p-4 max-lg:pt-16 lg:px-10">
              {count > 1 && (
                <Button
                  variant="secondary"
                  size="icon-lg"
                  aria-label={`Previous ${noun}`}
                  onClick={() => step(-1)}
                  className={cn(stepClass, "max-lg:left-6")}
                >
                  <ChevronLeftIcon />
                </Button>
              )}

              <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3.5">
                {/* As large as fits the height it is given, at the media's own shape. */}
                <div
                  style={{ "--ratio": shown } as React.CSSProperties}
                  className="aspect-(--ratio) w-[min(100%,calc((55dvh-5rem)*var(--ratio)))] overflow-clip rounded-[14px] bg-black lg:w-[min(100%,calc((100dvh-7.5rem)*var(--ratio)))]"
                >
                  {isImage ? (
                    // Served through a signed redirect, which the image optimizer cannot follow.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={output.url}
                      src={output.url}
                      alt={job.settings.prompt}
                      onLoad={(event) => {
                        const image = event.currentTarget
                        setMeasured({
                          url: output.url,
                          ratio: image.naturalWidth / image.naturalHeight,
                        })
                      }}
                      className="size-full object-contain"
                    />
                  ) : (
                    <VideoPlayer
                      key={output.url}
                      src={output.url}
                      label={job.settings.prompt || title}
                      autoPlay
                      onReady={(video) =>
                        setMeasured({
                          url: output.url,
                          ratio: video.videoWidth / video.videoHeight,
                        })
                      }
                      className="size-full"
                    />
                  )}
                </div>
                {count > 1 && (
                  <p
                    aria-live="polite"
                    className="flex h-6.5 shrink-0 items-center rounded-full bg-secondary px-2.5 text-xs font-semibold tabular-nums"
                  >
                    {index! + 1} / {count}
                    {name && ` · ${name}`}
                  </p>
                )}
              </div>

              {count > 1 && (
                <Button
                  variant="secondary"
                  size="icon-lg"
                  aria-label={`Next ${noun}`}
                  onClick={() => step(1)}
                  className={cn(stepClass, "max-lg:right-6")}
                >
                  <ChevronRightIcon />
                </Button>
              )}
            </div>

            <aside className="flex min-h-0 shrink-0 flex-col gap-4 border-t bg-panel p-4 max-lg:max-h-[45dvh] lg:w-87 lg:border-t-0 lg:border-l">
              <div className="flex items-center justify-between gap-3 max-lg:pr-0">
                <div className="flex min-w-0 flex-col gap-px">
                  <DialogTitle className="truncate font-sans text-sm/4.5 font-semibold">
                    {title}
                  </DialogTitle>
                  <DialogDescription className="text-xs/4">
                    {type} · {formatCredits(job.credits)}
                  </DialogDescription>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <FavoriteButton job={job} index={index!} variant="ghost" />
                  <DialogClose
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        className="max-lg:fixed max-lg:top-3 max-lg:right-3 max-lg:bg-secondary"
                      />
                    }
                  >
                    <XIcon />
                    <span className="sr-only">Close</span>
                  </DialogClose>
                </div>
              </div>

              <ScrollArea className="min-h-0 flex-1">
                <div className="flex flex-col gap-4">
                  <Actions
                    job={job}
                    index={index!}
                    onLeave={() => onIndexChange(null)}
                  />
                  {job.settings.prompt && (
                    <section className="flex flex-col gap-2.5 rounded-[12px] border bg-card p-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px]/3.5 font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                          Prompt
                        </h3>
                        <CopyPrompt prompt={job.settings.prompt} />
                      </div>
                      <p className="text-[13px]/5 text-foreground/90">
                        {job.settings.prompt}
                      </p>
                    </section>
                  )}
                  <dl className="flex flex-col divide-y rounded-[12px] border bg-card px-3.5 py-1">
                    {details.map((detail) => (
                      <div
                        key={detail.label}
                        className="flex h-10 items-center justify-between gap-4 text-[13px]/4"
                      >
                        <dt className="text-muted-foreground">{detail.label}</dt>
                        <dd className="truncate font-semibold">{detail.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </ScrollArea>

              <div className="flex shrink-0 gap-2 pb-0.75">
                <a
                  href={`${output.url}&download`}
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "h-11 flex-1 rounded-[10px] text-sm font-semibold shadow-[0_3px_0_var(--color-primary-shadow)]"
                  )}
                >
                  <DownloadIcon data-icon="inline-start" />
                  Download
                </a>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    onIndexChange(null)
                    removeJob(job.settings.kind, job.id)
                  }}
                  className="h-11 rounded-[10px] px-4 text-sm font-semibold"
                >
                  <Trash2Icon data-icon="inline-start" />
                  {count > 1 ? `Remove all ${count}` : "Remove"}
                </Button>
              </div>
            </aside>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
