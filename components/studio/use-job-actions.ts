"use client"

import { useRouter } from "next/navigation"
import {
  AudioLinesIcon,
  CaptionsIcon,
  ClapperboardIcon,
  FilmIcon,
  ImagePlusIcon,
  MegaphoneIcon,
  PersonStandingIcon,
  RefreshCwIcon,
  ReplaceIcon,
  ScissorsIcon,
  ScissorsLineDashedIcon,
  SpeechIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { CAST } from "@/lib/cast"
import {
  IMAGE_ASPECT_RATIOS,
  LIPSYNC_MODELS,
  PEOPLE_MODEL,
  lipsyncDurations,
  nearestRatio,
  ratioOf,
  upscaleTargets,
} from "@/lib/catalog"
import {
  hasForm,
  openDraft,
  type DraftSettings,
  type FormKind,
} from "@/lib/draft"
import { FILMS_PATH } from "@/lib/film"
import { clipOf, isEditable, upscaleSettings, type Job } from "@/lib/generation"
import { mediaOf } from "@/lib/media"
import { MONTAGE_PATH } from "@/lib/montage"
import {
  CAPTIONS_TOOL,
  SOUND_TOOL,
  editPath,
  type EditTool,
} from "@/lib/retouch"
import { trackOf } from "@/lib/soundtrack"
import { lipsyncMaxChars } from "@/lib/studios"

/** The shape of an image, or the closest to it that the forms offer. */
function shapeOf({ settings }: Job) {
  const shape =
    settings.kind === "image-retouch"
      ? settings.size && settings.size.width / settings.size.height
      : settings.kind === "image" ||
          settings.kind === "product" ||
          settings.kind === "image-upscale"
        ? ratioOf(settings.aspectRatio)
        : undefined
  return shape && nearestRatio(IMAGE_ASPECT_RATIOS, shape)
}

export type JobAction = { label: string; icon: LucideIcon; run: () => void }

/** Whether one of a job's results can still be made larger. */
export function canUpscale(job: Job, index: number) {
  const output = job.outputs[index]
  if (job.status !== "completed" || !output) return false
  const clip = clipOf(job.settings)
  return clip
    ? upscaleTargets(clip.resolution).length > 0
    : upscaleSettings(job.settings, { source: output.key }) !== null
}

/** Whether a result is a picture that every model can work from. */
export function canBeElement(job: Job, index: number) {
  const output = job.status === "completed" ? job.outputs[index] : undefined
  return output !== undefined && /\.(jpg|png)$/.test(output.key)
}

/** A model that takes people, and its shortest clip with time for a line. */
function clipFor(line: string) {
  for (const model of LIPSYNC_MODELS) {
    const duration = lipsyncDurations(model).find(
      (seconds) => lipsyncMaxChars(seconds) >= line.length
    )
    if (duration && !model.refusesPeople) return { model: model.id, duration }
  }
}

/**
 * Everything one result can be used for next. Each action fills the form it
 * leads to and goes there; nothing is generated, or charged, until the member
 * presses Generate.
 */
export function useJobActions(job: Job, index = 0) {
  const router = useRouter()
  const { orgId } = useAuth()
  const { settings } = job
  const file = job.status === "completed" ? job.outputs[index]?.key : undefined
  const media = mediaOf(settings.kind)

  function open<Kind extends FormKind>(kind: Kind, draft: DraftSettings<Kind>) {
    router.push(openDraft(kind, orgId, draft))
  }

  const edit = (file: string, tool?: EditTool) => () =>
    router.push(editPath(file, tool))

  const uses: JobAction[] = []
  /** Less common places to use it, for a menu. */
  const moreUses: JobAction[] = []

  if (file && media === "image") {
    // An image keeps its shape where the next form lets it.
    const aspectRatio = shapeOf(job) || undefined
    // What Product Studio made has one obvious next step, and it comes first.
    const made = settings.kind === "product" ? settings : null
    const line = made?.line ?? ""
    // Whoever was picked, or else called with @, may come with a voice.
    const voice =
      made?.voice ??
      CAST.find(({ id }) => made?.elements?.some(({ cast }) => cast === id))
        ?.voice
    // Not every video model takes a picture with somebody in it.
    const model =
      made && made.mode !== "photo" ? PEOPLE_MODEL.id : undefined
    const talk: JobAction = {
      label: "Make it talk",
      icon: SpeechIcon,
      run: () =>
        open("lipsync", {
          portrait: file,
          aspectRatio,
          ...(voice && { voice }),
          ...(line && { prompt: line, ...clipFor(line) }),
        }),
    }
    const advertise: JobAction = {
      label: made ? "Make a video ad" : "Advertise it as a product",
      icon: MegaphoneIcon,
      run: () => open("marketing", { products: [file], model }),
    }
    if (made) uses.push(made.mode === "avatar" ? talk : advertise)
    uses.push(
      {
        label: "Edit this image",
        icon: ScissorsIcon,
        run: edit(file),
      },
      {
        label: "Make a video",
        icon: VideoIcon,
        run: () => open("video", { startFrame: file, aspectRatio, model }),
      },
      {
        label: "Use as reference",
        icon: ImagePlusIcon,
        run: () => open("image", { references: [file], aspectRatio }),
      }
    )
    moreUses.push(
      {
        label: "Open a cinema shot with it",
        icon: ClapperboardIcon,
        run: () => open("cinema", { startFrame: file, aspectRatio, model }),
      },
      ...(made?.mode === "avatar" ? [] : [talk]),
      ...(made && made.mode !== "avatar" ? [] : [advertise]),
      {
        label: "Put it into a clip",
        icon: ReplaceIcon,
        run: () => open("video-edit", { mode: "swap", references: [file] }),
      }
    )
  }

  if (file && media === "video") {
    uses.push(
      {
        label: "Edit this video",
        icon: ScissorsIcon,
        run: edit(file),
      },
      {
        label: SOUND_TOOL.name,
        icon: AudioLinesIcon,
        run: edit(file, SOUND_TOOL.id),
      },
      {
        label: CAPTIONS_TOOL.name,
        icon: CaptionsIcon,
        run: edit(file, CAPTIONS_TOOL.id),
      }
    )
    const clip = clipOf(settings)
    if (clip && isEditable(clip.duration)) {
      moreUses.push({
        label: "Give its motion to others",
        icon: PersonStandingIcon,
        run: () =>
          open("video-edit", { clip: file, clipDuration: clip.duration }),
      })
    }
  }

  if (file && media === "audio") {
    uses.push({
      label: "Put it on a video",
      icon: ScissorsIcon,
      run: () => open("soundtrack", { tracks: [trackOf(job)] }),
    })
  }

  if (job.montageId) {
    uses.push({
      label: "Open montage",
      icon: ScissorsLineDashedIcon,
      run: () => router.push(`${MONTAGE_PATH}/${job.montageId}`),
    })
  }
  if (job.filmId) {
    uses.push({
      label: "Open its film",
      icon: FilmIcon,
      run: () => router.push(`${FILMS_PATH}/${job.filmId}`),
    })
  }

  // A shot that opens on something of its film is made again there.
  const filmed = settings.kind === "cinema" && settings.opening !== undefined
  const recreate: JobAction | null = hasForm(settings.kind) && !filmed
    ? {
        label: "Recreate",
        icon: RefreshCwIcon,
        run: () => open(settings.kind as FormKind, settings as DraftSettings),
      }
    : null

  return { uses, moreUses, recreate }
}
