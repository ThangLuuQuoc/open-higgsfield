import { formatTimestamp } from "@/components/studio/job-meta"
import {
  EDIT_MODES,
  FILL_MODEL,
  IMAGE_UPSCALE,
  SOUND_MODELS,
  getImageModel,
  getSpeechModel,
  getVideoModel,
  getVideoUpscaleModel,
  getVoice,
  voiceName,
} from "@/lib/catalog"
import { editDuration, elementsOf, type Job } from "@/lib/generation"
import { getCaptionStyle } from "@/lib/captions"
import { getPreset } from "@/lib/presets"
import { CAPTIONS_TOOL, LIGHTS, RETOUCH_TOOLS, SOUND_TOOL } from "@/lib/retouch"
import { PRODUCT_SCENES, findChoice, getProductMode } from "@/lib/studios"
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
  if (settings.kind === "still") {
    return {
      title: "Still",
      type: "Still of a film",
      ratio: settings.aspectRatio,
      details: [
        {
          label: "Model",
          value: getImageModel(settings.model)?.name ?? settings.model,
        },
        { label: "Aspect ratio", value: settings.aspectRatio },
        ...elements,
        created,
      ],
    }
  }
  if (settings.kind === "product") {
    const { model, mode, scene, aspectRatio, count } = settings
    return {
      title: getProductMode(mode)?.name ?? mode,
      type: "Product Studio",
      ratio: aspectRatio,
      details: [
        { label: "Model", value: getImageModel(model)?.name ?? model },
        {
          label: "Scene",
          value: findChoice(PRODUCT_SCENES, scene)?.name ?? scene,
        },
        { label: "Aspect ratio", value: aspectRatio },
        { label: "Images", value: String(count) },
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
        ...("model" in settings && settings.model
          ? [
              {
                label: "Model",
                value: getVideoModel(settings.model)?.name ?? settings.model,
              },
            ]
          : []),
        { label: "Duration", value: `${settings.duration}s` },
        { label: "Resolution", value: settings.resolution },
        ...(settings.kind === "cinema" && settings.line
          ? [{ label: "Line", value: settings.line.text }]
          : []),
        ...elements,
        created,
      ],
    }
  }
  if (
    settings.kind === "storyboard" ||
    settings.kind === "ad-ideas" ||
    settings.kind === "product-read" ||
    settings.kind === "montage-script"
  ) {
    const title =
      settings.kind === "storyboard"
        ? "Storyboard"
        : settings.kind === "ad-ideas"
          ? "Ad scripts"
          : settings.kind === "product-read"
            ? "Product from a screenshot"
            : "Montage script"
    return {
      title,
      type: title,
      ratio: "16:9",
      details: [created],
    }
  }
  if (settings.kind === "montage") {
    const { prompt, aspectRatios, openings, captions, music } = settings
    return {
      title: prompt,
      type: "Montage",
      ratio: aspectRatios[0],
      details: [
        { label: "Shapes", value: aspectRatios.join(", ") },
        ...(openings.length > 1
          ? [{ label: "Openings", value: String(openings.length) }]
          : []),
        {
          label: "Voice",
          value: getVoice(settings.voice)?.name ?? "Voiceover",
        },
        { label: "Captions", value: getCaptionStyle(captions)?.name ?? "None" },
        ...(music ? [{ label: "Music", value: music.name }] : []),
        { label: "Duration", value: `${settings.duration}s` },
        { label: "Resolution", value: settings.resolution },
        created,
      ],
    }
  }
  if (settings.kind === "captions") {
    return {
      title: CAPTIONS_TOOL.name,
      type: "Video with captions",
      ratio: "16:9",
      details: [
        {
          label: "Style",
          value: getCaptionStyle(settings.style)?.name ?? settings.style,
        },
        created,
      ],
    }
  }
  if (settings.kind === "audio") {
    const voice = voiceName(settings)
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
  if (settings.kind === "music" || settings.kind === "sound-effect") {
    const music = settings.kind === "music"
    const title = music ? "Music" : "Sound effect"
    return {
      title,
      type: title,
      ratio: "16:9",
      details: [
        { label: "Model", value: SOUND_MODELS[settings.kind].name },
        { label: "Duration", value: `${settings.duration}s` },
        settings.kind === "music"
          ? { label: "Singing", value: settings.instrumental ? "None" : "Allowed" }
          : { label: "Loops", value: settings.loop ? "Yes" : "No" },
        created,
      ],
    }
  }
  if (settings.kind === "image-retouch" || settings.kind === "video-retouch") {
    const image = settings.kind === "image-retouch"
    const { aspectRatio } = settings
    const size = settings.kind === "image-retouch" ? settings.size : undefined
    const model = image
      ? (getImageModel(settings.model) ?? FILL_MODEL)
      : settings.model
        ? getVideoModel(settings.model)
        : undefined
    const light = findChoice(LIGHTS, settings.light)
    return {
      title: RETOUCH_TOOLS.find(({ id }) => id === settings.tool)!.name,
      type: image ? "Edited image" : "Edited video",
      ratio: size
        ? `${size.width}:${size.height}`
        : (aspectRatio ?? (image ? "1:1" : "16:9")),
      details: [
        ...(settings.model
          ? [{ label: "Model", value: model?.name ?? settings.model }]
          : []),
        ...(light ? [{ label: "Light", value: light.name }] : []),
        ...(aspectRatio ? [{ label: "Aspect ratio", value: aspectRatio }] : []),
        ...(size
          ? [{ label: "Size", value: `${size.width} × ${size.height}` }]
          : []),
        ...(settings.kind === "video-retouch"
          ? [
              {
                label: "Duration",
                value: `${editDuration(settings.clipDuration)}s`,
              },
              { label: "Resolution", value: settings.resolution },
              { label: "Sound", value: settings.keepSound ? "Kept" : "New" },
            ]
          : []),
        ...elements,
        created,
      ],
    }
  }
  if (settings.kind === "soundtrack") {
    return {
      title: SOUND_TOOL.name,
      type: "Video with sound",
      ratio: "16:9",
      details: [
        ...settings.tracks.map((track, index) => ({
          label: `Sound ${index + 1}`,
          value: track.name,
        })),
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
