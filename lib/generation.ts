import {
  getCaptionStyle,
  parseCaptions,
  type CaptionLine,
  type CaptionStyle,
} from "@/lib/captions"
import {
  ASPECT_RATIOS,
  CAPTIONS_MAX_SECONDS,
  DEFAULT_SPEECH_MODEL,
  EDIT_CLIP_SECONDS,
  EDIT_MAX_REFERENCES,
  EDIT_MODEL,
  EDIT_MODES,
  FILL_MODEL,
  FILM_FPS,
  IMAGE_ASPECT_RATIOS,
  IMAGE_MAX_COUNT,
  IMAGE_UPSCALE,
  MARKETING_DURATIONS,
  STUDIO_MODELS,
  assumedSize,
  captionsUsd,
  getStudioModel,
  PRODUCT_READ_USD,
  SAMPLE_USD,
  SOUNDTRACK_USD,
  SOUND_MODELS,
  SPEECH_MAX_CHARS,
  editUsd,
  getImageModel,
  drawingUsd,
  getLipsyncModel,
  getProductModel,
  getRetouchImageModel,
  getRetouchVideoModel,
  getSpeechModel,
  getVideoModel,
  getVideoUpscaleModel,
  getVoice,
  imageUploads,
  joinUsd,
  lipsyncDurations,
  REFRAME_RESOLUTIONS,
  STILL_MODEL,
  toCredits,
  upscaleTargets,
  type AspectRatio,
  type EditMode,
  type FrameSize,
  type ImageAspectRatio,
  type Resolution,
  type UpscaleResolution,
  type VideoModel,
} from "@/lib/catalog"
import { FILM_LENGTHS, FILM_SCRIPT_MAX } from "@/lib/film"
import {
  ELEMENT_MAX_IMAGES,
  fitImages,
  imagesOf,
  type StudioElement,
} from "@/lib/mentions"
import { MONTAGE_BRIEF_MAX, MONTAGE_LENGTHS } from "@/lib/montage"
import { getPreset } from "@/lib/presets"
import {
  PRODUCT_SCREENS_MAX,
  parseProduct,
  type AdIdea,
  type ProductFacts,
} from "@/lib/product"
import {
  LIGHTS,
  RETOUCH_MAX_REFERENCES,
  SOUND_MAX_START,
  SOUND_MAX_TRACKS,
  SOUND_NAME_MAX,
  getRetouchTool,
  type RetouchTool,
  type SoundTrack,
} from "@/lib/retouch"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  LIPSYNC_DELIVERIES,
  LIPSYNC_VOICES,
  LIPSYNC_LINE_MAX,
  MARKETING_ASPECT_RATIOS,
  MARKETING_MAX_PRODUCTS,
  PRODUCT_MAX_PHOTOS,
  PRODUCT_SCENES,
  findChoice,
  getAdFormat,
  getProductMode,
  lipsyncMaxChars,
  type LipsyncVoice,
  type ProductMode,
} from "@/lib/studios"

export const GENERATION_KINDS = [
  "video",
  "video-edit",
  "image",
  "audio",
  "cinema",
  "still",
  "lipsync",
  "marketing",
  "product",
  "image-upscale",
  "video-upscale",
  "storyboard",
  "film",
  "ad-ideas",
  "product-read",
  "image-retouch",
  "video-retouch",
  "soundtrack",
  "captions",
  "montage-script",
  "montage",
  "music",
  "sound-effect",
] as const
export type GenerationKind = (typeof GENERATION_KINDS)[number]

export type VideoSettings = {
  kind: "video"
  prompt: string
  model: string
  preset: string
  duration: number
  aspectRatio: AspectRatio
  resolution: Resolution
  audio: boolean
  /** Rewrite the prompt into a fuller shot description before generating. */
  enhance: boolean
  /** File keys of the pinned frames. */
  startFrame?: string
  endFrame?: string
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

export type VideoEditSettings = {
  kind: "video-edit"
  mode: EditMode
  prompt: string
  /** File key of the clip to work from, and its length in seconds. */
  clip: string
  clipDuration: number
  /** File keys of the characters and objects to bring in. */
  references: string[]
  resolution: Resolution
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

export type ImageSettings = {
  kind: "image"
  prompt: string
  model: string
  aspectRatio: ImageAspectRatio
  count: number
  references: string[]
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

export type AudioSettings = {
  kind: "audio"
  /** The script to speak. */
  prompt: string
  model: string
  voice: string
}

/**
 * What a shot of a film opens on: a still drawn for it, or the last frame of
 * the take before it. Named by the generation that made it.
 */
export type Opening = { from: "still" | "take"; id: string }

/** Cinema Studio: a scene, and the rig it is shot on. Ids from `lib/studios`. */
export type CinemaSettings = {
  kind: "cinema"
  prompt: string
  /** Unset for shots from before there was a choice. */
  model?: string
  genre: string
  camera: string
  lens: string
  focal: string
  aperture: string
  movement: string
  lighting: string
  duration: number
  aspectRatio: AspectRatio
  resolution: Resolution
  audio: boolean
  /** File key of the pinned first frame. */
  startFrame?: string
  /** For a shot of a film. Its picture is then the `startFrame`. */
  opening?: Opening
  /**
   * File key of the take it carries on from. Gone, and its last frame the
   * `startFrame`, once the task has taken that frame from it.
   */
  follows?: string
  /** What is said, and by which of the called characters. */
  line?: { speaker: string; text: string }
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

/** Cinema Studio: the picture a shot of a film can open on, to look at first. */
export type StillSettings = {
  kind: "still"
  /** The scene of the shot. */
  prompt: string
  model: string
  genre: string
  camera: string
  lens: string
  focal: string
  aperture: string
  lighting: string
  aspectRatio: AspectRatio
  /** File key of a still from earlier in the film, to stay close to. */
  like?: string
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

/** Lipsync Studio: a portrait that speaks a line. */
export type LipsyncSettings = {
  kind: "lipsync"
  /** The line to speak. */
  prompt: string
  /** File key of the face. */
  portrait: string
  model: string
  voice: string
  delivery: string
  duration: number
  /** Ignored by models that take the shape of the portrait. */
  aspectRatio: AspectRatio
  resolution: Resolution
}

/** Marketing Studio: product photos turned into an ad of one format. */
export type MarketingSettings = {
  kind: "marketing"
  /** The brief; may be empty. */
  prompt: string
  format: string
  /** Unset for ads from before there was a choice. */
  model?: string
  /** What its page says about the product, when it came from a link. */
  product?: ProductFacts
  /** File keys of the product photos; none when the brief calls a product. */
  products: string[]
  duration: number
  aspectRatio: AspectRatio
  resolution: Resolution
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

/** Product Studio: photos of a product, in a new place or with a person. */
export type ProductSettings = {
  kind: "product"
  mode: ProductMode
  /** Wishes for the picture; may be empty. */
  prompt: string
  /** File keys of the product photos; none when the prompt calls a product. */
  products: string[]
  /** File keys of pictures of the person, the main one first. */
  person: string[]
  scene: string
  /** What a product host will say, for the clip made from the picture. */
  line?: string
  /** The character that was picked, so the form can show who it was. */
  personId?: string
  /** The voice of Lipsync Studio that suits them, for the same clip. */
  voice?: LipsyncVoice["id"]
  model: string
  aspectRatio: ImageAspectRatio
  count: number
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

/**
 * One of the organization's images made larger. Built from the generation it
 * comes from by `upscaleSettings`, never from what the browser says it is.
 */
export type ImageUpscaleSettings = {
  kind: "image-upscale"
  /** The prompt of the original, so both turn up in the same search. */
  prompt: string
  /** File key of the original. */
  source: string
  /** The shape of the original; an edited one can have any, as "1200:1600". */
  aspectRatio: string
}

/** One of the organization's clips made larger, built the same way. */
export type VideoUpscaleSettings = {
  kind: "video-upscale"
  prompt: string
  source: string
  model: string
  /** What the original is: this decides the price. */
  from: Resolution
  /** What it measures, when that was written down as it was made. */
  size?: FrameSize
  duration: number
  fps: number
  /** What it becomes. */
  resolution: UpscaleResolution
}

/** Cinema Studio: a script to split into the shots of a film. */
export type StoryboardSettings = {
  kind: "storyboard"
  /** The script. */
  prompt: string
  genre: string
  /** How long the shots should last together. */
  seconds: number
}

/**
 * Cinema Studio: the shots of a film joined into one clip. Built from the
 * stored takes by `joinTakes`, never from what the browser says they are.
 */
export type FilmSettings = {
  kind: "film"
  /** The title of the film, so a search finds it. */
  prompt: string
  /** File keys of the shots, in order. Deleted once they are joined. */
  clips: string[]
  /** For each of them, whether it opens on the end of the one before it. */
  carriesOn: boolean[]
  duration: number
  aspectRatio: AspectRatio
  resolution: Resolution
}

/** Marketing Studio: a few scripts for a product, to choose an ad from. */
export type AdIdeasSettings = {
  kind: "ad-ideas"
  /** What the member wants from the ad; may be empty. */
  prompt: string
  product?: ProductFacts
  /** File keys of the product photos. Deleted once the scripts are written. */
  products: string[]
  /** How long the ad will be, in seconds. */
  duration: number
  /** The scripts, once the generation has completed. */
  ideas?: AdIdea[]
}

/** Marketing: a product made out from screenshots of a shop's app or page. */
export type ProductReadSettings = {
  kind: "product-read"
  /** Its name, once it is known. */
  prompt: string
  /** File keys of the screenshots. Deleted once they were read. */
  screens: string[]
  /** What they say, once read. The photos cut out of them are the outputs. */
  product?: ProductFacts
}

/** The editing room: one thing changed about an image. */
export type ImageRetouchSettings = {
  kind: "image-retouch"
  tool: RetouchTool
  /** What to change; may be empty where the rest says enough. */
  prompt: string
  /** File key of the image. */
  source: string
  /** An image model, or the one that fills an area or the room around it. */
  model: string
  /** File keys of pictures of the new person or background. */
  references: string[]
  /** Relight: one of `LIGHTS`. */
  light?: string
  /** Area: file key of a PNG as large as the image, white where to change it. */
  mask?: string
  /** Reframe: the shape it gets. */
  aspectRatio?: ImageAspectRatio
  /** What came out, in pixels, once the generation has completed. */
  size?: { width: number; height: number }
  /** The characters, places and products the prompt calls with @. */
  elements?: StudioElement[]
}

/** The editing room: one thing changed about a clip. */
export type VideoRetouchSettings = {
  kind: "video-retouch"
  tool: Exclude<RetouchTool, "area">
  prompt: string
  /** File key of the clip, and its length in seconds. */
  source: string
  clipDuration: number
  /** Reframe has none: the clip is set in its new shape without one. */
  model?: string
  resolution: Resolution
  references: string[]
  light?: string
  aspectRatio?: AspectRatio
  /** Puts the sound of the clip under the new picture. */
  keepSound: boolean
  elements?: StudioElement[]
}

/** The editing room: a video with other sound under it. No model is involved. */
export type SoundtrackSettings = {
  kind: "soundtrack"
  /** The prompt of the video, so both turn up in the same search. */
  prompt: string
  /** File key of the video. */
  source: string
  /** Volume of the sound it has already, from 0 to 100. */
  volume: number
  tracks: SoundTrack[]
  /**
   * What the video is, read from the generation that made it. An upscale is
   * priced by this, so without it there is none.
   */
  clip?: Clip
}

/** The editing room: a video with what is said in it written over the picture. */
export type CaptionsSettings = {
  kind: "captions"
  /** The prompt of the video, so both turn up in the same search. */
  prompt: string
  /** File key of the video. */
  source: string
  /** Its length in seconds. */
  seconds: number
  style: CaptionStyle
  /**
   * What to write and when. Without it, it is heard from the video, and kept
   * here once the generation has completed.
   */
  lines?: CaptionLine[]
  /** As for a soundtrack. */
  clip?: Clip
}

/** Marketing Studio: the script of a montage, or other openings for it. */
export type MontageScriptSettings = {
  kind: "montage-script"
  /** What the member wants from the ad; may be empty. */
  prompt: string
  /** A whole script, other openings for one, or the rhythm of the sample. */
  part: "all" | "openings" | "sample"
  /** How long the ad should last. With a sample, that decides. */
  seconds: number
}

/** One line of a montage as it is cut: file keys in place of its media. */
export type CutLine = { text: string; file: string; sound: "voice" | "clip" }

/**
 * Marketing Studio: an ad cut from the shop's own clips and photos. Built from
 * the stored montage by `buildSettings`. Makes one video for every opening in
 * every shape.
 */
export type MontageSettings = {
  kind: "montage"
  /** The title of the montage, so a search finds it. */
  prompt: string
  openings: CutLine[]
  /** What follows whichever opening. */
  lines: CutLine[]
  model: string
  voice: string
  captions: CaptionStyle | null
  music?: { file: string; name: string; volume: number }
  card?: { file?: string; name: string; price: string; action: string }
  aspectRatios: AspectRatio[]
  resolution: Resolution
  /** About how long the longest video lasts; how long it does, once made. */
  duration: number
  /** About how long the videos of one shape are together: what is cut. */
  totalSeconds: number
}

export type MusicSettings = {
  kind: "music"
  prompt: string
  duration: number
  /** Without singing. */
  instrumental: boolean
}

export type SoundEffectSettings = {
  kind: "sound-effect"
  prompt: string
  duration: number
  /** Ends where it begins, so it can repeat. */
  loop: boolean
}

export type GenerationSettings =
  | VideoSettings
  | VideoEditSettings
  | ImageSettings
  | AudioSettings
  | CinemaSettings
  | StillSettings
  | LipsyncSettings
  | MarketingSettings
  | ProductSettings
  | ImageUpscaleSettings
  | VideoUpscaleSettings
  | StoryboardSettings
  | FilmSettings
  | AdIdeasSettings
  | ProductReadSettings
  | ImageRetouchSettings
  | VideoRetouchSettings
  | SoundtrackSettings
  | CaptionsSettings
  | MontageScriptSettings
  | MontageSettings
  | MusicSettings
  | SoundEffectSettings

/** A generation as the browser sees it, served by `/api/generations`. */
export type Job = {
  id: string
  /** Id of the member who started it. */
  userId: string
  settings: GenerationSettings
  credits: number
  createdAt: number
  status: "pending" | "completed" | "error"
  /** Permanent links to the stored results, set once the job has completed. */
  outputs: {
    key: string
    url: string
    contentType: string
    size?: FrameSize
  }[]
  /** The outputs, by position, that the member looking has marked. */
  favorites: number[]
  folderId: string | null
  /** The film it was made for, and the shot of it, if any. */
  filmId: string | null
  shotId: string | null
  /** The montage it was made for, if any. */
  montageId: string | null
  /** The conversation it was planned in, and the part of the plan it is. */
  chatId: string | null
  planItemId: string | null
  /** The edit it was made from, if it was made from one. */
  parentId: string | null
  error?: string
  /** While pending: the Trigger.dev run doing the work… */
  runId?: string
  /** …and a token that lets this browser read that run, and nothing else. */
  publicAccessToken?: string
}

/** Seconds an edit is billed for: the clip's length, in whole seconds. */
export function editDuration(clipDuration: number) {
  return Math.min(
    EDIT_CLIP_SECONDS.max,
    Math.max(EDIT_CLIP_SECONDS.min, Math.round(clipDuration))
  )
}

/**
 * The voice the line of a shot is recorded in before it is filmed: that of the
 * character who says it, on a model that can be given one. Otherwise the model
 * makes up a voice, another one every time.
 */
export function voiceOf(
  { model, audio, line }: CinemaSettings,
  called: StudioElement[]
) {
  if (!line || !audio || !getStudioModel(model).takesVoice) return undefined
  return called.find(({ id }) => id === line.speaker)?.voice ?? undefined
}

/**
 * Provider cost of a generation in USD, from list prices. Pinned to the
 * request, so it can be shown before generating and charged when it starts.
 */
export function estimateUsd(settings: GenerationSettings) {
  switch (settings.kind) {
    case "video": {
      const model = getVideoModel(settings.model)!
      const { duration, resolution, audio, startFrame, endFrame } = settings
      const images =
        [startFrame, endFrame].filter(Boolean).length +
        imagesOf(settings.elements).length
      return (
        duration * model.usdPerSecond(resolution, audio) +
        images * (model.usdPerInputImage ?? 0)
      )
    }
    case "video-edit":
      return editUsd(
        EDIT_MODEL,
        editDuration(settings.clipDuration),
        settings.resolution
      )
    case "image": {
      const model = getImageModel(settings.model)!
      const images =
        settings.references.length + imagesOf(settings.elements).length
      return drawingUsd(model, settings.count, images)
    }
    case "audio":
      return settings.prompt.length * getSpeechModel(settings.model)!.usdPerChar
    case "product": {
      const model = getProductModel(settings.model)!
      const images =
        settings.products.length +
        settings.person.length +
        imagesOf(settings.elements).length
      return drawingUsd(model, settings.count, images)
    }
    case "still": {
      const images =
        (settings.like ? 1 : 0) + imagesOf(settings.elements).length
      return drawingUsd(STILL_MODEL, 1, images)
    }
    // One cent covers the direction step of the two studios that have one.
    case "cinema": {
      const { duration, resolution, audio, line, elements = [] } = settings
      const recorded = voiceOf(settings, elements) ? line!.text.length : 0
      return (
        duration *
          getStudioModel(settings.model).usdPerSecond(resolution, audio) +
        recorded * getSpeechModel(DEFAULT_SPEECH_MODEL)!.usdPerChar +
        0.01
      )
    }
    case "lipsync":
      return (
        settings.duration *
        getLipsyncModel(settings.model)!.usdPerSecond(settings.resolution, true)
      )
    case "marketing":
      return (
        settings.duration *
          getStudioModel(settings.model).usdPerSecond(
            settings.resolution,
            true
          ) +
        0.01
      )
    case "image-upscale":
      return IMAGE_UPSCALE.usd
    case "video-upscale":
      return getVideoUpscaleModel(settings.model)!.usd({
        frames: settings.duration * settings.fps,
        from: settings.size ?? assumedSize(settings.from),
        to: settings.resolution,
      })
    // A few pages of text through the same model as the direction step.
    case "storyboard":
    case "ad-ideas":
      return 0.01
    case "montage-script":
      return settings.part === "sample" ? SAMPLE_USD : 0.01
    case "product-read":
      return PRODUCT_READ_USD
    case "film":
      return joinUsd(settings.duration, settings.resolution)
    case "image-retouch": {
      const model = getRetouchImageModel(settings.model)
      if (!model) return FILL_MODEL.usd
      const images =
        1 + settings.references.length + imagesOf(settings.elements).length
      return drawingUsd(model, 1, images)
    }
    case "video-retouch":
      if (settings.tool === "reframe") return 0
      return editUsd(
        getRetouchVideoModel(settings.model)!,
        editDuration(settings.clipDuration),
        settings.resolution
      )
    case "soundtrack":
      return SOUNDTRACK_USD
    case "captions":
      return captionsUsd(settings.seconds, settings.lines !== undefined)
    // The voice is recorded once, whatever number of videos it goes into.
    case "montage": {
      const { openings, lines, aspectRatios, totalSeconds, resolution } =
        settings
      const chars = [...openings, ...lines]
        .filter((line) => line.sound === "voice")
        .reduce((sum, line) => sum + line.text.length, 0)
      return (
        chars * getSpeechModel(settings.model)!.usdPerChar +
        openings.length *
          aspectRatios.length *
          joinUsd(totalSeconds / openings.length, resolution)
      )
    }
    case "music":
    case "sound-effect":
      return settings.duration * SOUND_MODELS[settings.kind].usdPerSecond
  }
}

export function creditCost(settings: GenerationSettings) {
  return toCredits(estimateUsd(settings))
}

type Clip = { duration: number; resolution: Resolution; fps: number }

/** The clip a generation made, or null when it did not make one. */
export function clipOf(settings: GenerationSettings): Clip | null {
  switch (settings.kind) {
    case "video": {
      const { duration, resolution, model } = settings
      return { duration, resolution, fps: getVideoModel(model)?.fps ?? 30 }
    }
    case "video-edit":
      return {
        duration: editDuration(settings.clipDuration),
        resolution: settings.resolution,
        fps: EDIT_MODEL.fps,
      }
    case "cinema": {
      const { duration, resolution, model } = settings
      return { duration, resolution, fps: getStudioModel(model).fps }
    }
    case "lipsync": {
      const { duration, resolution, model } = settings
      return { duration, resolution, fps: getLipsyncModel(model)?.fps ?? 30 }
    }
    case "marketing": {
      const { duration, resolution, model } = settings
      return { duration, resolution, fps: getStudioModel(model).fps }
    }
    case "video-upscale": {
      const { duration, resolution, fps } = settings
      return { duration, resolution, fps }
    }
    case "video-retouch":
      return {
        duration: editDuration(settings.clipDuration),
        resolution: settings.resolution,
        fps: getRetouchVideoModel(settings.model)?.fps ?? 30,
      }
    case "soundtrack":
    case "captions":
      return settings.clip ?? null
    case "montage": {
      const { duration, resolution } = settings
      return { duration, resolution, fps: FILM_FPS }
    }
    default:
      return null
  }
}

/**
 * The upscale of one stored result, worked out from the generation that made
 * it. Returns null when there is nothing to gain: an image already upscaled
 * or in a format Topaz does not read, or a clip already that large.
 */
export function upscaleSettings(
  made: GenerationSettings,
  asked: {
    source: string
    /** What that file measures, if it is known. */
    size?: FrameSize
    model?: unknown
    resolution?: unknown
  }
): ImageUpscaleSettings | VideoUpscaleSettings | null {
  const { source, size } = asked
  const { prompt } = made

  if (
    made.kind === "image" ||
    made.kind === "still" ||
    made.kind === "product" ||
    made.kind === "image-retouch"
  ) {
    if (!/\.(jpg|png)$/.test(source)) return null
    if (made.kind === "image-retouch" && !made.size) return null
    const aspectRatio =
      made.kind === "image-retouch"
        ? `${made.size!.width}:${made.size!.height}`
        : made.aspectRatio
    return { kind: "image-upscale", prompt, source, aspectRatio }
  }

  const clip = clipOf(made)
  const model = getVideoUpscaleModel(String(asked.model))
  if (!clip || !model) return null
  const resolution = upscaleTargets(clip.resolution).find(
    (target) => target === asked.resolution
  )
  if (!resolution) return null

  return {
    kind: "video-upscale",
    prompt,
    source,
    model: model.id,
    from: clip.resolution,
    size,
    duration: clip.duration,
    fps: clip.fps,
    resolution,
  }
}

/** What a prompt can call elements into, and how many images that leaves. */
function referenceLimits(
  settings: GenerationSettings,
  called: StudioElement[]
) {
  switch (settings.kind) {
    case "image": {
      const { name, maxReferences } = getImageModel(settings.model)!
      const attached = settings.references.length
      return { name, limits: { max: maxReferences }, attached, pinned: false }
    }
    case "video": {
      const { name, references: limits } = getVideoModel(settings.model)!
      const pinned = Boolean(settings.startFrame)
      return { name, limits, attached: 0, pinned }
    }
    case "still": {
      const { name, maxReferences } = getImageModel(settings.model)!
      const attached = settings.like ? 1 : 0
      return { name, limits: { max: maxReferences }, attached, pinned: false }
    }
    case "cinema": {
      const { name, references: limits } = getStudioModel(settings.model)
      if (!settings.opening) {
        const pinned = Boolean(settings.startFrame)
        return { name, limits, attached: 0, pinned }
      }
      // A voice only goes along with reference images, so there the opening is
      // one of those. A pinned opening shows everybody already.
      return voiceOf(settings, called)
        ? { name, limits, attached: 1, pinned: false }
        : null
    }
    case "video-edit": {
      const { name, references: limits } = EDIT_MODEL
      const attached = settings.references.length
      return { name, limits, attached, pinned: false }
    }
    case "marketing": {
      const { name, references: limits } = getStudioModel(settings.model)
      const attached = settings.products.length
      return { name, limits, attached, pinned: false }
    }
    case "product": {
      const { name, maxReferences } = getProductModel(settings.model)!
      const attached = settings.products.length + settings.person.length
      return { name, limits: { max: maxReferences }, attached, pinned: false }
    }
    case "image-retouch": {
      // The model that fills goes by words alone: an @ stays plain text there.
      const model = getRetouchImageModel(settings.model)
      if (!model) return null
      const { name, maxReferences } = model
      const attached = 1 + settings.references.length
      return { name, limits: { max: maxReferences }, attached, pinned: false }
    }
    case "video-retouch": {
      const model = getRetouchVideoModel(settings.model)
      if (!model) return null
      const { name, references: limits } = model
      const attached = settings.references.length
      return { name, limits, attached, pinned: false }
    }
    default:
      return null
  }
}

/** What stops the called elements from going into these settings, if anything. */
function elementProblem(settings: GenerationSettings, called: StudioElement[]) {
  if (
    (settings.kind === "marketing" || settings.kind === "product") &&
    settings.products.length === 0 &&
    !called.some((element) => element.type === "product")
  ) {
    return "Add a photo of the product, or call one of your products with @."
  }
  if (
    settings.kind === "product" &&
    settings.mode !== "photo" &&
    settings.person.length === 0 &&
    !called.some((element) => element.type === "character")
  ) {
    return "Pick a person, or call one of your characters with @."
  }
  if (settings.kind === "cinema" && settings.line) {
    const { line, audio, duration } = settings
    const speaker = called.find(({ id }) => id === line.speaker)
    if (speaker?.type !== "character") {
      return "Call whoever says the line with @ in the scene."
    }
    if (!audio) return "Turn the sound on to have a line spoken."
    if (line.text.length > lipsyncMaxChars(duration)) {
      return `That line is too long for ${duration} seconds. Shorten it, or make the shot longer.`
    }
  }
  const model = referenceLimits(settings, called)
  if (!model || called.length === 0) return null

  const { name, attached, pinned } = model
  const limits: Partial<VideoModel["references"]> & { max: number } = model.limits
  const needed = attached + called.length
  if (limits.max === 0) {
    return `${name} works from words only. Pick another model to bring in @${called[0].name}.`
  }
  if (pinned) {
    return `A start frame and @${called[0].name} cannot go together. Take one of them out.`
  }
  if (needed > limits.max) {
    return `${name} takes ${limits.max} reference ${limits.max === 1 ? "image" : "images"} at most, and this needs ${needed}.`
  }
  if ("resolution" in settings && limits.resolutions) {
    const offered: readonly string[] = limits.resolutions
    if (!offered.includes(settings.resolution)) {
      return `With an @ name, ${name} makes ${offered.join(" or ")}.`
    }
  }
  if ("duration" in settings && limits.durations) {
    if (!limits.durations.includes(settings.duration)) {
      return `With an @ name, ${name} makes clips of ${limits.durations.join(" or ")} seconds.`
    }
  }
  return null
}

/**
 * Puts what a prompt calls into the settings, with as many of the pictures as
 * the model has room for. `problem` says why that will not work: the browser
 * shows it, and the server refuses the request with it.
 */
export function callElements<Settings extends GenerationSettings>(
  settings: Settings,
  called: StudioElement[]
): { settings: Settings; problem: string | null } {
  const model = referenceLimits(settings, called)
  const problem = elementProblem(settings, called)
  if (problem || called.length === 0) return { settings, problem }
  if (!model) {
    // Their names are still needed, and what is known about them.
    return settings.kind === "cinema"
      ? { settings: { ...settings, elements: fitImages(called, 0) }, problem }
      : { settings, problem }
  }

  const elements = fitImages(called, model.limits.max - model.attached)
  return { settings: { ...settings, elements }, problem }
}

/** The elements a generation was made with. */
export function elementsOf(settings: GenerationSettings): StudioElement[] {
  return ("elements" in settings && settings.elements) || []
}

/** The same settings with every file they point at passed through `change`. */
export function mapFiles(
  settings: GenerationSettings,
  change: (key: string) => string
): GenerationSettings {
  const optional = (key?: string) => (key ? change(key) : undefined)
  const called = (elements?: StudioElement[]) =>
    elements?.map((element) => ({
      ...element,
      images: element.images.map(change),
    }))

  switch (settings.kind) {
    case "video":
      return {
        ...settings,
        startFrame: optional(settings.startFrame),
        endFrame: optional(settings.endFrame),
        elements: called(settings.elements),
      }
    case "video-edit":
      return {
        ...settings,
        clip: change(settings.clip),
        references: settings.references.map(change),
        elements: called(settings.elements),
      }
    case "image":
      return {
        ...settings,
        references: settings.references.map(change),
        elements: called(settings.elements),
      }
    case "cinema":
      return {
        ...settings,
        startFrame: optional(settings.startFrame),
        follows: optional(settings.follows),
        elements: called(settings.elements),
      }
    case "still":
      return {
        ...settings,
        like: optional(settings.like),
        elements: called(settings.elements),
      }
    case "lipsync":
      return { ...settings, portrait: change(settings.portrait) }
    case "marketing":
      return {
        ...settings,
        products: settings.products.map(change),
        elements: called(settings.elements),
      }
    case "product":
      return {
        ...settings,
        products: settings.products.map(change),
        person: settings.person.map(change),
        elements: called(settings.elements),
      }
    case "image-upscale":
    case "video-upscale":
    case "captions":
      return { ...settings, source: change(settings.source) }
    case "montage": {
      const cut = (line: CutLine) => ({ ...line, file: change(line.file) })
      const { music, card } = settings
      return {
        ...settings,
        openings: settings.openings.map(cut),
        lines: settings.lines.map(cut),
        music: music && { ...music, file: change(music.file) },
        card: card && { ...card, file: optional(card.file) },
      }
    }
    case "film":
      return { ...settings, clips: settings.clips.map(change) }
    case "ad-ideas":
      return { ...settings, products: settings.products.map(change) }
    case "product-read":
      return { ...settings, screens: settings.screens.map(change) }
    case "image-retouch":
      return {
        ...settings,
        source: change(settings.source),
        references: settings.references.map(change),
        mask: optional(settings.mask),
        elements: called(settings.elements),
      }
    case "video-retouch":
      return {
        ...settings,
        source: change(settings.source),
        references: settings.references.map(change),
        elements: called(settings.elements),
      }
    case "soundtrack":
      return {
        ...settings,
        source: change(settings.source),
        tracks: settings.tracks.map((track) => ({
          ...track,
          file: change(track.file),
        })),
      }
    case "audio":
    case "music":
    case "sound-effect":
    case "storyboard":
    case "montage-script":
      return settings
  }
}

/** Every file the settings point at. */
export function filesOf(settings: GenerationSettings) {
  const keys: string[] = []
  mapFiles(settings, (key) => {
    keys.push(key)
    return key
  })
  return keys
}

type Body = Record<string, unknown>

/** Whether any of the frames is in a format the model cannot read. */
export function refusesFrames(
  model: VideoModel,
  frames: (string | undefined)[]
) {
  return Boolean(model.noWebp && frames.some((key) => key?.endsWith(".webp")))
}

/** The model a studio was asked for, its own when it was not asked for one. */
function readStudioModel(id: unknown) {
  if (id === undefined) return getStudioModel(undefined)
  return STUDIO_MODELS.find((model) => model.id === id)
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value.trim() : null
}

function within(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max
}

/** Whether the video models can work from a clip this long. */
export function isEditable(seconds: unknown): seconds is number {
  return within(seconds, EDIT_CLIP_SECONDS.min - 0.5, EDIT_CLIP_SECONDS.max + 0.5)
}

/**
 * Validates an untrusted request body. Returns null when it is malformed.
 * Every file it points at must pass `owns`, so one organization cannot
 * reference another's. Upscales are not taken here: see `upscaleSettings`.
 * Nor are joined films and montages: see `joinTakes` and `buildSettings`.
 * A shot that has an `opening` is not given its picture here: see `openShot`.
 * Neither is what the prompt calls with @: see `callElements`.
 */
export function parseGenerationSettings(
  body: unknown,
  owns: (key: string) => boolean
): GenerationSettings | null {
  if (typeof body !== "object" || body === null) return null
  const input = body as Body

  const file = (value: unknown, type: RegExp) =>
    typeof value === "string" && type.test(value) && owns(value) ? value : null
  const image = (value: unknown) => file(value, /\.(jpg|png|webp)$/)
  const images = (value: unknown, max: number) => {
    if (!Array.isArray(value) || value.length > max) return null
    const keys = value.map(image)
    return keys.every((key) => key !== null) ? (keys as string[]) : null
  }

  switch (input.kind) {
    case "video": {
      const prompt = text(input.prompt, 4000)
      const model = getVideoModel(String(input.model))
      const preset = getPreset(String(input.preset))
      const { duration, aspectRatio, resolution, audio, enhance } = input
      if (!prompt || !model || !preset) return null
      if (!model.durations.includes(duration as number)) return null
      if (!model.aspectRatios.includes(aspectRatio as AspectRatio)) return null
      if (!model.resolutions.includes(resolution as Resolution)) return null
      if (typeof audio !== "boolean" || typeof enhance !== "boolean") return null

      const startFrame = input.startFrame ? image(input.startFrame) : undefined
      const endFrame = input.endFrame ? image(input.endFrame) : undefined
      if (startFrame === null || endFrame === null) return null
      if (refusesFrames(model, [startFrame, endFrame])) return null
      // An end frame needs a start frame, and a model that takes both.
      if (endFrame && (!startFrame || model.frames !== "start-and-end")) return null

      return {
        kind: "video",
        prompt,
        model: model.id,
        preset: preset.slug,
        duration: duration as number,
        aspectRatio: aspectRatio as AspectRatio,
        resolution: resolution as Resolution,
        audio,
        enhance,
        startFrame,
        endFrame,
      }
    }

    case "video-edit": {
      const prompt = text(input.prompt, 4000)
      const clip = file(input.clip, /\.(mp4|mov)$/)
      const references = images(input.references, EDIT_MAX_REFERENCES)
      const { mode, clipDuration, resolution } = input
      if (prompt === null || !clip || !references) return null
      if (!EDIT_MODES.some((candidate) => candidate.id === mode)) return null
      if (!EDIT_MODEL.resolutions.includes(resolution as Resolution)) return null
      if (!isEditable(clipDuration)) return null
      // There has to be something to change the clip into.
      if (!prompt && references.length === 0) return null

      return {
        kind: "video-edit",
        mode: mode as EditMode,
        prompt,
        clip,
        clipDuration,
        references,
        resolution: resolution as Resolution,
      }
    }

    case "image": {
      const prompt = text(input.prompt, 4000)
      const model = getImageModel(String(input.model))
      const { aspectRatio, count } = input
      if (!prompt || !model) return null
      if (!IMAGE_ASPECT_RATIOS.includes(aspectRatio as ImageAspectRatio)) return null
      if (!Number.isInteger(count) || (count as number) < 1) return null
      if ((count as number) > IMAGE_MAX_COUNT) return null
      const references = images(input.references ?? [], imageUploads(model))
      if (!references) return null

      return {
        kind: "image",
        prompt,
        model: model.id,
        aspectRatio: aspectRatio as ImageAspectRatio,
        count: count as number,
        references,
      }
    }

    case "audio": {
      const prompt = text(input.prompt, SPEECH_MAX_CHARS)
      const model = getSpeechModel(String(input.model))
      const voice = getVoice(String(input.voice))
      if (!prompt || !model || !voice) return null

      return { kind: "audio", prompt, model: model.id, voice: voice.id }
    }

    case "cinema": {
      const prompt = text(input.prompt, 4000)
      const { duration, aspectRatio, resolution, audio } = input
      const picks = {
        genre: findChoice(CINEMA_GENRES, input.genre),
        camera: findChoice(CINEMA_CAMERAS, input.camera),
        lens: findChoice(CINEMA_LENSES, input.lens),
        focal: findChoice(CINEMA_FOCALS, input.focal),
        aperture: findChoice(CINEMA_APERTURES, input.aperture),
        movement: findChoice(CINEMA_MOVEMENTS, input.movement),
        lighting: findChoice(CINEMA_LIGHTING, input.lighting),
      }
      if (!prompt || Object.values(picks).some((pick) => !pick)) return null
      const model = readStudioModel(input.model)
      if (!model?.durations.includes(duration as number)) return null
      if (!model.aspectRatios.includes(aspectRatio as AspectRatio)) return null
      if (!model.resolutions.includes(resolution as Resolution)) return null
      if (typeof audio !== "boolean") return null
      const startFrame = input.startFrame ? image(input.startFrame) : undefined
      if (startFrame === null || refusesFrames(model, [startFrame])) return null
      const opening = readOpening(input.opening)
      const line = readLine(input.line)
      if (opening === null || line === null) return null

      return {
        kind: "cinema",
        prompt,
        ...(input.model !== undefined && { model: model.id }),
        genre: picks.genre!.id,
        camera: picks.camera!.id,
        lens: picks.lens!.id,
        focal: picks.focal!.id,
        aperture: picks.aperture!.id,
        movement: picks.movement!.id,
        lighting: picks.lighting!.id,
        duration: duration as number,
        aspectRatio: aspectRatio as AspectRatio,
        resolution: resolution as Resolution,
        audio,
        startFrame: opening ? undefined : startFrame,
        opening,
        line,
      }
    }

    case "still": {
      const prompt = text(input.prompt, 4000)
      const picks = {
        genre: findChoice(CINEMA_GENRES, input.genre),
        camera: findChoice(CINEMA_CAMERAS, input.camera),
        lens: findChoice(CINEMA_LENSES, input.lens),
        focal: findChoice(CINEMA_FOCALS, input.focal),
        aperture: findChoice(CINEMA_APERTURES, input.aperture),
        lighting: findChoice(CINEMA_LIGHTING, input.lighting),
      }
      if (!prompt || Object.values(picks).some((pick) => !pick)) return null
      const aspectRatio = input.aspectRatio as AspectRatio
      if (!ASPECT_RATIOS.includes(aspectRatio)) return null
      const like = input.like ? image(input.like) : undefined
      if (like === null) return null

      return {
        kind: "still",
        prompt,
        model: STILL_MODEL.id,
        genre: picks.genre!.id,
        camera: picks.camera!.id,
        lens: picks.lens!.id,
        focal: picks.focal!.id,
        aperture: picks.aperture!.id,
        lighting: picks.lighting!.id,
        aspectRatio,
        like,
      }
    }

    case "lipsync": {
      const prompt = text(input.prompt, 4000)
      const portrait = image(input.portrait)
      const model = getLipsyncModel(String(input.model))
      const voice = findChoice(LIPSYNC_VOICES, input.voice)
      const delivery = findChoice(LIPSYNC_DELIVERIES, input.delivery)
      const { duration, aspectRatio, resolution } = input
      if (!prompt || !portrait || !model || !voice || !delivery) return null
      if (!lipsyncDurations(model).includes(duration as number)) return null
      if (!model.aspectRatios.includes(aspectRatio as AspectRatio)) return null
      if (!model.resolutions.includes(resolution as Resolution)) return null
      if (refusesFrames(model, [portrait])) return null
      // The line has to fit in the clip.
      if (prompt.length > lipsyncMaxChars(duration as number)) return null

      return {
        kind: "lipsync",
        prompt,
        portrait,
        model: model.id,
        voice: voice.id,
        delivery: delivery.id,
        duration: duration as number,
        aspectRatio: aspectRatio as AspectRatio,
        resolution: resolution as Resolution,
      }
    }

    case "marketing": {
      const prompt = text(input.prompt, 2000)
      const format = getAdFormat(input.format)
      const products = images(input.products, MARKETING_MAX_PRODUCTS)
      const { duration, aspectRatio, resolution } = input
      if (prompt === null || !format || !products) return null
      if (!(MARKETING_DURATIONS as readonly unknown[]).includes(duration)) return null
      if (!(MARKETING_ASPECT_RATIOS as readonly unknown[]).includes(aspectRatio)) return null
      const model = readStudioModel(input.model)
      if (!model?.resolutions.includes(resolution as Resolution)) return null
      const product = input.product ? parseProduct(input.product) : undefined
      if (product === null) return null

      return {
        kind: "marketing",
        prompt,
        format: format.id,
        ...(input.model !== undefined && { model: model.id }),
        product,
        products,
        duration: duration as number,
        aspectRatio: aspectRatio as AspectRatio,
        resolution: resolution as Resolution,
      }
    }

    case "product": {
      const prompt = text(input.prompt, 2000)
      const line = text(input.line ?? "", LIPSYNC_LINE_MAX)
      const mode = getProductMode(input.mode)?.id
      const scene = findChoice(PRODUCT_SCENES, input.scene)?.id
      const model = getProductModel(input.model)
      const products = images(input.products, PRODUCT_MAX_PHOTOS)
      const person = images(input.person, ELEMENT_MAX_IMAGES)
      const personId = text(input.personId, 36)
      const voice = findChoice(LIPSYNC_VOICES, input.voice)?.id
      const { aspectRatio, count } = input
      if (prompt === null || line === null || !mode || !scene || !model) return null
      if (!products || !person) return null
      if (!IMAGE_ASPECT_RATIOS.includes(aspectRatio as ImageAspectRatio)) return null
      if (!Number.isInteger(count) || !within(count, 1, IMAGE_MAX_COUNT)) return null

      return {
        kind: "product",
        mode,
        prompt,
        products,
        // A product photo has nobody in it but who the prompt calls.
        person: mode === "photo" ? [] : person,
        ...(mode !== "photo" && personId && { personId }),
        ...(mode !== "photo" && voice && { voice }),
        scene,
        ...(mode === "avatar" && line && { line }),
        model: model.id,
        aspectRatio: aspectRatio as ImageAspectRatio,
        count,
      }
    }

    case "storyboard": {
      const prompt = text(input.prompt, FILM_SCRIPT_MAX)
      const genre = findChoice(CINEMA_GENRES, input.genre)
      const { seconds } = input
      if (!prompt || !genre) return null
      if (!(FILM_LENGTHS as readonly unknown[]).includes(seconds)) return null

      return {
        kind: "storyboard",
        prompt,
        genre: genre.id,
        seconds: seconds as number,
      }
    }

    case "ad-ideas": {
      const prompt = text(input.prompt, 2000)
      const products = images(input.products, MARKETING_MAX_PRODUCTS)
      const product = input.product ? parseProduct(input.product) : undefined
      const { duration } = input
      if (prompt === null || !products || product === null) return null
      if (!(MARKETING_DURATIONS as readonly unknown[]).includes(duration)) return null
      // There has to be something to have ideas about.
      if (!product && products.length === 0) return null

      return {
        kind: "ad-ideas",
        prompt,
        product,
        products,
        duration: duration as number,
      }
    }

    case "product-read": {
      const screens = images(input.screens, PRODUCT_SCREENS_MAX)
      return screens && screens.length > 0
        ? { kind: "product-read", prompt: "", screens }
        : null
    }

    case "image-retouch": {
      const prompt = text(input.prompt, 4000)
      const source = image(input.source)
      const tool = getRetouchTool(input.tool, "image")?.id
      if (prompt === null || !source || !tool) return null
      const made = { kind: "image-retouch" as const, tool, prompt, source }

      if (tool === "area") {
        const mask = file(input.mask, /\.png$/)
        if (!mask) return null
        return { ...made, model: FILL_MODEL.id, references: [], mask }
      }
      if (tool === "reframe") {
        const aspectRatio = input.aspectRatio as ImageAspectRatio
        if (!IMAGE_ASPECT_RATIOS.includes(aspectRatio)) return null
        return { ...made, model: FILL_MODEL.id, references: [], aspectRatio }
      }

      const model = getRetouchImageModel(String(input.model))
      const change = readChange(input, prompt, tool, images)
      if (!model || !change) return null
      return { ...made, model: model.id, ...change }
    }

    case "video-retouch": {
      const prompt = text(input.prompt, 4000)
      const source = file(input.source, /\.(mp4|mov)$/)
      const tool = getRetouchTool(input.tool, "video")?.id
      const { clipDuration, keepSound } = input
      const resolution = input.resolution as Resolution
      const aspectRatio = input.aspectRatio as AspectRatio
      if (prompt === null || !source || !tool || tool === "area") return null
      if (!isEditable(clipDuration) || typeof keepSound !== "boolean") return null

      if (tool === "reframe") {
        if (!ASPECT_RATIOS.includes(aspectRatio)) return null
        if (!REFRAME_RESOLUTIONS.includes(resolution)) return null
        return {
          kind: "video-retouch",
          tool,
          prompt: "",
          source,
          clipDuration,
          resolution,
          references: [],
          aspectRatio,
          keepSound: true,
        }
      }

      const model = getRetouchVideoModel(input.model)
      const change = readChange(input, prompt, tool, images)
      if (!model?.resolutions.includes(resolution) || !change) return null

      return {
        kind: "video-retouch",
        tool,
        prompt,
        source,
        clipDuration,
        model: model.id,
        resolution,
        keepSound,
        ...change,
      }
    }

    // What the video is gets added by whoever can look it up.
    case "soundtrack": {
      const source = file(input.source, /\.(mp4|mov)$/)
      const { volume, tracks } = input
      if (!source || !within(volume, 0, 100) || !Array.isArray(tracks)) return null
      if (tracks.length === 0 || tracks.length > SOUND_MAX_TRACKS) return null

      const read = tracks.map((value): SoundTrack | null => {
        const track = (typeof value === "object" && value ? value : {}) as Body
        const audio = file(track.file, /\.(mp3|wav)$/)
        const name = text(track.name, SOUND_NAME_MAX)
        const { volume, start, loop } = track
        if (!audio || !name || typeof loop !== "boolean") return null
        if (!within(volume, 0, 100) || !within(start, 0, SOUND_MAX_START)) return null
        return { file: audio, name, volume, start, loop }
      })
      if (read.includes(null)) return null

      return {
        kind: "soundtrack",
        prompt: "",
        source,
        volume,
        tracks: read as SoundTrack[],
      }
    }

    case "captions": {
      const source = file(input.source, /\.(mp4|mov)$/)
      const style = getCaptionStyle(input.style)?.id
      const lines =
        input.lines === undefined ? undefined : parseCaptions(input.lines)
      const { seconds } = input
      if (!source || !style || lines === null) return null
      if (!within(seconds, 0.1, CAPTIONS_MAX_SECONDS)) return null
      return {
        kind: "captions",
        prompt: "",
        source,
        seconds,
        style,
        ...(lines && { lines }),
      }
    }

    // Whatever it is written for is read from the montage.
    case "montage-script": {
      const prompt = text(input.prompt, MONTAGE_BRIEF_MAX)
      const { part, seconds } = input
      if (prompt === null) return null
      if (part !== "all" && part !== "openings" && part !== "sample")
        return null
      if (!(MONTAGE_LENGTHS as readonly unknown[]).includes(seconds))
        return null
      return {
        kind: "montage-script",
        prompt,
        part,
        seconds: seconds as number,
      }
    }

    case "music":
    case "sound-effect": {
      const { durations, maxChars } = SOUND_MODELS[input.kind]
      const prompt = text(input.prompt, maxChars)
      const { instrumental, loop } = input
      const duration = input.duration as number
      if (!prompt || !(durations as readonly number[]).includes(duration)) return null

      if (input.kind === "music") {
        if (typeof instrumental !== "boolean") return null
        return { kind: "music", prompt, duration, instrumental }
      }
      if (typeof loop !== "boolean") return null
      return { kind: "sound-effect", prompt, duration, loop }
    }

    default:
      return null
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** What a shot opens on; undefined when nothing was asked, null when malformed. */
function readOpening(value: unknown): Opening | null | undefined {
  if (value === undefined) return undefined
  const { from, id } = (value ?? {}) as Body
  if (from !== "still" && from !== "take") return null
  return typeof id === "string" && UUID.test(id) ? { from, id } : null
}

/** What is said in a shot, read the same way. */
function readLine(value: unknown): CinemaSettings["line"] | null {
  if (value === undefined) return undefined
  const { speaker, text: said } = (value ?? {}) as Body
  const line = text(said, LIPSYNC_LINE_MAX)
  if (typeof speaker !== "string" || !UUID.test(speaker) || !line) return null
  return { speaker, text: line }
}

/** What a new person, background or light is made from; null when nothing says. */
function readChange(
  input: Body,
  prompt: string,
  tool: RetouchTool,
  images: (value: unknown, max: number) => string[] | null
) {
  if (tool === "relight") {
    const light = findChoice(LIGHTS, input.light)
    return light ? { references: [], light: light.id } : null
  }
  const references = images(input.references ?? [], RETOUCH_MAX_REFERENCES)
  if (!references || (!prompt && references.length === 0)) return null
  return { references }
}

/** The Trigger.dev task that runs each kind of generation. */
export const TASK_IDS = {
  video: "generate-video",
  "video-edit": "edit-video",
  image: "generate-image",
  audio: "generate-speech",
  cinema: "cinema-shot",
  still: "draw-still",
  lipsync: "lipsync-video",
  marketing: "marketing-ad",
  product: "product-photo",
  "image-upscale": "upscale-image",
  "video-upscale": "upscale-video",
  storyboard: "storyboard",
  film: "join-film",
  "ad-ideas": "ad-ideas",
  "product-read": "read-product",
  "image-retouch": "retouch-image",
  "video-retouch": "retouch-video",
  soundtrack: "mix-sound",
  captions: "write-captions",
  "montage-script": "montage-script",
  montage: "cut-montage",
  music: "generate-sound",
  "sound-effect": "generate-sound",
} as const satisfies Record<GenerationKind, string>
