import {
  CAPTION_STYLES,
  getCaptionStyle,
  type CaptionStyle,
} from "@/lib/captions"
import {
  DEFAULT_RESOLUTION,
  DEFAULT_SPEECH_MODEL,
  REFRAME_RESOLUTIONS,
  VOICES,
  getSpeechModel,
  getVoice,
  type Resolution,
} from "@/lib/catalog"
import type { MontageScriptSettings, MontageSettings } from "@/lib/generation"
import { parseProduct, type ProductFacts } from "@/lib/product"
import { parseSample, type Sample } from "@/lib/sample"
import {
  LIPSYNC_CHARS_PER_SECOND,
  MARKETING_ASPECT_RATIOS,
} from "@/lib/studios"

export type MontageRatio = (typeof MARKETING_ASPECT_RATIOS)[number]

/** A clip or photo of the shop, kept with the montage. */
export type MontageMedia = {
  id: string
  /** File key. */
  file: string
  /** Length of a clip, in seconds. */
  seconds?: number
}

/** One line of the script, and what is seen while it is said. */
export type MontageLine = {
  id: string
  text: string
  /** Which of the media; null until one is picked. */
  mediaId: string | null
  /** Who says it: the voiceover, or the clip with the sound it came with. */
  sound: "voice" | "clip"
  /** The beat of the sample it stands for: how long that is, how it is shot. */
  like?: { seconds: number; shot: string }
}

export type MontageMusic = { file: string; name: string; volume: number }

/** The last seconds: the product, what it costs and what to do next. */
export type MontageCard = {
  on: boolean
  mediaId: string | null
  name: string
  price: string
  action: string
}

/** What stays the same from the first line to the last. */
export type MontageLook = {
  model: string
  voice: string
  captions: CaptionStyle | "none"
  music: MontageMusic | null
  aspectRatios: MontageRatio[]
  resolution: Resolution
}

/** An ad cut from the shop's own clips and photos, shared by the organization. */
export type Montage = {
  id: string
  title: string
  /** What the member wants from the ad; may be empty. */
  brief: string
  /** What its page says about the product, when it came from a link. */
  product: ProductFacts | null
  /** An ad whose rhythm the script follows. */
  sample: Sample | null
  media: MontageMedia[]
  /** The script. The first line is the opening. */
  lines: MontageLine[]
  /** Other openings: each makes one more video, with the rest the same. */
  openings: MontageLine[]
  card: MontageCard
  look: MontageLook
  /** Goes up with every save, so an older copy cannot undo a newer one. */
  version: number
}

/** A montage as the list of them shows it. */
export type MontageTile = {
  id: string
  title: string
  lines: number
  seconds: number
  updatedAt: number
  /** The newest video of it, or else the first of its media. */
  cover: string | null
}

export const MONTAGE_PATH = "/studios/marketing/montage"
export const MONTAGE_TITLE_MAX = 120
export const MONTAGE_BRIEF_MAX = 2000
export const MONTAGE_MAX_MEDIA = 12
export const MONTAGE_MAX_LINES = 14
/** Besides the first one. */
export const MONTAGE_MAX_OPENINGS = 2
export const MONTAGE_LINE_MAX = 240
/** How long a script can be asked to last, in seconds. */
export const MONTAGE_LENGTHS = [15, 25, 40, 60] as const
export const MONTAGE_CARD_SECONDS = 2.5
/** How much of a clip that speaks for itself is used. */
export const MONTAGE_CLIP_SECONDS = 20
const CARD_MAX = { name: 80, price: 40, action: 40 }

export const MONTAGE_CARD_LIMITS = CARD_MAX

export const NEW_MONTAGE: Omit<Montage, "id" | "version"> = {
  title: "",
  brief: "",
  product: null,
  sample: null,
  media: [],
  lines: [],
  openings: [],
  card: { on: true, mediaId: null, name: "", price: "", action: "" },
  look: {
    model: DEFAULT_SPEECH_MODEL,
    voice: VOICES[0].id,
    captions: CAPTION_STYLES[0].id,
    music: null,
    aspectRatios: ["9:16"],
    resolution: DEFAULT_RESOLUTION,
  },
}

export function newLine(change: Partial<MontageLine> = {}): MontageLine {
  return {
    id: crypto.randomUUID(),
    text: "",
    mediaId: null,
    sound: "voice",
    ...change,
  }
}

export function montageTitle({ title }: { title: string }) {
  return title.trim() || "Untitled montage"
}

export function isClip({ file }: { file: string }) {
  return /\.(mp4|mov)$/.test(file)
}

/** About how long a line is on screen; the voice has the last word. */
export function lineSeconds(line: MontageLine, media: MontageMedia[]) {
  if (line.sound === "clip") {
    const clip = media.find(({ id }) => id === line.mediaId)
    return Math.min(MONTAGE_CLIP_SECONDS, clip?.seconds ?? 5)
  }
  return Math.max(1.2, line.text.trim().length / LIPSYNC_CHARS_PER_SECOND + 0.2)
}

export function montageSeconds({
  lines,
  media,
  card,
}: Pick<Montage, "lines" | "media" | "card">) {
  const said = lines.reduce((sum, line) => sum + lineSeconds(line, media), 0)
  return Math.round(said + (card.on && said > 0 ? MONTAGE_CARD_SECONDS : 0))
}

/** How long the ad lasts with each of its openings, the one it has first. */
function versionSeconds(
  montage: Pick<Montage, "lines" | "openings" | "media" | "card">
) {
  const { lines, openings } = montage
  return [lines[0], ...openings].map((opening) =>
    montageSeconds({ ...montage, lines: [opening, ...lines.slice(1)] })
  )
}

/** What a script, or other openings for one, cannot be written without. */
export function scriptProblem(
  { media, lines, sample }: Pick<Montage, "media" | "lines" | "sample">,
  part: MontageScriptSettings["part"]
) {
  if (part === "sample") return sample ? null : "Add a video ad first."
  if (media.length === 0) return "Add a clip or a photo first."
  if (part === "openings" && !lines.some(({ text }) => text.trim())) {
    return "Write the script first."
  }
  return null
}

/** What stops a line from being cut, if anything. */
export function lineProblem(line: MontageLine, media: MontageMedia[]) {
  const picture = media.find(({ id }) => id === line.mediaId)
  if (!picture) return "Pick a clip or a photo."
  if (line.sound === "clip") {
    return isClip(picture) ? null : "A photo has no sound of its own."
  }
  return line.text.trim() ? null : "Write what is said."
}

/**
 * What a montage is built with, or why it cannot be yet. The browser shows its
 * price from this; the server works it out again from what is saved.
 */
export function buildSettings(
  montage: Omit<Montage, "id" | "version">
):
  | { settings: MontageSettings; problem: null }
  | { settings: null; problem: string } {
  const { media, lines, openings, card, look } = montage
  const fail = (problem: string) => ({ settings: null, problem })

  if (lines.length === 0) return fail("Write the script first.")
  if (look.aspectRatios.length === 0) return fail("Pick a shape for the video.")
  const all = [...lines, ...openings]
  const broken = all.filter((line) => lineProblem(line, media)).length
  if (broken > 0) {
    return fail(
      `${broken} ${broken === 1 ? "line needs" : "lines need"} words or a picture.`
    )
  }

  const fileOf = (id: string | null) =>
    media.find((item) => item.id === id)?.file
  const made = ({ text, mediaId, sound }: MontageLine) => ({
    text: text.trim(),
    file: fileOf(mediaId)!,
    sound,
  })
  const { model, voice, captions, music, aspectRatios, resolution } = look
  const written = card.name.trim() || card.price.trim() || card.action.trim()
  const seconds = versionSeconds(montage)

  return {
    problem: null,
    settings: {
      kind: "montage",
      prompt: montageTitle(montage),
      openings: [lines[0], ...openings].map(made),
      lines: lines.slice(1).map(made),
      model,
      voice,
      captions: captions === "none" ? null : captions,
      ...(music && { music }),
      ...(card.on &&
        written && {
          card: {
            file: fileOf(card.mediaId),
            name: card.name.trim(),
            price: card.price.trim(),
            action: card.action.trim(),
          },
        }),
      aspectRatios,
      resolution,
      duration: Math.max(...seconds),
      totalSeconds: seconds.reduce((sum, each) => sum + each, 0),
    },
  }
}

const LETTERS = "ABC"

/** Which of its videos an output of a montage is, by its position. */
export function outputName(settings: MontageSettings, index: number) {
  const versions = settings.openings.length
  const ratio = settings.aspectRatios[Math.floor(index / versions)]
  return versions > 1
    ? `${ratio} · Opening ${LETTERS[index % versions]}`
    : ratio
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value : null
}

function isId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

/** Every item read, or null when one of them is malformed. */
function list<Item>(
  value: unknown,
  max: number,
  read: (item: unknown) => Item | null
): Item[] | null {
  if (!Array.isArray(value) || value.length > max) return null
  const items = value.map(read)
  return items.every((item) => item !== null) ? (items as Item[]) : null
}

function parseLine(value: unknown): MontageLine | null {
  if (!isRecord(value)) return null
  const { id, mediaId, sound } = value
  const said = text(value.text, MONTAGE_LINE_MAX)
  if (!isId(id) || said === null) return null
  if (mediaId !== null && !isId(mediaId)) return null
  if (sound !== "voice" && sound !== "clip") return null
  const line: MontageLine = { id, text: said, mediaId, sound }
  if (value.like === undefined) return line
  if (!isRecord(value.like)) return null
  const { seconds } = value.like
  const shot = text(value.like.shot, 300)
  if (shot === null || typeof seconds !== "number" || !(seconds > 0))
    return null
  return { ...line, like: { seconds, shot } }
}

/**
 * Validates an untrusted montage; null when it is malformed. Every file has to
 * be one that is kept with it, which `keeps` says.
 */
export function parseMontage(
  body: unknown,
  keeps: (file: string) => boolean
): Omit<Montage, "id"> | null {
  if (!isRecord(body) || !isRecord(body.card) || !isRecord(body.look))
    return null
  const kept = (value: unknown, type: RegExp) =>
    typeof value === "string" && type.test(value) && keeps(value)

  const title = text(body.title, MONTAGE_TITLE_MAX)
  const brief = text(body.brief, MONTAGE_BRIEF_MAX)
  const product = body.product === null ? null : parseProduct(body.product)
  const version = body.version as number
  if (title === null || brief === null || !Number.isInteger(version))
    return null
  if (body.product !== null && !product) return null
  // A page opened before there were samples does not send one.
  const sample = body.sample
    ? parseSample(body.sample, (file) => kept(file, /./))
    : null
  if (body.sample && !sample) return null

  const media = list(
    body.media,
    MONTAGE_MAX_MEDIA,
    (item): MontageMedia | null => {
      if (!isRecord(item) || !isId(item.id)) return null
      if (!kept(item.file, /\.(jpg|png|webp|mp4|mov)$/)) return null
      const { id, file, seconds } = item as MontageMedia
      if (seconds === undefined) return { id, file }
      return typeof seconds === "number" && seconds > 0 && seconds < 36_000
        ? { id, file, seconds }
        : null
    }
  )
  const lines = list(body.lines, MONTAGE_MAX_LINES, parseLine)
  const openings = list(body.openings, MONTAGE_MAX_OPENINGS, parseLine)
  if (!media || !lines || !openings) return null
  const ids = [...media, ...lines, ...openings].map(({ id }) => id)
  if (new Set(ids).size < ids.length) return null

  const { card, look } = body
  const name = text(card.name, CARD_MAX.name)
  const price = text(card.price, CARD_MAX.price)
  const action = text(card.action, CARD_MAX.action)
  if (name === null || price === null || action === null) return null
  if (typeof card.on !== "boolean") return null
  if (card.mediaId !== null && !isId(card.mediaId)) return null

  const model = getSpeechModel(String(look.model))
  const voice = getVoice(String(look.voice))
  const captions =
    look.captions === "none" ? "none" : getCaptionStyle(look.captions)?.id
  const resolution = look.resolution as Resolution
  const aspectRatios = MARKETING_ASPECT_RATIOS.filter(
    (ratio) =>
      Array.isArray(look.aspectRatios) && look.aspectRatios.includes(ratio)
  )
  if (!model || model.ownVoice || !voice || !captions) return null
  if (!REFRAME_RESOLUTIONS.includes(resolution)) return null

  let music: MontageMusic | null = null
  if (look.music !== null) {
    if (!isRecord(look.music) || !kept(look.music.file, /\.(mp3|wav)$/))
      return null
    const { file, volume } = look.music as MontageMusic
    const called = text(look.music.name, 80)
    if (called === null || typeof volume !== "number") return null
    if (!(volume >= 0 && volume <= 100)) return null
    music = { file, name: called, volume }
  }

  return {
    title,
    brief,
    product,
    sample,
    media,
    lines,
    openings,
    card: { on: card.on, mediaId: card.mediaId, name, price, action },
    look: {
      model: model.id,
      voice: voice.id,
      captions,
      music,
      aspectRatios,
      resolution,
    },
    version,
  }
}
