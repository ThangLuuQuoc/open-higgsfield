"use client"

import { useState } from "react"
import { Undo2Icon, Volume1Icon, VolumeXIcon } from "lucide-react"

import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { UploadSlot } from "@/components/studio/upload-slot"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ASPECT_RATIOS,
  DEFAULT_RESOLUTION,
  EDIT_CLIP_SECONDS,
  FILL_MODEL,
  IMAGE_ASPECT_RATIOS,
  RETOUCH_IMAGE_MODELS,
  RETOUCH_VIDEO_MODELS,
  getRetouchImageModel,
  getRetouchVideoModel,
  ratioOf,
  resolutionAround,
  type AspectRatio,
  type ImageAspectRatio,
  type Resolution,
} from "@/lib/catalog"
import { useDraft, type DraftSettings } from "@/lib/draft"
import {
  callElements,
  creditCost,
  isEditable,
  type ImageRetouchSettings,
  type Job,
  type VideoRetouchSettings,
} from "@/lib/generation"
import { StartError } from "@/lib/jobs"
import { exportMask, type Stroke } from "@/lib/mask"
import { LIGHTS, RETOUCH_MAX_REFERENCES, type RetouchTool } from "@/lib/retouch"
import { storedFile, uploadFile, type Upload } from "@/lib/upload"
import { cn, keep } from "@/lib/utils"

/** What is on screen, once it has loaded. */
export type Measured = { width: number; height: number; duration?: number }

/** What was painted on the image, and the brush it is painted with. */
export type Painting = {
  strokes: Stroke[]
  /** File key of the mask of an edit that is being made again. */
  stored?: string
  brush: number
  onBrushChange: (brush: number) => void
  onUndo: () => void
  onClear: () => void
}

const HINTS: Record<RetouchTool, { label: string; placeholder: string }> = {
  person: {
    label: "Who it should be",
    placeholder: "Describe them, or type @ to call a character",
  },
  background: {
    label: "What should be behind",
    placeholder: "Describe the place, or type @ to call one",
  },
  relight: {
    label: "Anything else · Optional",
    placeholder: "The lamp on the left stays on",
  },
  area: {
    label: "What should be there",
    placeholder: "Leave it empty to remove what you marked",
  },
  reframe: {
    label: "What is past the edges · Optional",
    placeholder: "More of the beach, and an empty sky",
  },
}

type Fields = { prompt: string; references: Upload[] }
const EMPTY: Fields = { prompt: "", references: [] }

/** What a tool is told, kept for each of them while the others are looked at. */
function useRequest(
  tool: RetouchTool,
  draft: {
    tool?: RetouchTool
    prompt?: string
    references?: string[]
    light?: string
  }
) {
  const [fields, setFields] = useState<Partial<Record<RetouchTool, Fields>>>(
    () =>
      draft.tool
        ? {
            [draft.tool]: {
              prompt: draft.prompt ?? "",
              references: (draft.references ?? []).map((key) =>
                storedFile(key)
              ),
            },
          }
        : {}
  )
  const [light, setLight] = useState(
    keep(
      LIGHTS.map((candidate) => candidate.id),
      draft.light
    )
  )
  const { prompt, references } = fields[tool] ?? EMPTY
  const change = (patch: Partial<Fields>) =>
    setFields((current) => ({
      ...current,
      [tool]: { ...EMPTY, ...current[tool], ...patch },
    }))
  const setPrompt = (prompt: string) => change({ prompt })

  const mentions = useMentions(prompt, setPrompt)

  return {
    tool,
    prompt,
    setPrompt,
    references,
    setReferences: (references: Upload[]) => change({ references }),
    light,
    setLight,
    mentions,
    /** The part of the settings that is the same for images and clips. */
    settings: {
      prompt: prompt.trim(),
      references: references.map((reference) => reference.key),
      ...(tool === "relight" && { light }),
    },
    /** Whether it says enough for the tools that need to be told something. */
    said:
      tool === "relight" ||
      tool === "reframe" ||
      tool === "area" ||
      prompt.trim() !== "" ||
      references.length > 0,
  }
}

const sectionClass =
  "flex shrink-0 flex-col gap-2 rounded-xl border bg-card p-2.5"

function LightPicker({
  value,
  onValueChange,
}: {
  value: string
  onValueChange: (light: string) => void
}) {
  return (
    <section className={sectionClass}>
      <h2 className="text-xs/4 font-semibold">Light</h2>
      <ToggleGroup
        value={[value]}
        onValueChange={([next]) => next && onValueChange(next as string)}
        spacing={1.5}
        aria-label="Light"
        className="grid w-full grid-cols-2"
      >
        {LIGHTS.map((light) => (
          <ToggleGroupItem
            key={light.id}
            value={light.id}
            className="h-11 min-w-0 justify-start gap-2.5 rounded-[10px] border-[1.5px] border-transparent bg-muted px-2 text-[13px] font-semibold aria-pressed:border-primary aria-pressed:bg-muted"
          >
            <span
              aria-hidden="true"
              style={{ backgroundImage: light.swatch }}
              className="size-7 shrink-0 rounded-[7px]"
            />
            <span className="truncate">{light.name}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  )
}

function ReferencePictures({
  title,
  value,
  onChange,
}: {
  title: string
  value: Upload[]
  onChange: (references: Upload[]) => void
}) {
  return (
    <section className={sectionClass}>
      <div className="flex items-center justify-between text-xs/4">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-faint">
          {value.length} of {RETOUCH_MAX_REFERENCES}
        </span>
      </div>
      <div className="flex gap-2">
        {value.map((reference) => (
          <UploadSlot
            key={reference.key}
            kind="image"
            label="Picture"
            value={reference}
            onChange={() =>
              onChange(value.filter((candidate) => candidate !== reference))
            }
            className="size-16 shrink-0"
          />
        ))}
        {value.length < RETOUCH_MAX_REFERENCES && (
          <UploadSlot
            // A fresh slot after each upload.
            key={value.length}
            kind="image"
            label=""
            value={null}
            onChange={(upload) => upload && onChange([...value, upload])}
            className="size-16 shrink-0 gap-0"
          />
        )}
      </div>
    </section>
  )
}

/** Whether a shape is the one it has already. */
function isSame(ratio: string, picture: Measured | undefined) {
  if (!picture) return false
  return Math.abs(picture.width / picture.height / ratioOf(ratio) - 1) < 0.01
}

function ShapePicker<Ratio extends string>({
  ratios,
  value,
  onValueChange,
  picture,
}: {
  ratios: readonly Ratio[]
  value: Ratio | undefined
  onValueChange: (ratio: Ratio) => void
  picture: Measured | undefined
}) {
  return (
    <section className={sectionClass}>
      <h2 className="text-xs/4 font-semibold">New shape</h2>
      <ToggleGroup
        value={value ? [value] : []}
        onValueChange={([next]) => next && onValueChange(next as Ratio)}
        spacing={1.5}
        aria-label="New shape"
        className="grid w-full grid-cols-3"
      >
        {ratios.map((ratio) => (
          <ToggleGroupItem
            key={ratio}
            value={ratio}
            disabled={isSame(ratio, picture)}
            className="h-17 flex-col justify-end gap-1.5 rounded-[10px] border-[1.5px] border-transparent bg-muted pb-2 text-xs font-semibold aria-pressed:border-primary aria-pressed:bg-muted"
          >
            <span
              aria-hidden="true"
              style={{ aspectRatio: ratioOf(ratio) }}
              className={cn(
                "rounded-[3px] border-[1.5px] border-current",
                ratioOf(ratio) >= 1 ? "w-7" : "h-7"
              )}
            />
            {ratio}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  )
}

function BrushControls({
  painting: { strokes, stored, brush, onBrushChange, onUndo, onClear },
}: {
  painting: Painting
}) {
  const marked = strokes.length > 0 || stored !== undefined

  return (
    <section className={sectionClass}>
      <div className="flex items-center justify-between">
        <h2 className="text-xs/4 font-semibold">Paint over the area</h2>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="xs"
            disabled={strokes.length === 0}
            onClick={onUndo}
          >
            <Undo2Icon data-icon="inline-start" />
            Undo
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={!marked}
            onClick={onClear}
          >
            Clear
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-3 px-1 pb-1">
        <span className="shrink-0 text-xs text-muted-foreground">Brush</span>
        <Slider
          value={[brush]}
          min={0.01}
          max={0.3}
          step={0.005}
          aria-label="Brush size"
          onValueChange={(value) =>
            onBrushChange(Array.isArray(value) ? value[0] : value)
          }
        />
      </div>
    </section>
  )
}

/** The part of the form that says what to change. */
function RequestFields({
  request,
  problem,
}: {
  request: ReturnType<typeof useRequest>
  problem: string | null
}) {
  const { tool, references, light, mentions } = request
  // The model that fills goes by words alone, so nothing can be called there.
  const calls = tool !== "area" && tool !== "reframe"
  const { label, placeholder } = HINTS[tool]

  return (
    <>
      {tool === "relight" && (
        <LightPicker value={light} onValueChange={request.setLight} />
      )}
      {(tool === "person" || tool === "background") && (
        <ReferencePictures
          title={
            tool === "person" ? "Pictures of them" : "Pictures of the place"
          }
          value={references}
          onChange={request.setReferences}
        />
      )}

      <InputGroup className="min-h-24 shrink-0 rounded-xl">
        <InputGroupAddon
          align="block-start"
          className="justify-between px-3 pt-3 text-xs/4"
        >
          <Label
            htmlFor="retouch-prompt"
            className="text-xs/4 text-muted-foreground"
          >
            {label}
          </Label>
          {calls && (
            <MentionButton
              onStart={mentions.start}
              className="size-6 rounded-md"
            />
          )}
        </InputGroupAddon>
        <InputGroupTextarea
          id="retouch-prompt"
          maxLength={4000}
          placeholder={placeholder}
          className="px-3 py-1.5 text-sm/5.25 placeholder:text-faint md:text-sm/5.25"
          {...(calls
            ? mentions.field
            : {
                value: request.prompt,
                onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
                  request.setPrompt(event.target.value),
              })}
        />
      </InputGroup>
      {calls && (
        <>
          {mentions.list}
          <CalledElements mentions={mentions} problem={problem} />
        </>
      )}
    </>
  )
}

type FormProps<Tool extends RetouchTool> = {
  tool: Tool
  /** File key of what is being edited. */
  file: string
  /** Undefined until it has loaded. */
  picture: Measured | undefined
  onStarted: (job: Job) => void
}

type ImageFormProps = FormProps<RetouchTool> & { painting: Painting }

export function ImageRetouchForm(props: ImageFormProps) {
  const draft = useDraft("image-retouch")
  return <ImageForm key={draft.id} draft={draft.settings} {...props} />
}

function ImageForm({
  tool,
  file,
  picture,
  painting,
  onStarted,
  draft,
}: ImageFormProps & { draft: DraftSettings<"image-retouch"> }) {
  const request = useRequest(tool, draft)
  const [modelId, setModelId] = useState(
    keep(
      RETOUCH_IMAGE_MODELS.map((candidate) => candidate.id),
      draft.model
    )
  )
  const [picked, setPicked] = useState<ImageAspectRatio | undefined>(
    draft.aspectRatio
  )

  const model = getRetouchImageModel(modelId)!
  const fills = tool === "area" || tool === "reframe"
  const ratio = picked && !isSame(picked, picture) ? picked : undefined
  const { strokes, stored } = painting

  const base: ImageRetouchSettings = {
    kind: "image-retouch",
    tool,
    ...request.settings,
    source: file,
    model: fills ? FILL_MODEL.id : model.id,
    ...(tool === "area" && { mask: stored }),
    ...(tool === "reframe" && { aspectRatio: ratio }),
  }
  const { settings, problem } = callElements(base, request.mentions.called)
  const ready =
    request.said &&
    !problem &&
    picture &&
    (tool !== "area" || strokes.length > 0 || stored) &&
    (tool !== "reframe" || ratio)

  /** The mask is only a file from the moment it is needed. */
  async function sendMask() {
    try {
      const mask = await uploadFile(await exportMask(strokes, picture!))
      URL.revokeObjectURL(mask.previewUrl)
      return { ...settings, mask: mask.key }
    } catch (cause) {
      throw new StartError(
        cause instanceof Error
          ? cause.message
          : "What you marked was not saved."
      )
    }
  }

  return (
    <>
      {tool === "area" && <BrushControls painting={painting} />}
      {tool === "reframe" && (
        <ShapePicker
          ratios={IMAGE_ASPECT_RATIOS}
          value={ratio}
          onValueChange={setPicked}
          picture={picture}
        />
      )}
      <RequestFields request={request} problem={problem} />

      {!fills && (
        <OptionSelect
          stacked
          label="Model"
          value={model.id}
          onValueChange={setModelId}
          options={RETOUCH_IMAGE_MODELS.map((candidate) => ({
            value: candidate.id,
            label: candidate.name,
            description: candidate.description,
            price: {
              credits: creditCost({ ...settings, model: candidate.id }),
            },
          }))}
        />
      )}

      <GenerateButton
        settings={ready ? settings : null}
        estimate={creditCost(settings)}
        prepare={tool === "area" && strokes.length > 0 ? sendMask : undefined}
        onStarted={onStarted}
      />
    </>
  )
}

type VideoFormProps = FormProps<Exclude<RetouchTool, "area">>

export function VideoRetouchForm(props: VideoFormProps) {
  const draft = useDraft("video-retouch")
  return <VideoForm key={draft.id} draft={draft.settings} {...props} />
}

function VideoForm({
  tool,
  file,
  picture,
  onStarted,
  draft,
}: VideoFormProps & { draft: DraftSettings<"video-retouch"> }) {
  const request = useRequest(tool, draft)
  const [modelId, setModelId] = useState(
    keep(
      RETOUCH_VIDEO_MODELS.map((candidate) => candidate.id),
      draft.model
    )
  )
  const [picked, setPicked] = useState<AspectRatio | undefined>(
    draft.aspectRatio
  )
  const [pickedResolution, setResolution] = useState<Resolution>(
    draft.resolution ?? DEFAULT_RESOLUTION
  )
  const [keepSound, setKeepSound] = useState(draft.keepSound ?? true)

  const model = getRetouchVideoModel(modelId)!
  const resolution = keep(model.resolutions, pickedResolution)
  const ratio = picked && !isSame(picked, picture) ? picked : undefined
  const duration = picture?.duration
  const { min, max } = EDIT_CLIP_SECONDS
  const refused = picture !== undefined && !isEditable(duration)

  const reframes = tool === "reframe"
  const made = {
    kind: "video-retouch" as const,
    tool,
    source: file,
    clipDuration: duration ?? min,
  }
  const base: VideoRetouchSettings = reframes
    ? {
        ...made,
        prompt: "",
        references: [],
        aspectRatio: ratio,
        resolution:
          picture && ratio ? resolutionAround(picture, ratio) : resolution,
        keepSound: true,
      }
    : {
        ...made,
        ...request.settings,
        model: model.id,
        resolution,
        keepSound,
      }
  const { settings, problem } = callElements(base, request.mentions.called)
  const ready =
    request.said &&
    !problem &&
    picture &&
    !refused &&
    (!reframes || ratio)

  return (
    <>
      {reframes ? (
        <>
          <ShapePicker
            ratios={ASPECT_RATIOS}
            value={ratio}
            onValueChange={setPicked}
            picture={picture}
          />
          <p className="text-xs/4.5 text-muted-foreground">
            The clip stays whole and keeps its sound. The rest of the frame is
            the same clip, larger and out of focus.
          </p>
        </>
      ) : (
        <>
          <RequestFields request={request} problem={problem} />

          <OptionSelect
            stacked
            label="Model"
            value={model.id}
            onValueChange={setModelId}
            options={RETOUCH_VIDEO_MODELS.map((candidate) => ({
              value: candidate.id,
              label: candidate.name,
              description: candidate.description,
              price: {
                credits: creditCost({
                  ...settings,
                  model: candidate.id,
                  resolution: keep(candidate.resolutions, resolution),
                }),
              },
            }))}
          />
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <OptionSelect
              label="Resolution"
              value={resolution}
              onValueChange={setResolution}
              options={model.resolutions.map((value) => ({ value, label: value }))}
            />
            <Toggle
              variant="outline"
              pressed={keepSound}
              onPressedChange={setKeepSound}
              aria-label="Keep the sound"
              className="h-10 rounded-[12px] text-[13px] font-semibold"
            >
              {keepSound ? <Volume1Icon /> : <VolumeXIcon />}
              {keepSound ? "Sound kept" : "New sound"}
            </Toggle>
          </div>
        </>
      )}

      {refused && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          This works on clips of {min} to {max} seconds. You can still add sound
          to this one.
        </p>
      )}
      <GenerateButton
        settings={ready ? settings : null}
        estimate={refused ? undefined : creditCost(settings)}
        onStarted={onStarted}
      />
    </>
  )
}
