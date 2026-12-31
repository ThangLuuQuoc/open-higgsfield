"use client"

import { useId, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  FilmIcon,
  PlusIcon,
  SunIcon,
  VideoIcon,
  XIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { SaverSwitch } from "@/components/studio/saver-switch"
import {
  AudioToggle,
  Composer,
  ComposerPrompt,
  pillClass,
  pillSelectClass,
} from "@/components/studios/composer"
import { GenrePicker, RigPicker } from "@/components/studios/rig-pickers"
import { StudioGenerations } from "@/components/studios/studio-generations"
import { Spinner } from "@/components/ui/spinner"
import {
  DEFAULT_RESOLUTION,
  STUDIO_MODELS,
  getStudioModel,
  saverVideoModel,
  type AspectRatio,
  type Resolution,
} from "@/lib/catalog"
import { useDraft, type DraftSettings } from "@/lib/draft"
import { FILMS_PATH } from "@/lib/film"
import {
  callElements,
  creditCost,
  refusesFrames,
  type CinemaSettings,
} from "@/lib/generation"
import { useSaving } from "@/lib/saver"
import { pickedGenre } from "@/lib/studio-draft"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  genreImage,
} from "@/lib/studios"
import { storedFile, uploadFile, type Upload } from "@/lib/upload"
import { cn, keep } from "@/lib/utils"

/** The optional first frame, as a pill in the composer. */
function StartFrame({
  value,
  onChange,
  onUploadingChange,
}: {
  value: Upload | null
  onChange: (upload: Upload | null) => void
  onUploadingChange: (uploading: boolean) => void
}) {
  const id = useId()
  const { isSignedIn, openSignIn } = useAuth()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pick(file: File | undefined) {
    if (!file) return
    setUploading(true)
    onUploadingChange(true)
    setError(null)
    try {
      onChange(await uploadFile(file))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The upload failed.")
    } finally {
      setUploading(false)
      onUploadingChange(false)
    }
  }

  if (value) {
    return (
      <span className={cn(pillClass, "px-1.25")}>
        {/* A local preview of the member's own file; nothing to optimize. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={value.previewUrl} alt="" className="size-5.5 rounded-sm object-cover" />
        Start frame
        <button
          type="button"
          aria-label="Remove start frame"
          onClick={() => onChange(null)}
          className="flex size-5.5 items-center justify-center rounded-sm text-soft outline-none hover:bg-raised focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <XIcon aria-hidden="true" className="size-3" />
        </button>
      </span>
    )
  }

  return (
    <label
      htmlFor={id}
      // Uploads belong to an organization, so visitors sign in first.
      onClick={(event) => {
        if (!isSignedIn) {
          event.preventDefault()
          openSignIn()
        }
      }}
      className={cn(
        pillClass,
        "cursor-pointer transition-colors hover:bg-raised has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
        error && "text-destructive"
      )}
    >
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={uploading}
        className="sr-only"
        onChange={(event) => {
          void pick(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      {uploading ? <Spinner /> : <PlusIcon aria-hidden="true" className="size-3.5" />}
      {error ?? "Start frame"}
    </label>
  )
}

/**
 * Cinema Studio: set the genre, style and camera from the chips, describe
 * the scene in the composer, and generate. Shots collect in a grid below.
 */
export function CinemaStudio() {
  const draft = useDraft("cinema")
  return <CinemaForm key={draft.id} draft={draft.settings} />
}

function CinemaForm({ draft }: { draft: DraftSettings<"cinema"> }) {
  // Explore can open the studio with a genre already picked.
  const [genre, setGenre] = useState(
    () => draft.genre ?? pickedGenre() ?? CINEMA_GENRES[0].id
  )
  const [prompt, setPrompt] = useState(draft.prompt ?? "")
  const [audio, setAudio] = useState(draft.audio ?? true)
  const [startFrame, setStartFrame] = useState<Upload | null>(() =>
    draft.startFrame ? storedFile(draft.startFrame) : null
  )
  const [uploadingFrame, setUploadingFrame] = useState(false)
  const [camera, setCamera] = useState(draft.camera ?? CINEMA_CAMERAS[0].id)
  const [lens, setLens] = useState(draft.lens ?? CINEMA_LENSES[0].id)
  const [focal, setFocal] = useState(draft.focal ?? CINEMA_FOCALS[0].id)
  const [aperture, setAperture] = useState(
    draft.aperture ?? CINEMA_APERTURES[0].id
  )
  const [movement, setMovement] = useState(
    draft.movement ?? CINEMA_MOVEMENTS[0].id
  )
  const [lighting, setLighting] = useState(
    draft.lighting ?? CINEMA_LIGHTING[0].id
  )
  const [modelId, setModelId] = useState(
    keep(
      STUDIO_MODELS.map((candidate) => candidate.id),
      draft.model
    )
  )
  const [pickedDuration, setDuration] = useState(draft.duration ?? 5)
  const [pickedRatio, setAspectRatio] = useState<AspectRatio>(
    draft.aspectRatio ?? "16:9"
  )
  const [pickedResolution, setResolution] = useState<Resolution>(
    draft.resolution ?? DEFAULT_RESOLUTION
  )
  const mentions = useMentions(prompt, setPrompt)
  const saving = useSaving()
  const model = saving
    ? saverVideoModel(STUDIO_MODELS, {
        frames: startFrame ? 1 : 0,
        references: mentions.called.length > 0,
      })
    : getStudioModel(modelId)
  const duration = keep(model.durations, pickedDuration)
  const aspectRatio = keep(model.aspectRatios, pickedRatio)
  const resolution = saving
    ? model.resolutions[0]
    : keep(model.resolutions, pickedResolution)

  const base: CinemaSettings = {
    kind: "cinema",
    prompt,
    model: model.id,
    genre,
    camera,
    lens,
    focal,
    aperture,
    movement,
    lighting,
    duration,
    aspectRatio,
    resolution,
    audio,
    startFrame: startFrame?.key,
  }
  const called = callElements(base, mentions.called)
  const { settings } = called
  const problem =
    called.problem ??
    (refusesFrames(model, [startFrame?.key])
      ? `${model.name} takes a JPEG or PNG as the start frame.`
      : null)

  // The chosen genre sits in the middle of the fan, between its neighbours.
  const at = CINEMA_GENRES.findIndex((candidate) => candidate.id === genre)
  const beside = (offset: number) =>
    CINEMA_GENRES[(at + offset + CINEMA_GENRES.length) % CINEMA_GENRES.length].id

  return (
    <>
      <div className="flex flex-col items-center gap-6 lg:gap-7">
        <div aria-hidden="true" className="flex max-w-full items-center justify-center overflow-clip py-3">
          <Image
            src={genreImage(beside(-1))}
            alt=""
            width={250}
            height={156}
            className="h-24 w-38 shrink-0 -rotate-7 rounded-xl object-cover opacity-75 sm:h-39 sm:w-62.5 sm:rounded-[16px]"
          />
          <Image
            src={genreImage(genre)}
            alt=""
            width={310}
            height={194}
            priority
            className="relative h-30 w-48 shrink-0 rounded-[14px] border-2 border-white/20 object-cover sm:h-48.5 sm:w-77.5 sm:rounded-[18px]"
          />
          <Image
            src={genreImage(beside(1))}
            alt=""
            width={250}
            height={156}
            className="h-24 w-38 shrink-0 rotate-7 rounded-xl object-cover opacity-75 sm:h-39 sm:w-62.5 sm:rounded-[16px]"
          />
        </div>
        <h1 className="text-center font-heading text-[30px]/8.5 font-bold tracking-[-0.02em] uppercase sm:text-[44px]/12 xl:text-[56px]/14.5">
          Set the camera.
          <br />
          <span className="text-primary">Shoot the impossible.</span>
        </h1>
        <Link
          href={FILMS_PATH}
          className="-mt-3 flex items-center gap-1.5 rounded-md text-[13px]/4.5 font-semibold text-subtle outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 lg:-mt-4"
        >
          <FilmIcon aria-hidden="true" className="size-4 text-primary" />
          More than one shot? Make a film
        </Link>
      </div>

      <div className="flex flex-col items-center gap-2.5">
        <div className="flex max-w-full flex-wrap justify-center gap-1 rounded-[20px] border bg-card p-1">
          <GenrePicker value={genre} onValueChange={setGenre} />
          <RigPicker
            label="Style"
            title="Style settings"
            description="How the camera moves and how the scene is lit."
            icon={SunIcon}
            columns={[
              { label: "Movement", choices: CINEMA_MOVEMENTS, value: movement, onValueChange: setMovement },
              { label: "Lighting", choices: CINEMA_LIGHTING, value: lighting, onValueChange: setLighting },
            ]}
          />
          <RigPicker
            label="Camera"
            title="Camera settings"
            description="The camera, lens, focal length and aperture the shot is made on."
            icon={VideoIcon}
            columns={[
              { label: "Camera", choices: CINEMA_CAMERAS, value: camera, onValueChange: setCamera },
              { label: "Lens", choices: CINEMA_LENSES, value: lens, onValueChange: setLens },
              { label: "Focal length", choices: CINEMA_FOCALS, value: focal, onValueChange: setFocal },
              { label: "Aperture", choices: CINEMA_APERTURES, value: aperture, onValueChange: setAperture },
            ]}
          />
        </div>

        <Composer>
          <div className="flex min-w-0 flex-1 flex-col gap-3.5">
            <ComposerPrompt
              {...mentions.field}
              // The server refuses a longer scene.
              maxLength={4000}
              placeholder="Describe your scene, like “A detective studies a photograph under a desk lamp”. Type @ to cast a character."
              aria-label="Scene"
            />
            {mentions.list}
            <CalledElements mentions={mentions} problem={problem} />
            <div className="flex flex-wrap items-center gap-1.5">
              <MentionButton
                onStart={mentions.start}
                className="h-8 rounded-[9px] text-xs font-semibold"
              >
                Elements
              </MentionButton>
              <StartFrame
                value={startFrame}
                onChange={setStartFrame}
                onUploadingChange={setUploadingFrame}
              />
              <OptionSelect
                label="Model"
                disabled={saving}
                value={model.id}
                onValueChange={setModelId}
                options={STUDIO_MODELS.map((candidate) => ({
                  value: candidate.id,
                  label: candidate.name,
                  description: candidate.description,
                  price: {
                    credits: creditCost({
                      ...settings,
                      model: candidate.id,
                      duration: keep(candidate.durations, duration),
                      resolution: keep(candidate.resolutions, resolution),
                    }),
                  },
                }))}
                className={pillSelectClass}
              />
              <SaverSwitch />
              <OptionSelect
                label="Aspect ratio"
                value={aspectRatio}
                onValueChange={setAspectRatio}
                options={model.aspectRatios.map((value) => ({ value, label: value }))}
                className={pillSelectClass}
              />
              <OptionSelect
                label="Resolution"
                disabled={saving}
                value={resolution}
                onValueChange={setResolution}
                options={model.resolutions.map((value) => ({ value, label: value }))}
                className={pillSelectClass}
              />
              <OptionSelect
                label="Duration"
                value={duration}
                onValueChange={setDuration}
                options={model.durations.map((value) => ({
                  value,
                  label: `${value}s`,
                }))}
                className={pillSelectClass}
              />
              <AudioToggle value={audio} onValueChange={setAudio} />
            </div>
          </div>
          <GenerateButton
            tall
            // A frame still uploading is not in the settings yet: wait for it,
            // or the shot would be generated, and charged, without it.
            settings={
              prompt.trim() && !uploadingFrame && !problem ? settings : null
            }
            estimate={creditCost(settings)}
            onStarted={() => setPrompt("")}
          />
        </Composer>
      </div>

      <StudioGenerations
        kind="cinema"
        title="My generations"
        unit="shot"
        empty="Shots your organization directs show up here."
      />
    </>
  )
}
