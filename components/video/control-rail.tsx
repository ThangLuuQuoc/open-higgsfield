"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { PencilIcon, SparklesIcon, Volume1Icon, VolumeXIcon } from "lucide-react"

import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { Rail } from "@/components/studio/studio-layout"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { SaverRow } from "@/components/studio/saver-switch"
import { UploadSlot } from "@/components/studio/upload-slot"
import { buttonVariants } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Toggle } from "@/components/ui/toggle"
import { RailTabs } from "@/components/video/rail-tabs"
import {
  DEFAULT_RESOLUTION,
  DEFAULT_VIDEO_MODEL,
  VIDEO_MODELS,
  saverVideoModel,
  toCredits,
  type AspectRatio,
  type Resolution,
} from "@/lib/catalog"
import { useDraft, type DraftSettings } from "@/lib/draft"
import {
  callElements,
  creditCost,
  refusesFrames,
  type VideoSettings,
} from "@/lib/generation"
import { useSaving } from "@/lib/saver"
import { storedFile, type Upload } from "@/lib/upload"
import { useSelectedPreset } from "@/lib/video-draft"
import { cn, keep } from "@/lib/utils"

const promptToggleClass =
  "rounded-md bg-secondary text-xs font-semibold text-foreground aria-pressed:bg-secondary"

/** The generation controls shared by every Create Video screen. */
export function ControlRail() {
  const draft = useDraft("video")
  return <ControlForm key={draft.id} draft={draft.settings} />
}

function ControlForm({ draft }: { draft: DraftSettings<"video"> }) {
  const router = useRouter()
  const preset = useSelectedPreset()
  const [prompt, setPrompt] = useState(draft.prompt ?? "")
  const [enhance, setEnhance] = useState(draft.enhance ?? true)
  const [audio, setAudio] = useState(draft.audio ?? true)
  const saving = useSaving()
  const [pickedId, setModelId] = useState(
    keep(
      VIDEO_MODELS.map((candidate) => candidate.id),
      draft.model ?? DEFAULT_VIDEO_MODEL
    )
  )
  const [pickedDuration, setDuration] = useState(draft.duration ?? 5)
  const [pickedRatio, setAspectRatio] = useState<AspectRatio>(
    draft.aspectRatio ?? "16:9"
  )
  const [pickedResolution, setResolution] = useState<Resolution>(
    draft.resolution ?? DEFAULT_RESOLUTION
  )
  const [startFrame, setStartFrame] = useState<Upload | null>(() =>
    draft.startFrame ? storedFile(draft.startFrame) : null
  )
  const [endFrame, setEndFrame] = useState<Upload | null>(() =>
    draft.endFrame ? storedFile(draft.endFrame) : null
  )

  const mentions = useMentions(prompt, setPrompt)

  const model = saving
    ? saverVideoModel(VIDEO_MODELS, {
        frames: startFrame ? (endFrame ? 2 : 1) : 0,
        references: mentions.called.length > 0,
      })
    : VIDEO_MODELS.find((candidate) => candidate.id === pickedId)!
  const duration = keep(model.durations, pickedDuration)
  const aspectRatio = keep(model.aspectRatios, pickedRatio)
  const resolution = saving
    ? model.resolutions[0]
    : keep(model.resolutions, pickedResolution)
  const sounds = audio && !model.silent

  const takesEndFrame = saving || model.frames === "start-and-end"
  const unreadable = refusesFrames(model, [startFrame?.key, endFrame?.key])

  function changeModel(id: string) {
    const next = VIDEO_MODELS.find((candidate) => candidate.id === id)!
    setModelId(id)
    if (next.frames !== "start-and-end") setEndFrame(null)
  }

  const base: VideoSettings = {
    kind: "video",
    prompt,
    model: model.id,
    preset: preset.slug,
    duration,
    aspectRatio,
    resolution,
    audio: sounds,
    enhance,
    startFrame: startFrame?.key,
    // An end frame only counts once there is a start frame to pair it with.
    endFrame: startFrame ? endFrame?.key : undefined,
  }
  const { settings, problem } = callElements(base, mentions.called)

  return (
    <Rail>
      <RailTabs />

      <div className="on-media relative flex h-29.5 shrink-0 flex-col justify-end overflow-clip rounded-xl px-3.5 py-3">
        <Image
          src={preset.image}
          alt=""
          fill
          sizes="320px"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-r from-background/85 via-background/20 to-transparent" />
        <p className="relative font-heading text-lg/5.5 font-bold tracking-[-0.01em] text-primary uppercase">
          {preset.name}
        </p>
        <p className="relative text-xs/4.5 text-soft">Camera preset</p>
        <Link
          href="/video/presets"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "absolute top-2.5 right-2.5 h-6.5 gap-1.5 rounded-md border-input bg-background/70 text-xs font-semibold"
          )}
        >
          <PencilIcon data-icon="inline-start" />
          Change
        </Link>
      </div>

      <div className="flex shrink-0 gap-2 rounded-xl border bg-card p-2">
        <UploadSlot
          kind="image"
          label="Start frame"
          optional
          value={startFrame}
          onChange={setStartFrame}
          className="h-26 flex-1"
        />
        <UploadSlot
          kind="image"
          label={takesEndFrame ? "End frame" : "Not on this model"}
          optional={takesEndFrame}
          // The last frame needs a first one, and a model that takes both.
          disabled={!takesEndFrame || !startFrame}
          value={endFrame}
          onChange={setEndFrame}
          className="h-26 flex-1"
        />
      </div>

      {unreadable && (
        <p role="alert" className="shrink-0 text-xs/4.5 text-destructive">
          {model.name} reads JPEG and PNG frames only. Use another image or
          another model.
        </p>
      )}

      <InputGroup className="min-h-42 shrink-0 rounded-xl">
        <InputGroupAddon align="block-start" className="px-3 pt-3">
          <Label htmlFor="prompt" className="text-xs/4 text-muted-foreground">
            Prompt
          </Label>
        </InputGroupAddon>
        <InputGroupTextarea
          id="prompt"
          {...mentions.field}
          placeholder="Describe your video, like “A woman walking through a neon-lit city”. Type @ to bring in a character."
          className="px-3 py-1.5 text-sm/5.25 placeholder:text-faint md:text-sm/5.25"
        />
        <InputGroupAddon align="block-end" className="gap-1.5 px-3 pb-3">
          <Toggle
            size="sm"
            pressed={enhance}
            onPressedChange={setEnhance}
            aria-label="Enhance the prompt"
            className={cn(promptToggleClass, !enhance && "text-muted-foreground")}
          >
            <SparklesIcon className={cn(enhance && "fill-primary text-primary")} />
            {enhance ? "Enhance on" : "Enhance off"}
          </Toggle>
          <Toggle
            size="sm"
            pressed={sounds}
            disabled={model.silent}
            onPressedChange={setAudio}
            aria-label="Generate audio"
            className={cn(promptToggleClass, !sounds && "text-muted-foreground")}
          >
            {sounds ? <Volume1Icon /> : <VolumeXIcon />}
            {model.silent ? "No audio" : sounds ? "Audio on" : "Audio off"}
          </Toggle>
          <MentionButton
            onStart={mentions.start}
            className="ml-auto size-7 rounded-md"
          />
        </InputGroupAddon>
      </InputGroup>
      {mentions.list}
      <CalledElements mentions={mentions} problem={problem} />

      <OptionSelect
        stacked
        label="Model"
        disabled={saving}
        value={model.id}
        onValueChange={changeModel}
        options={VIDEO_MODELS.map((candidate) => ({
          value: candidate.id,
          label: candidate.name,
          description: candidate.description,
          price: {
            prefix: "from",
            credits: toCredits(
              candidate.durations[0] *
                candidate.usdPerSecond(candidate.resolutions[0], false)
            ),
          },
        }))}
      />

      <div className="grid shrink-0 grid-cols-3 gap-2">
        <OptionSelect
          label="Duration"
          value={duration}
          onValueChange={setDuration}
          options={model.durations.map((value) => ({ value, label: `${value}s` }))}
        />
        <OptionSelect
          label="Aspect ratio"
          value={aspectRatio}
          onValueChange={setAspectRatio}
          options={model.aspectRatios.map((value) => ({ value, label: value }))}
        />
        <OptionSelect
          label="Resolution"
          disabled={saving}
          value={resolution}
          onValueChange={setResolution}
          options={model.resolutions.map((value) => ({ value, label: value }))}
        />
      </div>

      <SaverRow
        note={
          model.silent
            ? "The cheapest clip there is, without sound."
            : "The cheapest model for this clip."
        }
      />
      <GenerateButton
        settings={prompt.trim() && !unreadable && !problem ? settings : null}
        estimate={creditCost(settings)}
        onStarted={() => router.push("/video/history")}
      />
    </Rail>
  )
}
