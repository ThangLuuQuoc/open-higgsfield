import { formatTimestamp } from "@/components/studio/job-meta"
import {
  EDIT_MODES,
  IMAGE_UPSCALE,
  getImageModel,
  getSpeechModel,
  getVideoModel,
  getVideoUpscaleModel,
  getVoice,
} from "@/lib/catalog"
import { editDuration, elementsOf, type Job } from "@/lib/generation"
import { getPreset } from "@/lib/presets"
import { describeStudioJob, isStudioSettings } from "@/lib/studio-jobs"

/** The name and facts a job is shown with, whichever screen made it. */
export function describeJob(job: Job) {
  const settings = job.settings
  const created = { label: "Created", value: formatTimestamp(job.createdAt) }
  const names = elementsOf(settings).map((element) => element.name)
  const elements =
    names.length > 0 ? [{ label: "With", value: names.join(", ") }] : []

  if (settings.kind === "video") {
    const model = getVideoModel(settings.model)?.name ?? settings.model
    const preset = getPreset(settings.preset)?.name ?? settings.preset
    return {
      title: preset,
      type: "Video",
      ratio: settings.aspectRatio,
      details: [
        { label: "Model", value: model },
        { label: "Preset", value: preset },
        { label: "Duration", value: `${settings.duration}s` },
        {
          label: "Resolution",
          value: `${settings.resolution} · ${settings.aspectRatio}`,
        },
        ...elements,
        created,
      ],
    }
  }
  if (settings.kind === "video-edit") {
    const mode = EDIT_MODES.find((candidate) => candidate.id === settings.mode)
    return {
      title: mode?.name ?? "Edited video",
      type: "Edited video",
      ratio: "16:9",
      details: [
        { label: "Mode", value: mode?.name ?? settings.mode },
        { label: "Duration", value: `${editDuration(settings.clipDuration)}s` },
        { label: "Resolution", value: settings.resolution },
        { label: "References", value: String(settings.references.length) },
        ...elements,
        created,
      ],
    }
  }
  if (settings.kind === "image") {
    const model = getImageModel(settings.model)?.name ?? settings.model
    return {
      title: model,
      type: "Image",
      ratio: settings.aspectRatio,
      details: [
        { label: "Model", value: model },
        { label: "Aspect ratio", value: settings.aspectRatio },
        { label: "Images", value: String(settings.count) },
        {
          label: "References",
          value: settings.references.length
            ? String(settings.references.length)
            : "None",
        },
        ...elements,
        created,
      ],
    }
  }
  if (isStudioSettings(settings)) {
    const { title, type } = describeStudioJob(settings)
    return {
      title,
      type,
      ratio: settings.aspectRatio,
      details: [
        ...(settings.kind === "film"
          ? [{ label: "Shots", value: String(settings.clips.length) }]
          : []),
        ...(settings.kind === "marketing" && settings.product
          ? [{ label: "Product", value: settings.product.name }]
          : []),
        { label: "Duration", value: `${settings.duration}s` },
        { label: "Resolution", value: settings.resolution },
        ...elements,
        created,
      ],
    }
  }
  if (settings.kind === "storyboard" || settings.kind === "ad-ideas") {
    const title = settings.kind === "storyboard" ? "Storyboard" : "Ad scripts"
    return {
      title,
      type: title,
      ratio: "16:9",
      details: [created],
    }
  }
  if (settings.kind === "audio") {
    const voice = getVoice(settings.voice)?.name ?? "Voiceover"
    return {
      title: voice,
      type: "Voiceover",
      ratio: "16:9",
      details: [
        { label: "Voice", value: voice },
        {
          label: "Model",
          value: getSpeechModel(settings.model)?.name ?? settings.model,
        },
        created,
      ],
    }
  }
  if (settings.kind === "image-upscale") {
    return {
      title: "Upscaled image",
      type: "Upscaled image",
      ratio: settings.aspectRatio,
      details: [
        { label: "Model", value: IMAGE_UPSCALE.name },
        { label: "Aspect ratio", value: settings.aspectRatio },
        created,
      ],
    }
  }
  return {
    title: "Upscaled video",
    type: "Upscaled video",
    ratio: "16:9",
    details: [
      {
        label: "Model",
        value: getVideoUpscaleModel(settings.model)?.name ?? settings.model,
      },
      { label: "Duration", value: `${settings.duration}s` },
      {
        label: "Resolution",
        value: `${settings.from} → ${settings.resolution}`,
      },
      created,
    ],
  }
}
