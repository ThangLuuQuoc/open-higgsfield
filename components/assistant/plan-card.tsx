"use client"

import { useState } from "react"
import {
  AudioLinesIcon,
  CheckIcon,
  ClipboardListIcon,
  ImageIcon,
  MegaphoneIcon,
  PackageIcon,
  PencilIcon,
  SparkleIcon,
  SpeechIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react"

import { ClipPlayer } from "@/components/audio/clip-player"
import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { GenerateButton } from "@/components/studio/generate-button"
import { JobMenu } from "@/components/studio/job-menu"
import { OptionSelect } from "@/components/studio/option-select"
import { RunStatus } from "@/components/studio/run-status"
import { ComposerPrompt, pillSelectClass } from "@/components/studios/composer"
import { GenerationCard } from "@/components/studios/studio-generations"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useElements } from "@/lib/element-store"
import { readMentions, type StudioElement } from "@/lib/mentions"
import type { Plan, PlanItem, PlanKind, PlanSettings } from "@/lib/assistant"
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_MAX_COUNT,
  MARKETING_DURATIONS,
  SPEECH_MAX_CHARS,
  getImageModel,
  getLipsyncModel,
  getSpeechModel,
  getStudioModel,
  getVideoModel,
  voiceName,
  lipsyncDurations,
  type VideoModel,
} from "@/lib/catalog"
import { callElements, creditCost, type Job } from "@/lib/generation"
import { fileUrl } from "@/lib/media"
import {
  LIPSYNC_VOICES,
  MARKETING_ASPECT_RATIOS,
  findChoice,
  getAdFormat,
  getProductMode,
  lipsyncMaxChars,
} from "@/lib/studios"
import { cn } from "@/lib/utils"

/** How long a prompt may be where it is not 4000 characters. */
const PROMPT_MAX: Partial<Record<PlanKind, number>> = {
  audio: SPEECH_MAX_CHARS,
  marketing: 2000,
  product: 2000,
}

const ICONS: Record<PlanKind, LucideIcon> = {
  image: ImageIcon,
  video: VideoIcon,
  product: PackageIcon,
  marketing: MegaphoneIcon,
  lipsync: SpeechIcon,
  audio: AudioLinesIcon,
}

/** The model that makes it, and the facts that decide what it looks like. */
function factsOf(settings: PlanSettings): string[] {
  switch (settings.kind) {
    case "image":
    case "product":
      return [
        settings.kind === "product"
          ? (getProductMode(settings.mode)?.name ?? "Product photo")
          : "Image",
        getImageModel(settings.model)?.name ?? settings.model,
        settings.aspectRatio,
        ...(settings.count > 1 ? [`${settings.count} images`] : []),
      ]
    case "audio":
      return [
        "Voiceover",
        voiceName(settings),
        getSpeechModel(settings.model)?.name ?? settings.model,
      ]
    default:
      return [
        settings.kind === "video"
          ? "Video"
          : settings.kind === "marketing"
            ? `${getAdFormat(settings.format)?.name ?? ""} ad`
            : `Talking clip, ${findChoice(LIPSYNC_VOICES, settings.voice)?.name.toLowerCase()}`,
        videoModelOf(settings)?.name ?? "",
        `${settings.duration}s`,
        settings.aspectRatio,
        settings.resolution,
      ]
  }
}

function videoModelOf(settings: PlanSettings): VideoModel | undefined {
  if (settings.kind === "video") return getVideoModel(settings.model)
  if (settings.kind === "marketing") return getStudioModel(settings.model)
  if (settings.kind === "lipsync") return getLipsyncModel(settings.model)
}

/** Whether it gets the shape of the picture it opens on, whatever is asked. */
function takesShape(settings: PlanSettings) {
  return (
    (settings.kind === "lipsync" ||
      (settings.kind === "video" && settings.startFrame !== undefined)) &&
    videoModelOf(settings)?.adaptiveRatio === true
  )
}

/** The pictures it works from. */
function picturesOf(settings: PlanSettings): string[] {
  const own =
    settings.kind === "image"
      ? settings.references
      : settings.kind === "video"
        ? [settings.startFrame, settings.endFrame]
        : settings.kind === "product" || settings.kind === "marketing"
          ? settings.products
          : settings.kind === "lipsync"
            ? [settings.portrait]
            : []
  const called = "elements" in settings ? (settings.elements ?? []) : []
  return [...own, ...called.map(({ images }) => images[0])].filter(
    (key) => key !== undefined
  )
}

/** The choices a member most often changes; the rest is asked for in words. */
function Options({
  settings,
  onChange,
}: {
  settings: PlanSettings
  onChange: (change: object) => void
}) {
  if (settings.kind === "audio") return null
  const model = videoModelOf(settings)
  const ratios: readonly string[] =
    settings.kind === "marketing"
      ? MARKETING_ASPECT_RATIOS
      : (model?.aspectRatios ?? IMAGE_ASPECT_RATIOS)
  const durations: readonly number[] = !model
    ? []
    : settings.kind === "marketing"
      ? MARKETING_DURATIONS
      : settings.kind === "lipsync"
        ? lipsyncDurations(model)
        : (settings.elements?.length && model.references.durations) ||
          model.durations

  return (
    <div className="flex flex-wrap gap-1.5">
      {!takesShape(settings) && (
        <OptionSelect
          label="Shape"
          value={settings.aspectRatio as string}
          options={ratios.map((value) => ({ value, label: value }))}
          onValueChange={(aspectRatio) => onChange({ aspectRatio })}
          className={pillSelectClass}
        />
      )}
      {"duration" in settings && (
        <OptionSelect
          label="Length"
          value={settings.duration}
          options={durations.map((value) => ({ value, label: `${value}s` }))}
          onValueChange={(duration) => onChange({ duration })}
          className={pillSelectClass}
        />
      )}
      {"resolution" in settings && model && (
        <OptionSelect
          label="Resolution"
          value={settings.resolution as string}
          options={model.resolutions.map((value) => ({ value, label: value }))}
          onValueChange={(resolution) => onChange({ resolution })}
          className={pillSelectClass}
        />
      )}
      {"count" in settings && (
        <OptionSelect
          label="Images"
          value={settings.count}
          options={Array.from({ length: IMAGE_MAX_COUNT }, (_, index) => ({
            value: index + 1,
            label: index === 0 ? "1 image" : `${index + 1} images`,
          }))}
          onValueChange={(count) => onChange({ count })}
          className={pillSelectClass}
        />
      )}
    </div>
  )
}

/**
 * A part as the member changed it: with whom its prompt calls by now, which is
 * part of the price, and why it cannot be made like that, if it cannot.
 */
function changed(
  draft: PlanSettings,
  saved: StudioElement[]
): { settings: PlanSettings; problem: string | null } {
  const bare = { ...draft, elements: undefined } as PlanSettings
  const { called } = readMentions(draft.prompt, saved)
  const { settings, problem } = callElements(bare, called)
  return {
    settings,
    problem: problem ?? problemOf(draft),
  }
}

function problemOf(settings: PlanSettings) {
  const { kind, prompt } = settings
  if (!prompt.trim() && kind !== "product" && kind !== "marketing") {
    return "Write what to make."
  }
  if (
    kind === "lipsync" &&
    prompt.length > lipsyncMaxChars(settings.duration)
  ) {
    return `That is too long to say in ${settings.duration} seconds.`
  }
  return null
}

function Editor({
  settings,
  problem,
  onChange,
}: {
  settings: PlanSettings
  problem: string | null
  onChange: (settings: PlanSettings) => void
}) {
  const change = (part: object) =>
    onChange({ ...settings, ...part } as PlanSettings)
  const mentions = useMentions(settings.prompt, (prompt) => change({ prompt }))

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
      <ComposerPrompt
        {...mentions.field}
        maxLength={PROMPT_MAX[settings.kind] ?? 4000}
        aria-label={
          settings.kind === "lipsync" || settings.kind === "audio"
            ? "What is said"
            : "Prompt"
        }
        className="max-h-60"
      />
      {mentions.list}
      <CalledElements mentions={mentions} problem={problem} />
      <div className="flex flex-wrap items-center gap-1.5">
        {settings.kind !== "lipsync" && settings.kind !== "audio" && (
          <MentionButton onStart={mentions.start} />
        )}
        <Options settings={settings} onChange={change} />
      </div>
    </div>
  )
}

/** What the member did to a part. Without `edited` it is as it was proposed. */
type Draft = { edited?: PlanSettings; chosen: boolean }

/** A part that is not started: ticked, it is made with the others. */
function Part({
  item,
  draft,
  settings,
  problem,
  onChange,
}: {
  item: PlanItem
  draft: Draft
  /** What will be made. */
  settings: PlanSettings
  problem: string | null
  onChange: (draft: Draft) => void
}) {
  const [editing, setEditing] = useState(false)
  const { chosen } = draft
  const Icon = ICONS[settings.kind]
  const pictures = picturesOf(settings)

  return (
    <li className="flex flex-col gap-2.5 py-3">
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={chosen}
          aria-label={item.title}
          onClick={() => onChange({ ...draft, chosen: !chosen })}
          className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-input outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground"
        >
          {chosen && <CheckIcon aria-hidden="true" className="size-3.5" />}
        </button>
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-1.5",
            !chosen && "opacity-50"
          )}
        >
          <p className="flex items-center gap-1.5 text-sm/5 font-semibold">
            <Icon aria-hidden="true" className="size-4 shrink-0 text-soft" />
            {item.title}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {factsOf(settings)
              .filter(Boolean)
              .map((fact) => (
                <li key={fact}>
                  <Badge
                    variant="secondary"
                    className="h-6 rounded-sm bg-muted px-2 text-[11px] text-soft"
                  >
                    {fact}
                  </Badge>
                </li>
              ))}
          </ul>
          {!editing && settings.prompt && (
            <p className="line-clamp-3 text-[13px]/4.75 text-muted-foreground">
              {settings.prompt}
            </p>
          )}
          {pictures.length > 0 && (
            <ul aria-label="Works from" className="flex flex-wrap gap-1.5">
              {pictures.map((key, index) => (
                <li key={`${index}-${key}`}>
                  {/* Served through a signed redirect, which the image optimizer cannot follow. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl(key)}
                    alt=""
                    loading="lazy"
                    className="size-11 rounded-md object-cover"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="flex items-center gap-1 text-[13px] font-semibold">
            <SparkleIcon aria-hidden="true" className="size-3 fill-current" />
            {creditCost(settings).toLocaleString()}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={editing ? "Done editing" : `Edit ${item.title}`}
            aria-expanded={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? <CheckIcon /> : <PencilIcon />}
          </Button>
        </div>
      </div>
      {!editing && problem && (
        <p role="alert" className="pl-8 text-xs/4.5 text-destructive">
          {problem}
        </p>
      )}
      {editing && (
        <Editor
          settings={settings}
          problem={problem}
          onChange={(edited) => onChange({ ...draft, edited })}
        />
      )}
    </li>
  )
}

/** A voiceover, which has nothing to look at. */
function AudioResult({ job, name }: { job: Job; name: string }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3.5">
      {job.status === "completed" && job.outputs[0] ? (
        <>
          <ClipPlayer src={job.outputs[0].url} label={name} />
          <JobMenu job={job} />
        </>
      ) : job.status === "error" ? (
        <p className="text-[13px]/4.75 text-muted-foreground">
          {job.error} Your credits were refunded.
        </p>
      ) : (
        <RunStatus job={job}>
          {({ step, lost }) => (
            <p className="flex items-center gap-2.5 text-[13px]/4.75">
              {!lost && <Spinner className="text-primary" />}
              {lost
                ? "Lost the connection. Reload to check on it again."
                : (step ?? "Starting")}
            </p>
          )}
        </RunStatus>
      )}
    </li>
  )
}

/**
 * What the assistant proposes, for the member to go over, change and start,
 * and in place of each part, once it was started, what came of it.
 */
export function PlanCard({
  chatId,
  plan,
  jobs,
  replaced,
}: {
  chatId: string
  plan: Plan
  jobs: Job[]
  /** Whether a later plan took its place, so that nothing is made twice. */
  replaced: boolean
}) {
  const saved = useElements()
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [opened, setOpened] = useState(false)

  const jobOf = (item: PlanItem) =>
    jobs.find(({ planItemId }) => planItemId === item.id)
  const started = plan.items.flatMap((item) => {
    const job = jobOf(item)
    return job ? [{ item, job }] : []
  })
  const left = plan.items
    .filter((item) => !jobOf(item))
    .map((item) => {
      const draft = drafts[item.id] ?? { chosen: true }
      return {
        item,
        draft,
        ...(draft.edited
          ? changed(draft.edited, saved ?? [])
          : { settings: item.settings, problem: null }),
      }
    })
  const chosen = left.filter(({ draft }) => draft.chosen)
  const ready = chosen.every(({ problem }) => !problem)
  const cost = chosen.reduce(
    (sum, { settings }) => sum + creditCost(settings),
    0
  )

  return (
    <div className="flex flex-col gap-3">
      {left.length > 0 && replaced && !opened && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setOpened(true)}
          className="self-start text-muted-foreground"
        >
          <ClipboardListIcon data-icon="inline-start" />
          Earlier plan: {plan.title}
        </Button>
      )}
      {left.length > 0 && (!replaced || opened) && (
        <section
          aria-label={plan.title}
          className="rounded-xl border bg-card px-4 pt-3.5 pb-4"
        >
          <h3 className="flex items-center gap-2 font-heading text-sm/4.5 font-bold uppercase">
            <ClipboardListIcon aria-hidden="true" className="size-4" />
            {plan.title}
          </h3>
          <ul className="divide-y">
            {left.map(({ item, ...part }) => (
              <Part
                key={item.id}
                item={item}
                {...part}
                onChange={(draft) =>
                  setDrafts((current) => ({ ...current, [item.id]: draft }))
                }
              />
            ))}
          </ul>
          <GenerateButton
            batch={
              ready
                ? chosen.map(({ item, settings }) => ({
                    settings,
                    plan: { id: chatId, item: item.id },
                  }))
                : []
            }
            estimate={cost}
            label={
              chosen.length === 1 ? "Make it" : `Make these ${chosen.length}`
            }
            className="pt-1"
          />
        </section>
      )}
      {started.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3">
          {started.map(({ item, job }) =>
            job.settings.kind === "audio" ? (
              <AudioResult key={job.id} job={job} name={item.title} />
            ) : (
              <GenerationCard key={job.id} job={job} name={item.title} />
            )
          )}
        </ul>
      )}
    </div>
  )
}
