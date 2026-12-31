import { jsonSchema } from "ai"
import sharp from "sharp"

import {
  PLAN_ITEMS_MAX,
  PLAN_KINDS,
  type Plan,
  type PlanItem,
  type PlanKind,
  type PlanSettings,
} from "@/lib/assistant"
import {
  ASPECT_RATIOS,
  DEFAULT_RESOLUTION,
  DEFAULT_SPEECH_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_ASPECT_RATIOS,
  IMAGE_MAX_COUNT,
  IMAGE_MAX_REFERENCES,
  IMAGE_MODELS,
  LIPSYNC_MODELS,
  MARKETING_DURATIONS,
  PEOPLE_MODEL,
  PRODUCT_MODELS,
  SAVER_SPEECH_MODEL,
  SPEECH_MODELS,
  STUDIO_MODELS,
  VIDEO_MODELS,
  VOICES,
  getImageModel,
  getLipsyncModel,
  getProductModel,
  getSpeechModel,
  getVideoModel,
  lipsyncDurations,
  nearestRatio,
  ratioOf,
  saverImageModel,
  saverVideoModel,
  type Resolution,
  type VideoModel,
} from "@/lib/catalog"
import { ElementError } from "@/lib/elements"
import { creditCost } from "@/lib/generation"
import { parseRequest } from "@/lib/generations"
import { readMentions, type StudioElement } from "@/lib/mentions"
import { getPreset, presets } from "@/lib/presets"
import {
  LIPSYNC_DELIVERIES,
  LIPSYNC_LINE_MAX,
  LIPSYNC_VOICES,
  MARKETING_ASPECT_RATIOS,
  MARKETING_FORMATS,
  MARKETING_MAX_PRODUCTS,
  PRODUCT_MAX_PHOTOS,
  PRODUCT_MODES,
  PRODUCT_SCENES,
  findChoice,
  getAdFormat,
  getProductMode,
  lipsyncMaxChars,
} from "@/lib/studios"
import { readReference } from "@/src/trigger/shared"

/** The pictures the assistant may use, by what it calls them. */
export type Pictures = Map<string, string>

/** One thing to make, the way the assistant asks for it. */
export type Proposal = {
  kind: PlanKind
  title: string
  prompt: string
  pictures?: string[]
  model?: string
  aspectRatio?: string
  seconds?: number
  resolution?: string
  count?: number
  sound?: boolean
  camera?: string
  format?: string
  mode?: string
  scene?: string
  voice?: string
  delivery?: string
  line?: string
}

const text = (description: string) => ({ type: "string" as const, description })
const oneOf = (values: readonly string[], description: string) => ({
  type: "string" as const,
  enum: [...values],
  description,
})
const ids = (choices: readonly { id: string }[]) => choices.map(({ id }) => id)

export const PROPOSAL = jsonSchema<{ title: string; items: Proposal[] }>({
  type: "object",
  properties: {
    title: text("The plan in two to six words, in the member's language."),
    items: {
      type: "array",
      description: `What to make, 1 to ${PLAN_ITEMS_MAX}.`,
      items: {
        type: "object",
        properties: {
          kind: oneOf(PLAN_KINDS, "Which studio makes it."),
          title: text("What it is, in two to six words, for the member."),
          prompt: text(
            "What is seen, or for lipsync and audio exactly what is said."
          ),
          pictures: {
            type: "array",
            items: { type: "string" },
            description: "Names of the pictures it works from.",
          },
          model: text("Leave out unless there is a reason to pick another."),
          aspectRatio: oneOf(ASPECT_RATIOS, "The shape."),
          seconds: { type: "number", description: "Length of a clip." },
          resolution: text("Leave out unless the member asks."),
          count: {
            type: "number",
            description: "How many images. 1 if unsure.",
          },
          sound: { type: "boolean", description: "video: with sound." },
          camera: text("video: id of a camera preset."),
          format: oneOf(ids(MARKETING_FORMATS), "marketing: the kind of ad."),
          mode: oneOf(ids(PRODUCT_MODES), "product: what to make."),
          scene: oneOf(ids(PRODUCT_SCENES), "product: where it is."),
          voice: text("lipsync or audio: which voice."),
          delivery: oneOf(ids(LIPSYNC_DELIVERIES), "lipsync: how it is said."),
          line: text("product, avatar: what they will say in a later clip."),
        },
        required: ["kind", "title", "prompt"],
      },
    },
  },
  required: ["title", "items"],
})

/** Why something cannot be made this way, in words for the assistant. */
class PlanError extends Error {}

function nearest(options: readonly number[], wanted: number) {
  return options.reduce((best, option) =>
    Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best
  )
}

/** The shape asked for, or the closest one there is. */
function shape<Ratio extends string>(
  offered: readonly Ratio[],
  asked: string | undefined,
  fallback: Ratio
) {
  const wanted = asked ? ratioOf(asked) : NaN
  return wanted > 0 ? nearestRatio(offered, wanted) : fallback
}

function sharpness(
  { resolutions }: VideoModel,
  asked: string | undefined,
  saver: boolean
) {
  return (
    resolutions.find((resolution) => resolution === asked) ??
    (saver ? resolutions[0] : undefined) ??
    resolutions.find((resolution) => resolution === DEFAULT_RESOLUTION) ??
    (resolutions[0] as Resolution)
  )
}

/** A name such as "Rachel" or an id, as either may be written. */
function byName<T extends { id: string; name: string }>(
  choices: readonly T[],
  asked: string | undefined
) {
  const name = asked?.trim().toLowerCase()
  return choices.find(
    (choice) =>
      choice.id.toLowerCase() === name || choice.name.toLowerCase() === name
  )
}

/** Fills in what was left open, and puts files in place of their names. */
function toSettings(
  proposal: Proposal,
  known: Pictures,
  elements: StudioElement[],
  saver: boolean
): PlanSettings {
  const { kind, aspectRatio, seconds, resolution } = proposal
  const prompt = proposal.prompt.trim()
  const files = (proposal.pictures ?? []).map((name) => {
    const key = known.get(name.trim())
    if (!key) throw new PlanError(`There is no picture called "${name}".`)
    return key
  })
  const { called } = readMentions(prompt, elements)
  const hasPerson = called.some(({ type }) => type === "character")

  const pick = <T>(
    found: T | undefined,
    otherwise: T,
    models: readonly { id: string }[]
  ) => {
    if (proposal.model && !found) {
      throw new PlanError(
        `${kind} has no model "${proposal.model}". It has: ${ids(models).join(", ")}.`
      )
    }
    return found ?? otherwise
  }
  const atMost = (max: number) => {
    if (files.length > max) {
      throw new PlanError(`It works from ${max} pictures at most.`)
    }
    return files
  }
  const count = Math.min(
    IMAGE_MAX_COUNT,
    Math.max(1, Math.round(proposal.count ?? 1))
  )

  switch (kind) {
    case "image": {
      const model = pick(
        getImageModel(proposal.model ?? ""),
        saver
          ? saverImageModel(IMAGE_MODELS, files.length + called.length)
          : PRODUCT_MODELS[0],
        IMAGE_MODELS
      )
      return {
        kind,
        prompt,
        model: model.id,
        aspectRatio: shape(IMAGE_ASPECT_RATIOS, aspectRatio, "1:1"),
        count,
        references: atMost(Math.min(model.maxReferences, IMAGE_MAX_REFERENCES)),
      }
    }
    case "video": {
      const model = pick(
        getVideoModel(proposal.model ?? ""),
        saver
          ? saverVideoModel(VIDEO_MODELS, {
              frames: files.length,
              references: called.length > 0,
            })
          : files.length > 0 || called.length > 0
            ? PEOPLE_MODEL
            : getVideoModel(DEFAULT_VIDEO_MODEL)!,
        VIDEO_MODELS
      )
      const [startFrame, endFrame] = atMost(
        model.frames === "start-and-end" ? 2 : 1
      )
      return {
        kind,
        prompt,
        model: model.id,
        preset: (getPreset(proposal.camera ?? "") ?? presets[0]).slug,
        duration: nearest(
          (called.length > 0 && model.references.durations) || model.durations,
          seconds ?? 5
        ),
        aspectRatio: shape(model.aspectRatios, aspectRatio, "16:9"),
        resolution: sharpness(model, resolution, saver),
        audio: !model.silent && (proposal.sound ?? true),
        enhance: true,
        startFrame,
        endFrame,
      }
    }
    case "product": {
      const mode = getProductMode(proposal.mode)?.id ?? "photo"
      const line = proposal.line?.trim()
      return {
        kind,
        mode,
        prompt,
        products: atMost(PRODUCT_MAX_PHOTOS),
        // Whoever is in it is called with @.
        person: [],
        scene: (findChoice(PRODUCT_SCENES, proposal.scene) ?? PRODUCT_SCENES[0])
          .id,
        ...(mode === "avatar" && line && { line }),
        model: pick(
          getProductModel(proposal.model),
          saver ? saverImageModel(PRODUCT_MODELS, 1) : PRODUCT_MODELS[0],
          PRODUCT_MODELS
        ).id,
        aspectRatio: shape(
          IMAGE_ASPECT_RATIOS,
          aspectRatio,
          mode === "photo" ? "1:1" : "9:16"
        ),
        count,
      }
    }
    case "marketing": {
      const model = pick(
        STUDIO_MODELS.find(({ id }) => id === proposal.model),
        saver
          ? saverVideoModel(STUDIO_MODELS, { references: true })
          : hasPerson
            ? PEOPLE_MODEL
            : STUDIO_MODELS[0],
        STUDIO_MODELS
      )
      return {
        kind,
        prompt,
        format: (getAdFormat(proposal.format) ?? MARKETING_FORMATS[0]).id,
        model: model.id,
        products: atMost(MARKETING_MAX_PRODUCTS),
        duration: nearest(MARKETING_DURATIONS, seconds ?? 5),
        aspectRatio: shape(MARKETING_ASPECT_RATIOS, aspectRatio, "9:16"),
        resolution: sharpness(model, resolution, saver),
      }
    }
    case "lipsync": {
      const model = pick(
        getLipsyncModel(proposal.model ?? ""),
        saver
          ? saverVideoModel(LIPSYNC_MODELS, { frames: 1 })
          : LIPSYNC_MODELS[0],
        LIPSYNC_MODELS
      )
      const [portrait] = atMost(1)
      if (!portrait) throw new PlanError("It needs a picture of who speaks.")
      const duration = lipsyncDurations(model).find(
        (length) =>
          length >= (seconds ?? 0) && lipsyncMaxChars(length) >= prompt.length
      )
      if (!duration) {
        throw new PlanError(
          `Too long for ${model.name}: at most ${lipsyncMaxChars(Math.max(...lipsyncDurations(model)))} characters, and this has ${prompt.length}.`
        )
      }
      return {
        kind,
        prompt,
        portrait,
        model: model.id,
        voice: (byName(LIPSYNC_VOICES, proposal.voice) ?? LIPSYNC_VOICES[0]).id,
        delivery: (
          findChoice(LIPSYNC_DELIVERIES, proposal.delivery) ??
          LIPSYNC_DELIVERIES[0]
        ).id,
        duration,
        aspectRatio: shape(model.aspectRatios, aspectRatio, "9:16"),
        resolution: sharpness(model, resolution, saver),
      }
    }
    case "audio":
      return {
        kind,
        prompt,
        model: pick(
          getSpeechModel(proposal.model ?? ""),
          saver ? SAVER_SPEECH_MODEL : getSpeechModel(DEFAULT_SPEECH_MODEL)!,
          SPEECH_MODELS
        ).id,
        voice: (byName(VOICES, proposal.voice) ?? VOICES[0]).id,
      }
  }
}

/**
 * Most models give a clip the shape of the picture it opens on. The plan has
 * to say that shape, and not the one that was asked for.
 */
async function shapeOfClip(settings: PlanSettings, asked: string | undefined) {
  if (settings.kind !== "video" && settings.kind !== "lipsync") return settings
  const [model, key] =
    settings.kind === "video"
      ? [getVideoModel(settings.model), settings.startFrame]
      : [getLipsyncModel(settings.model), settings.portrait]
  if (!key || !model?.adaptiveRatio) return settings

  const picture = await readReference(key).catch(() => {
    throw new PlanError("One of its pictures is not there any more.")
  })
  const { width, height } = (await sharp(picture).metadata()).autoOrient
  const aspectRatio = nearestRatio(model.aspectRatios, width / height)
  if (asked && shape(model.aspectRatios, asked, aspectRatio) !== aspectRatio) {
    throw new PlanError(
      `A clip gets the shape of the picture it opens on, and this one is ${aspectRatio}. Either leave out aspectRatio and tell the member that the clip will be ${aspectRatio}, or, when the shape matters to them, plan the picture again in ${asked} first and the clip after that.`
    )
  }
  return { ...settings, aspectRatio }
}

/** Checks one part of a plan the way its studio would check the request. */
async function toItem(
  orgId: string,
  proposal: Proposal,
  known: Pictures,
  elements: StudioElement[],
  saver: boolean
): Promise<PlanItem> {
  if ((proposal.line?.length ?? 0) > LIPSYNC_LINE_MAX) {
    throw new PlanError(`The line is over ${LIPSYNC_LINE_MAX} characters.`)
  }
  const settings = await shapeOfClip(
    toSettings(proposal, known, elements, saver),
    proposal.aspectRatio
  )
  const parsed = await parseRequest(orgId, settings)
  if (!parsed) {
    throw new PlanError(
      "The studio does not take this combination. Check that there is a prompt, that it is not too long, and that the pictures are JPEG or PNG."
    )
  }
  return {
    id: crypto.randomUUID(),
    title: proposal.title.trim().slice(0, 80) || proposal.kind,
    // With what the prompt calls, which is part of the price.
    settings: parsed.settings as PlanSettings,
  }
}

export type Proposed =
  | { plan: Plan; problems?: undefined }
  | { plan?: undefined; problems: { item: number; problem: string }[] }

/**
 * Turns what the assistant proposes into a plan the member can start, or says
 * what is wrong with it. It is all or nothing: a plan is shown as it was meant.
 */
export async function toPlan(
  orgId: string,
  { title, items }: { title: string; items: Proposal[] },
  known: Pictures,
  elements: StudioElement[],
  /** Whether what was left open is to be as cheap as it can. */
  saver = false
): Promise<Proposed> {
  if (items.length === 0 || items.length > PLAN_ITEMS_MAX) {
    return {
      problems: [
        { item: 0, problem: `A plan has 1 to ${PLAN_ITEMS_MAX} items.` },
      ],
    }
  }
  const made: PlanItem[] = []
  const problems: { item: number; problem: string }[] = []
  for (const [index, proposal] of items.entries()) {
    try {
      made.push(await toItem(orgId, proposal, known, elements, saver))
    } catch (error) {
      if (!(error instanceof PlanError || error instanceof ElementError)) {
        throw error
      }
      problems.push({ item: index + 1, problem: error.message })
    }
  }
  return problems.length > 0
    ? { problems }
    : { plan: { title: title.trim().slice(0, 80), items: made } }
}

export function planCredits({ items }: Plan) {
  return items.reduce((sum, { settings }) => sum + creditCost(settings), 0)
}
