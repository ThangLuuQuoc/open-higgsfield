/**
 * Every model the studio offers, with what it accepts and what it costs.
 *
 * Capabilities and prices come from the AI Gateway model list
 * (https://ai-gateway.vercel.sh/v1/models). Prices are the provider's list
 * price in USD; credits add our margin on top, see `toCredits`.
 */

/** What one credit sells for, in USD. Plans are priced close to this. */
export const CREDIT_USD = 0.01
/** Markup over provider cost. */
export const MARGIN = 1.3

/**
 * Provider cost plus margin, in whole credits. Only what costs nothing at all
 * is free.
 */
export function toCredits(usd: number) {
  if (usd === 0) return 0
  return Math.max(1, Math.ceil((usd * MARGIN) / CREDIT_USD))
}

/** "Free", "1 credit", "1,250 credits". */
export function formatCredits(credits: number) {
  if (credits === 0) return "Free"
  return `${credits.toLocaleString()} ${credits === 1 ? "credit" : "credits"}`
}

// ---------------------------------------------------------------- video

export const RESOLUTIONS = {
  "480p": "864x480",
  "720p": "1280x720",
  "1080p": "1920x1080",
  "4k": "3840x2160",
} as const

export type Resolution = keyof typeof RESOLUTIONS

export const ASPECT_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const
export type AspectRatio = (typeof ASPECT_RATIOS)[number]

export type VideoModel = {
  /** AI Gateway model string. */
  id: string
  name: string
  vendor: string
  description: string
  durations: readonly number[]
  aspectRatios: readonly AspectRatio[]
  resolutions: readonly Resolution[]
  /**
   * The size to ask for where it is not the one in `RESOLUTIONS`. A model that
   * is asked for a size it does not know makes, and bills, another one.
   */
  sizes?: Partial<Record<Resolution, string>>
  /** Turns away pictures of people who look real, drawn ones too. */
  refusesPeople?: boolean
  /** Which frames the model can be pinned to. */
  frames: "start-and-end" | "start"
  /** Takes the output ratio from the start frame instead of a fixed one. */
  adaptiveRatio: boolean
  /** Makes no sound, whatever it is asked. */
  silent?: boolean
  /** Refuses WebP frames: JPEG and PNG only. */
  noWebp?: boolean
  /**
   * Staging a new scene with what is in some reference images. No model does
   * that and pins a frame at once.
   */
  references: {
    /** How many images it takes. */
    max: number
    /** How a prompt points at the nth one. */
    tag: (position: number) => string
    /** Set when it only makes some of its sizes or lengths this way. */
    resolutions?: readonly Resolution[]
    durations?: readonly number[]
  }
  /** Takes a recorded voice next to reference images, and speaks with it. */
  takesVoice?: boolean
  /** What each image it is given adds to the price. */
  usdPerInputImage?: number
  /** Frames per second of what it makes; an upscale is billed by the frame. */
  fps: number
  usdPerSecond: (resolution: Resolution, audio: boolean) => number
}

/**
 * Looks a price up by resolution. Asking for a resolution the model does not
 * list is a bug, and must not come out as a free generation.
 */
function byResolution(prices: Partial<Record<Resolution, number>>) {
  return (resolution: Resolution) => {
    const price = prices[resolution]
    if (price === undefined) throw new Error(`No price for ${resolution}.`)
    return price
  }
}

/** How a request names a resolution to this model. */
export function sizeFor(model: VideoModel, resolution: Resolution) {
  return (model.sizes?.[resolution] ?? RESOLUTIONS[resolution]) as `${number}x${number}`
}

/** What Grok Imagine calls 480p, according to its guide. */
const GROK_SIZES = { "480p": "854x480" } as const

/** Limits: the model's `input_limits` on AI Gateway. Tags: its guide. */
const seedanceReferences = (max: number) => ({
  max,
  tag: (position: number) => `[Image ${position}]`,
})
/** For models with no way of their own to point at an image. */
const plainTag = (position: number) => `reference image ${position}`

// Seedance bills per token, and a second of video is width x height x 24 / 1024
// tokens. The prices below are the per-second equivalents.

const SEEDANCE_2_5: VideoModel = {
  id: "bytedance/seedance-2.5",
  name: "Seedance 2.5",
  vendor: "ByteDance",
  description: "30-second storytelling with native audio",
  durations: [5, 10, 15, 30],
  aspectRatios: ASPECT_RATIOS,
  resolutions: ["480p", "720p", "1080p"],
  refusesPeople: true,
  frames: "start-and-end",
  adaptiveRatio: true,
  references: seedanceReferences(30),
  fps: 24,
  usdPerSecond: byResolution({ "480p": 0.103, "720p": 0.231, "1080p": 0.569 }),
}

const VEO_3_1_FAST: VideoModel = {
  id: "google/veo-3.1-fast-generate-001",
  name: "Veo 3.1 Fast",
  vendor: "Google",
  description: "Sharp, physical motion in short clips",
  durations: [4, 6, 8],
  aspectRatios: ["16:9", "9:16"],
  resolutions: ["720p", "1080p"],
  frames: "start-and-end",
  adaptiveRatio: false,
  noWebp: true,
  // With reference images Veo makes 8 seconds, whatever it is asked for.
  references: { max: 3, tag: plainTag, durations: [8] },
  fps: 24,
  usdPerSecond: (_resolution, audio) => (audio ? 0.15 : 0.1),
}

const SEEDANCE_2_6_FLASH: VideoModel = {
  id: "bytedance/seedance-2.6-flash",
  name: "Seedance 2.6 Flash",
  vendor: "ByteDance",
  description: "Seedance at a third of the price, for drafts",
  durations: [5, 10, 15, 30],
  aspectRatios: ASPECT_RATIOS,
  resolutions: ["480p", "720p", "1080p"],
  refusesPeople: true,
  frames: "start-and-end",
  adaptiveRatio: true,
  references: seedanceReferences(10),
  fps: 24,
  usdPerSecond: byResolution({ "480p": 0.041, "720p": 0.082, "1080p": 0.164 }),
}

const GROK_LITE: VideoModel = {
  id: "spacexai/grok-imagine-video-1.5-lite",
  name: "Grok Imagine 1.5 Lite",
  vendor: "SpaceXAI",
  description: "The cheapest clips, from a prompt or image",
  durations: [5, 10, 15],
  aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
  resolutions: ["480p", "720p", "1080p"],
  sizes: GROK_SIZES,
  frames: "start",
  adaptiveRatio: false,
  references: { max: 0, tag: plainTag },
  fps: 24,
  usdPerSecond: byResolution({ "480p": 0.02, "720p": 0.03, "1080p": 0.14 }),
}

const SEEDANCE_1_FAST: VideoModel = {
  id: "bytedance/seedance-v1.0-pro-fast",
  name: "Seedance 1.0 Pro Fast",
  vendor: "ByteDance",
  description: "Silent drafts for next to nothing",
  durations: [3, 5, 10],
  aspectRatios: ASPECT_RATIOS,
  resolutions: ["480p", "720p", "1080p"],
  silent: true,
  refusesPeople: true,
  frames: "start",
  adaptiveRatio: false,
  references: { max: 0, tag: plainTag },
  fps: 24,
  usdPerSecond: byResolution({ "480p": 0.0097, "720p": 0.0206, "1080p": 0.049 }),
}

const KLING_4: VideoModel = {
  id: "klingai/kling-4.0",
  name: "Kling 4.0",
  vendor: "Kling AI",
  description: "Natural people and motion, up to 4K, with audio",
  durations: [5, 10, 15, 30],
  aspectRatios: ASPECT_RATIOS,
  resolutions: ["720p", "1080p", "4k"],
  frames: "start-and-end",
  adaptiveRatio: false,
  noWebp: true,
  references: { max: 10, tag: plainTag },
  fps: 24,
  usdPerSecond: byResolution({ "720p": 0.157, "1080p": 0.235, "4k": 0.549 }),
}

const WAN_3: VideoModel = {
  id: "alibaba/wan-v3.0-video",
  name: "Wan 3.0",
  vendor: "Alibaba",
  description: "A low-cost all-rounder at 30 frames a second",
  durations: [5, 10, 15],
  aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
  resolutions: ["480p", "720p", "1080p"],
  sizes: { "480p": "832x480" },
  frames: "start-and-end",
  adaptiveRatio: true,
  references: { max: 10, tag: (position) => `Image ${position}` },
  fps: 30,
  usdPerSecond: byResolution({ "480p": 0.05, "720p": 0.1, "1080p": 0.2 }),
}

const HAPPYWAN: VideoModel = {
  id: "alibaba/happywan",
  name: "HappyWan",
  vendor: "Alibaba",
  description: "Takes people, frames and a voice to speak with",
  // It makes any length from 2 to 45 seconds. Short ones are for quick cuts.
  durations: [3, 5, 10, 15, 30],
  aspectRatios: ASPECT_RATIOS,
  resolutions: ["480p", "720p", "1080p"],
  sizes: { "480p": "832x480" },
  frames: "start-and-end",
  adaptiveRatio: true,
  references: { max: 10, tag: (position) => `Image ${position}` },
  takesVoice: true,
  fps: 24,
  usdPerSecond: byResolution({ "480p": 0.05, "720p": 0.1, "1080p": 0.2 }),
}

export const VIDEO_MODELS: readonly VideoModel[] = [
  {
    id: "bytedance/seedance-2.6",
    name: "Seedance 2.6",
    vendor: "ByteDance",
    description: "The flagship: up to 4K and 30 seconds, with audio",
    durations: [5, 10, 15, 30],
    aspectRatios: ASPECT_RATIOS,
    resolutions: ["720p", "1080p", "4k"],
    refusesPeople: true,
    frames: "start-and-end",
    adaptiveRatio: true,
    references: seedanceReferences(30),
    fps: 24,
    usdPerSecond: byResolution({ "720p": 0.253, "1080p": 0.622, "4k": 1.011 }),
  },
  KLING_4,
  SEEDANCE_2_6_FLASH,
  SEEDANCE_2_5,
  VEO_3_1_FAST,
  WAN_3,
  HAPPYWAN,
  {
    id: "spacexai/grok-imagine-video-1.5",
    name: "Grok Imagine 1.5",
    vendor: "SpaceXAI",
    description: "Stylised clips from a prompt or image",
    durations: [5, 10, 15],
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    resolutions: ["480p", "720p", "1080p"],
    sizes: GROK_SIZES,
    frames: "start",
    adaptiveRatio: false,
    references: {
      max: 7,
      tag: (position) => `<IMAGE_${position}>`,
      resolutions: ["480p", "720p"],
    },
    usdPerInputImage: 0.01,
    fps: 24,
    usdPerSecond: byResolution({ "480p": 0.08, "720p": 0.14, "1080p": 0.25 }),
  },
  GROK_LITE,
  SEEDANCE_1_FAST,
]

/**
 * What a blank form opens with. While developing that is the cheapest there
 * is: no model on AI Gateway goes below 480p, and one that does not go that
 * low opens on its own smallest size.
 */
const developing = process.env.NODE_ENV === "development"
export const DEFAULT_RESOLUTION: Resolution = developing ? "480p" : "720p"
export const DEFAULT_VIDEO_MODEL = developing
  ? GROK_LITE.id
  : VIDEO_MODELS[0].id

export function getVideoModel(id: string) {
  return VIDEO_MODELS.find((model) => model.id === id)
}

// ------------------------------------------------------------ assistant

/**
 * Who answers in the assistant, and what a million tokens cost. All of a call
 * that reads more than `longFrom` tokens costs `longTimes` as much.
 */
export const ASSISTANT_MODEL = {
  id: "anthropic/claude-haiku-5.5",
  usd: { read: 0.1, readAgain: 0.01, written: 0.5 },
  longFrom: 100_000,
  longTimes: 5,
} as const

/** What an organization needs to have to ask something. */
export const ASSISTANT_MIN_CREDITS = 5

/** What one call took. `readAgain` is the part of `read` it had cached. */
export type AssistantCall = { read: number; readAgain: number; written: number }

/** Provider cost of an answer, which takes a call for every step. */
export function assistantUsd(calls: AssistantCall[]) {
  const { usd, longFrom, longTimes } = ASSISTANT_MODEL
  return calls.reduce((sum, { read, readAgain, written }) => {
    const cost =
      (read - readAgain) * usd.read +
      readAgain * usd.readAgain +
      written * usd.written
    return sum + (cost * (read > longFrom ? longTimes : 1)) / 1_000_000
  }, 0)
}

// ----------------------------------------------------------- video edit

/**
 * What the studios and Edit Video run on: long clips, both frames, native
 * audio, clips and images as references. The cheap edition of the same model
 * does all of that too, so it stands in while developing.
 */
const STUDIO_MODEL = developing ? SEEDANCE_2_6_FLASH : SEEDANCE_2_5

/** The model behind Edit Video: it takes a clip and images as references. */
export const EDIT_MODEL = STUDIO_MODEL
/** The model that turns the user's intent into a shot-by-shot direction. */
export const DIRECTOR_MODEL =
  process.env.DIRECTOR_MODEL || "anthropic/claude-haiku-5.5"
/** The same where it has to watch a clip, which that one cannot. */
export const CLIP_DIRECTOR_MODEL = "google/gemini-3.8-flash"
/** It watches a minute of video and its sound, and writes a page about it. */
export const SAMPLE_USD = 0.02
/** A few pictures and a page of text for the direction model. */
export const PRODUCT_READ_USD = 0.002

export const EDIT_MODES = [
  {
    id: "motion",
    name: "Motion transfer",
    description: "Keep the motion, camera and timing. Rebuild the cast, scene and look.",
    image: "/art/modes/motion.jpg",
  },
  {
    id: "swap",
    name: "Objects swap",
    description: "Change one element, like a person, product or outfit. The rest stays.",
    image: "/art/modes/swap.jpg",
  },
] as const

export type EditMode = (typeof EDIT_MODES)[number]["id"]

/** The steps of the edit workflow, in order, as the task reports them. */
export const EDIT_STEPS = [
  "Reading your clip",
  "Writing the direction",
  "Generating the new video",
  "Saving",
] as const

export const EDIT_CLIP_SECONDS = { min: 4, max: 30 } as const
export const EDIT_MAX_REFERENCES = 4

/**
 * Making a clip out of another one. The clip is billed as input too, at a
 * lower rate: about 1.2x a plain generation of the same length. One cent
 * covers the direction step.
 */
export function editUsd(
  model: VideoModel,
  seconds: number,
  resolution: Resolution
) {
  return seconds * model.usdPerSecond(resolution, true) * 1.2 + 0.01
}

/** The video models of the editing room: both take a clip and change it. */
export const RETOUCH_VIDEO_MODELS: readonly VideoModel[] = developing
  ? [SEEDANCE_2_6_FLASH, SEEDANCE_2_5]
  : [SEEDANCE_2_5, SEEDANCE_2_6_FLASH]

export function getRetouchVideoModel(id: unknown) {
  return RETOUCH_VIDEO_MODELS.find((model) => model.id === id)
}

// -------------------------------------------------------------- studios

/**
 * What a shot or an ad can be made with: models that take pictures of people
 * and products as references. Seedance turns down people who look real, so
 * there have to be others.
 */
export const STUDIO_MODELS: readonly VideoModel[] = developing
  ? [STUDIO_MODEL, WAN_3, HAPPYWAN, KLING_4]
  : [STUDIO_MODEL, KLING_4, WAN_3, HAPPYWAN]

/**
 * What a film opens with: the one that keeps a face, a frame and a voice from
 * one shot to the next. A film is made on one model, whichever it is.
 */
export const FILM_MODEL = HAPPYWAN
/** Frames a second of everything that is cut together here. */
export const FILM_FPS = 24

/** What to change to for a picture of a person: it was seen to take them. */
export const PEOPLE_MODEL = WAN_3

/** The model of a shot or an ad; those from before there was a choice have none. */
export function getStudioModel(id: string | undefined) {
  return (id && getVideoModel(id)) || STUDIO_MODEL
}
/** Ads are short: the lengths Marketing Studio offers. */
export const MARKETING_DURATIONS = [5, 10, 15] as const
/** The models that speak: they generate a voice with the picture. */
export const LIPSYNC_MODELS: readonly VideoModel[] = developing
  ? [GROK_LITE, VEO_3_1_FAST, SEEDANCE_2_5]
  : [VEO_3_1_FAST, SEEDANCE_2_5, GROK_LITE]
/** A talking clip is one line, so the long durations are left out. */
export const LIPSYNC_MAX_SECONDS = 15

export function getLipsyncModel(id: string) {
  return LIPSYNC_MODELS.find((model) => model.id === id)
}

export function lipsyncDurations(model: VideoModel) {
  return model.durations.filter((duration) => duration <= LIPSYNC_MAX_SECONDS)
}

/**
 * Joining the shots of a film takes a machine, not a model: this is what
 * Trigger.dev asks for the one `join-film` runs on, $0.00017 a second, at a
 * second or two for each second of film. https://trigger.dev/pricing
 */
export function joinUsd(seconds: number, resolution: Resolution) {
  return 0.005 + seconds * (resolution === "1080p" ? 0.0004 : 0.0002)
}

// ---------------------------------------------------------------- image

export const IMAGE_ASPECT_RATIOS = ["1:1", "3:4", "4:3", "9:16", "16:9"] as const
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number]

export const IMAGE_MAX_COUNT = 4
/** How many reference images the form takes, whatever the model could. */
export const IMAGE_MAX_REFERENCES = 4
/**
 * How many a model is given in all, with what a prompt calls by @. Seedream
 * takes 10; Nano Banana takes 14, though not that many of one sort.
 */
const IMAGE_MAX_INPUTS = 10

export type ImageModel = {
  id: string
  name: string
  vendor: string
  description: string
  /** How many images it works from at most; 0 means prompt only. */
  maxReferences: number
  usdPerImage: number
  /** What each of those adds to the price of a call, see `drawingUsd`. */
  usdPerReference?: number
  /**
   * Set for a language model that draws: it is called as one, once per image,
   * and told how large to make it.
   */
  imageSize?: "1K" | "2K" | "4K"
  /** Set for a model that ignores a ratio and has to be given pixels. */
  sizes?: Record<ImageAspectRatio, `${number}x${number}`>
}

/** Seedream's 2K. It ignores a ratio, and takes no fewer pixels than this. */
const SEEDREAM_SIZES = {
  "1:1": "2048x2048",
  "3:4": "1728x2304",
  "4:3": "2304x1728",
  "9:16": "1440x2560",
  "16:9": "2560x1440",
} as const

/** About as many pixels as Muse makes by itself. */
const MUSE_SIZES = {
  "1:1": "1536x1536",
  "3:4": "1344x1792",
  "4:3": "1792x1344",
  "9:16": "1152x2048",
  "16:9": "2048x1152",
} as const

export const IMAGE_MODELS: readonly ImageModel[] = [
  {
    id: "google/gemini-nano-banana-3",
    name: "Nano Banana 3",
    vendor: "Google",
    description: "Follows long instructions, 2K, keeps faces and text",
    maxReferences: IMAGE_MAX_INPUTS,
    usdPerImage: 0.0504,
    // 1,120 input tokens each.
    usdPerReference: 0.0017,
    imageSize: "2K",
  },
  {
    id: "bytedance/seedream-5.5",
    name: "Seedream 5.5",
    vendor: "ByteDance",
    description: "Precise edits, the same subject every time",
    maxReferences: IMAGE_MAX_INPUTS,
    usdPerImage: 0.035,
    // Not on the gateway's price list; worked out from what three runs cost.
    usdPerReference: 0.008,
    sizes: SEEDREAM_SIZES,
  },
  {
    id: "bytedance/seedream-4.5",
    name: "Seedream 4.5",
    vendor: "ByteDance",
    description: "Precise, and good with references",
    maxReferences: IMAGE_MAX_INPUTS,
    usdPerImage: 0.04,
    sizes: SEEDREAM_SIZES,
  },
  {
    id: "bfl/flux-kontext-pro",
    name: "FLUX.1 Kontext Pro",
    vendor: "Black Forest Labs",
    description: "Edits one image from a text instruction",
    maxReferences: 1,
    usdPerImage: 0.04,
  },
  {
    id: "recraft/recraft-v4.1",
    name: "Recraft V4.1",
    vendor: "Recraft",
    description: "Design taste and clean typography",
    maxReferences: 0,
    usdPerImage: 0.035,
    sizes: {
      "1:1": "1024x1024",
      "3:4": "896x1216",
      "4:3": "1216x896",
      "9:16": "768x1344",
      "16:9": "1344x768",
    },
  },
  {
    id: "spacexai/grok-imagine-image",
    name: "Grok Imagine",
    vendor: "SpaceXAI",
    description: "Very fast drafts",
    maxReferences: 0,
    usdPerImage: 0.02,
  },
  {
    id: "meta/muse-image-2.0",
    name: "Muse Image 2.0",
    vendor: "Meta",
    description: "The cheapest drafts, with references too",
    sizes: MUSE_SIZES,
    maxReferences: IMAGE_MAX_INPUTS,
    usdPerImage: 0.01,
  },
]

/**
 * What a model charges for a number of images made from pictures. One with an
 * `imageSize` is sent the pictures again for every image, the others once.
 */
export function drawingUsd(model: ImageModel, count: number, pictures: number) {
  const calls = model.imageSize ? count : 1
  return (
    count * model.usdPerImage + calls * pictures * (model.usdPerReference ?? 0)
  )
}

export function getImageModel(id: string) {
  return IMAGE_MODELS.find((model) => model.id === id)
}

/** The image models of the editing room: they change what they are told to. */
export const RETOUCH_IMAGE_MODELS = IMAGE_MODELS.filter(({ id }) =>
  [
    "google/gemini-nano-banana-3",
    "bytedance/seedream-5.5",
    "bytedance/seedream-4.5",
  ].includes(id)
)

/** The models of Product Studio, which works from photos in the same way. */
export const PRODUCT_MODELS = [
  ...(developing
    ? // The cheapest one first.
      [...RETOUCH_IMAGE_MODELS].sort((a, b) => a.usdPerImage - b.usdPerImage)
    : RETOUCH_IMAGE_MODELS),
  ...IMAGE_MODELS.filter(({ id }) => id === "meta/muse-image-2.0"),
]

export function getProductModel(id: unknown) {
  return PRODUCT_MODELS.find((model) => model.id === id)
}

export function getRetouchImageModel(id: string) {
  return RETOUCH_IMAGE_MODELS.find((model) => model.id === id)
}

/**
 * Fills the part of an image that a mask marks, or the room around it. It
 * needs to be told what will be there, which the direction step works out:
 * that is the extra cent.
 */
export const FILL_MODEL = {
  id: "bfl/flux-pro-1.0-fill",
  name: "FLUX.1 Fill",
  usd: 0.05 + 0.01,
} as const

/** "16:9" as a number: how many times wider than high. */
export function ratioOf(ratio: string) {
  const [width, height] = ratio.split(":").map(Number)
  return width / height
}

/** The shape on offer that is closest to a picture's own. */
export function nearestRatio<Ratio extends string>(
  ratios: readonly Ratio[],
  shape: number
) {
  const off = (ratio: Ratio) => Math.abs(Math.log(ratioOf(ratio) / shape))
  return ratios.reduce((best, ratio) => (off(ratio) < off(best) ? ratio : best))
}

/**
 * Draws the still a shot of a film opens on. It puts no mark in the picture,
 * which would then be in the clip as well.
 */
export const STILL_MODEL: ImageModel = {
  ...IMAGE_MODELS[0],
  // As large as a clip needs to open on, and cheaper than 2K.
  imageSize: "1K",
  // The picture is 0.0336; what the model thinks before it came to the rest.
  usdPerImage: 0.0425,
}

/** How many reference images a member can attach for a model. */
export function imageUploads(model: ImageModel) {
  return Math.min(IMAGE_MAX_REFERENCES, model.maxReferences)
}

// -------------------------------------------------------------- upscale

/**
 * What one Topaz credit costs on AI Gateway, in USD. The gateway's model list
 * has no price for Topaz. Its model pages give one per model, and all three
 * come to this once divided by the credits in Topaz's own tables:
 * https://developer.topazlabs.com/getting-started/model-pricing
 */
const TOPAZ_CREDIT_USD = 0.08

function pixels(resolution: Resolution) {
  const [width, height] = RESOLUTIONS[resolution].split("x").map(Number)
  return width * height
}

/** Upscaling an image: one credit for every 8 megapixels that come out. */
export const IMAGE_UPSCALE = {
  id: "topaz/wonder-3.5",
  name: "Topaz Wonder 3.5",
  /** Just under the 8 that one credit pays for, so rounding cannot cost two. */
  megapixels: 7.95,
  usd: TOPAZ_CREDIT_USD,
} as const

export type UpscaleResolution = "1080p" | "4k"

export type FrameSize = { width: number; height: number }

export type VideoUpscaleModel = {
  id: string
  name: string
  description: string
  usd: (clip: {
    frames: number
    from: FrameSize
    to: UpscaleResolution
  }) => number
}

/**
 * What a clip of this resolution measures when nobody has looked: 4:3, the
 * smallest that is common. A smaller clip can cost more to make as large, so
 * this errs on the side that does not lose money.
 */
export function assumedSize(resolution: Resolution): FrameSize {
  const height = Number(RESOLUTIONS[resolution].split("x")[1])
  return { width: (height * 4) / 3, height }
}

export const VIDEO_UPSCALE_MODELS: readonly VideoUpscaleModel[] = [
  {
    id: "topaz/proteus",
    name: "Topaz Proteus",
    description: "Sharper and cleaner, true to the original",
    // Billed on the size after scaling by a whole step of 1, 2 or 4, at one
    // credit for about 515 megapixels of frames. The steps are Topaz's own:
    // https://developer.topazlabs.com/getting-started/model-pricing/video-models
    usd: ({ frames, from, to }) => {
      const area = from.width * from.height
      const scale = Math.sqrt(pixels(to) / area)
      const step = scale <= 1.2 ? 1 : scale <= 2.4 ? 2 : 4
      const billed = Math.max(area * step * step, pixels(to))
      return Math.ceil((frames * billed) / 515e6) * TOPAZ_CREDIT_USD
    },
  },
  {
    id: "topaz/starlight-precise-2.6",
    name: "Topaz Starlight",
    description: "Redraws faces and fine detail; slower",
    usd: ({ frames, to }) =>
      Math.ceil(frames / (to === "4k" ? 11.9179 : 26.0417)) * TOPAZ_CREDIT_USD,
  },
]

export function getVideoUpscaleModel(id: string) {
  return VIDEO_UPSCALE_MODELS.find((model) => model.id === id)
}

/**
 * The size a clip comes out at: its own shape, with as many pixels as the
 * resolution has at 16:9, which is what the price is for. Encoders want even
 * numbers, and H.264 takes no side over 4096, which a 21:9 clip would reach.
 */
export function upscaledSize(
  source: { width: number; height: number },
  to: UpscaleResolution
) {
  const scale = Math.min(
    Math.sqrt(pixels(to) / (source.width * source.height)),
    4096 / Math.max(source.width, source.height)
  )
  const even = (side: number) => Math.round((side * scale) / 2) * 2
  return { width: even(source.width), height: even(source.height) }
}

/** What a clip can be set in; no model is involved. */
export const REFRAME_RESOLUTIONS: readonly Resolution[] = [
  "480p",
  "720p",
  "1080p",
]

/** The size of a frame in this shape, with the pixels the resolution has. */
export function frameOf(ratio: AspectRatio, resolution: Resolution) {
  const height = Math.sqrt(pixels(resolution) / ratioOf(ratio))
  const even = (side: number) => Math.round(side / 2) * 2
  return { width: even(height * ratioOf(ratio)), height: even(height) }
}

/** The smallest resolution whose frame takes a clip without shrinking it. */
export function resolutionAround(
  clip: { width: number; height: number },
  ratio: AspectRatio
) {
  return (
    REFRAME_RESOLUTIONS.find((resolution) => {
      const frame = frameOf(ratio, resolution)
      return frame.width >= clip.width && frame.height >= clip.height
    }) ?? "1080p"
  )
}

/** The sizes a clip of this resolution can still grow to. */
export function upscaleTargets(from: Resolution): UpscaleResolution[] {
  return (["1080p", "4k"] as const).filter((to) => pixels(to) > pixels(from))
}

// ---------------------------------------------------------------- audio

export const SPEECH_MAX_CHARS = 3000

export type SpeechModel = {
  id: string
  name: string
  description: string
  usdPerChar: number
  /** Reads in a voice of its own: it knows none of `VOICES`. */
  ownVoice?: string
}

export const SPEECH_MODELS: readonly SpeechModel[] = [
  {
    id: "elevenlabs/eleven-v4",
    name: "Eleven v4",
    description: "The most expressive delivery",
    usdPerChar: 0.00008,
  },
  {
    id: "elevenlabs/eleven-v4-turbo",
    name: "Eleven v4 Turbo",
    description: "Half the cost, nearly as natural",
    usdPerChar: 0.00004,
  },
]

/** What a montage opens with: the cheaper one while developing. */
export const DEFAULT_SPEECH_MODEL = SPEECH_MODELS[developing ? 1 : 0].id

/**
 * What saver mode reads with. It costs nothing for now, but nobody promises
 * that it stays so, or that what it is sent is not kept: it is offered nowhere
 * else, and never picked without a word to the member.
 */
export const SAVER_SPEECH_MODEL: SpeechModel = {
  id: "fish-audio/s3-pro",
  name: "Fish S3 Pro",
  description: "Free drafts in one voice",
  usdPerChar: 0,
  ownVoice: "Free voice",
}
/** The same one without a fast lane, for when that does not answer. */
export const SAVER_SPEECH_FALLBACK = "fish-audio/s3-pro-free"

export function getSpeechModel(id: string) {
  return [...SPEECH_MODELS, SAVER_SPEECH_MODEL].find((model) => model.id === id)
}

/**
 * Music and sound effects, billed by the second that comes out. The lengths
 * are ones ElevenLabs takes: 3 seconds to 10 minutes, and half a second to 30.
 */
export const SOUND_MODELS = {
  music: {
    id: "elevenlabs/music-v2.5",
    name: "Eleven Music v2.5",
    usdPerSecond: 0.0025,
    durations: [15, 30, 60, 120, 180],
    maxChars: 2000,
  },
  "sound-effect": {
    id: "elevenlabs/sound-effects-v2",
    name: "Eleven Sound Effects v2",
    usdPerSecond: 0.002,
    durations: [2, 5, 10, 20, 30],
    maxChars: 450,
  },
} as const

/** Laying sound under a video takes a machine for a minute, not a model. */
export const SOUNDTRACK_USD = 0.01

/** Writes down what is said in a video, and when. */
export const TRANSCRIBE_MODEL = {
  id: "elevenlabs/scribe-v2",
  name: "Scribe v2",
  usdPerSecond: 0.0000556,
}
/** The longest video that gets captions, in seconds. */
export const CAPTIONS_MAX_SECONDS = 600

/** Provider and machine cost of writing captions on a video. */
export function captionsUsd(seconds: number, known: boolean) {
  return (
    joinUsd(seconds, "1080p") +
    (known ? 0 : seconds * TRANSCRIBE_MODEL.usdPerSecond)
  )
}

export type Voice = {
  /** ElevenLabs voice id. */
  id: string
  name: string
  gender: "Female" | "Male"
  tone: string
  /** Swatch color, so voices are told apart at a glance. */
  color: string
}

export const VOICES: readonly Voice[] = [
  { id: "21m00Tcm4TlvDq8ikWAM", name: "Rachel", gender: "Female", tone: "Calm narrator", color: "#d1fe17" },
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Bella", gender: "Female", tone: "Soft and warm", color: "#ff7ab6" },
  { id: "cgSgspJ2msm6clMCkdW9", name: "Jessica", gender: "Female", tone: "Bright and young", color: "#5ec8ff" },
  { id: "AZnzlk1XvdvUeBnXmlld", name: "Domi", gender: "Female", tone: "Confident", color: "#ffb347" },
  { id: "pNInz6obpgDQGcFmaJgB", name: "Adam", gender: "Male", tone: "Deep narrator", color: "#9d8cff" },
  { id: "ErXwobaYiN019PkySvjV", name: "Antoni", gender: "Male", tone: "Friendly", color: "#4be3a4" },
  { id: "TxGEqnHWrfWFTfGW9XjX", name: "Josh", gender: "Male", tone: "Energetic", color: "#ff6b5e" },
  { id: "VR6AewLTigWG4xSOukaG", name: "Arnold", gender: "Male", tone: "Gravelly", color: "#c9cbd0" },
]

export function getVoice(id: string) {
  return VOICES.find((voice) => voice.id === id)
}

/** Who is heard in a voiceover. */
export function voiceName({ model, voice }: { model: string; voice: string }) {
  return getSpeechModel(model)?.ownVoice ?? getVoice(voice)?.name ?? "Voiceover"
}

// ---------------------------------------------------------------- saver

/**
 * The cheapest video model for a job, at its smallest size. A picture may show
 * a person, so a model that turns people away is not given any.
 */
export function saverVideoModel(
  models: readonly VideoModel[],
  { frames = 0, references = false }: { frames?: number; references?: boolean }
) {
  const able = models.filter(
    (model) =>
      (frames < 2 || model.frames === "start-and-end") &&
      (!references || model.references.max > 0) &&
      ((frames === 0 && !references) || !model.refusesPeople)
  )
  const usd = (model: VideoModel) =>
    model.usdPerSecond(model.resolutions[0], true)
  return (able.length > 0 ? able : models).reduce((best, model) =>
    usd(model) < usd(best) ? model : best
  )
}

/** The cheapest image model that works from that many pictures. */
export function saverImageModel(
  models: readonly ImageModel[],
  pictures: number
) {
  const able = models.filter((model) => model.maxReferences >= pictures)
  return (able.length > 0 ? able : models).reduce((best, model) =>
    drawingUsd(model, 1, pictures) < drawingUsd(best, 1, pictures)
      ? model
      : best
  )
}
