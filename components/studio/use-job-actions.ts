"use client"

import { useRouter } from "next/navigation"
import {
  AudioLinesIcon,
  ClapperboardIcon,
  FilmIcon,
  ImagePlusIcon,
  MegaphoneIcon,
  PersonStandingIcon,
  RefreshCwIcon,
  ReplaceIcon,
  ScissorsIcon,
  SpeechIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import {
  IMAGE_ASPECT_RATIOS,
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
import { SOUND_TOOL, editPath, type EditTool } from "@/lib/retouch"
import { trackOf } from "@/lib/soundtrack"

/** The shape of an image, or the closest to it that the forms offer. */
function shapeOf({ settings }: Job) {
  const shape =
    settings.kind === "image-retouch"
      ? settings.size && settings.size.width / settings.size.height
      : settings.kind === "image" || settings.kind === "image-upscale"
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
    uses.push(
      {
        label: "Edit this image",
        icon: ScissorsIcon,
        run: edit(file),
      },
      {
        label: "Make a video",
        icon: VideoIcon,
        run: () => open("video", { startFrame: file, aspectRatio }),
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
        run: () => open("cinema", { startFrame: file, aspectRatio }),
      },
      {
        label: "Make it talk",
        icon: SpeechIcon,
        run: () => open("lipsync", { portrait: file }),
      },
      {
        label: "Advertise it as a product",
        icon: MegaphoneIcon,
        run: () => open("marketing", { products: [file] }),
      },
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

  if (job.filmId) {
    uses.push({
      label: "Open its film",
      icon: FilmIcon,
      run: () => router.push(`${FILMS_PATH}/${job.filmId}`),
    })
  }

  const recreate: JobAction | null = hasForm(settings.kind)
    ? {
        label: "Recreate",
        icon: RefreshCwIcon,
        run: () => open(settings.kind as FormKind, settings as DraftSettings),
      }
    : null

  return { uses, moreUses, recreate }
}
