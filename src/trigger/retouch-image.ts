import { generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import sharp from "sharp"
import { log } from "./log"

import { DIRECTOR_MODEL, nearestRatio } from "@/lib/catalog"
import type { ImageRetouchSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { LIGHTS } from "@/lib/retouch"
import { findChoice } from "@/lib/studios"
import { drawImages } from "@/src/trigger/draw"
import {
  fill,
  markArea,
  readMask,
  readPicture,
  shrink,
  stretch,
  type Picture,
} from "@/src/trigger/fill"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
  type GeneratedFile,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** The shapes both models that redraw a picture can give it. */
const SHAPES = [
  "1:1",
  "3:4",
  "4:3",
  "2:3",
  "3:2",
  "9:16",
  "16:9",
  "21:9",
] as const

const list = new Intl.ListFormat("en", { type: "conjunction" })

/** The change as a model that redraws the whole picture is told it. */
function instruct(settings: ImageRetouchSettings) {
  const { tool, prompt, references, elements = [] } = settings
  // The image itself is the first one.
  const attached = references.map((_, index) => `image ${index + 2}`)
  const from = attached.length > 0 && `shown in ${list.format(attached)}`

  const task = {
    person: `Replace the person in image 1 with the one ${from || "described below"}: that face, hair, age and build, in their own clothes unless the request says otherwise. Keep the pose, the expression, the framing, the place and the light of image 1, and everybody else in it.`,
    background: `Replace the background of image 1 with the one ${from || "described below"}. Keep who and what is in front exactly as it is: same face, clothes, shape, colours, pose, size and position. Match its light and shadows to the new background, so that it belongs there.`,
    relight: `Change only the light in image 1, to ${findChoice(LIGHTS, settings.light)?.direction}. Keep everybody and everything in it, the place, the framing and all text exactly as they are. Shadows, reflections and skin follow the new light.`,
    area: "",
    reframe: "",
  }[tool]

  return [
    `Edit image 1. ${task}`,
    elements.length > 0 &&
      introduce(
        elements,
        (position) => `image ${position}`,
        1 + references.length
      ),
    prompt && `Request: ${spellOut(prompt, elements)}`,
    "The result is one photo with the framing of image 1, without borders or added text.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

/** Swap person, Background and Relight: the whole picture, drawn again. */
async function redraw(settings: ImageRetouchSettings) {
  const [source, ...others] = await Promise.all(
    [
      settings.source,
      ...settings.references,
      ...imagesOf(settings.elements),
    ].map(readReference)
  )
  const picture = await readPicture(source)

  reportStep("Editing your image")
  const [image] = await drawImages({
    model: settings.model,
    text: instruct(settings),
    references: [picture.data, ...others],
    aspectRatio: nearestRatio(SHAPES, picture.width / picture.height),
  })
  return image
}

/**
 * What will be in the part that is filled, in the words the model that fills
 * needs: it takes a description of what is there afterwards, in English, and
 * neither an order nor nothing at all.
 */
async function describeFill(
  settings: ImageRetouchSettings,
  picture: Picture,
  mask: Buffer
) {
  const removing = settings.tool === "area" && !settings.prompt
  const task =
    settings.tool === "reframe"
      ? "The photo is being given another shape. The marked part is new, empty room around it. Describe what is there when the scene simply goes on past the old edges: the same place, light, lens and style, and no new people or objects unless the request asks for them."
      : removing
        ? "Whatever is under the marked part is being removed. Describe only the background that is seen there once it is gone. Do not mention what was removed, not even to say that it is not there."
        : "The marked part is being changed as the request says. Describe what is in it afterwards, so that it fits the rest of the photo in light, perspective and style."

  try {
    const { text } = await generateText({
      model: DIRECTOR_MODEL,
      instructions: `You write prompts for a model that fills the marked part of a photo. You are given the photo, and the same photo with that part marked in magenta. ${task} Write in English, whatever language the request is in, except for words that are to be read in the photo. At most 60 words. Never mention the marking. Reply with the description only.`,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: settings.prompt
                ? `Request: ${settings.prompt}`
                : "No request.",
            },
            { type: "image", image: await shrink(sharp(picture.data)) },
            { type: "image", image: await markArea(picture, mask) },
          ],
        },
      ],
    })
    if (text.trim()) return text.trim()
  } catch (error) {
    log.warn("Describing the fill failed, using the request", { error })
  }

  return (
    settings.prompt ||
    "The surrounding background goes on here without a seam, with the same texture, light and style."
  )
}

/** Edit an area and Reframe: only the marked part is new. */
async function fillIn(settings: ImageRetouchSettings): Promise<GeneratedFile> {
  const source = await readPicture(await readReference(settings.source))
  const { picture, mask } =
    settings.tool === "reframe"
      ? await stretch(source, settings.aspectRatio!)
      : {
          picture: source,
          mask: await readMask(await readReference(settings.mask!), source),
        }

  reportStep("Looking at your image")
  const text = await describeFill(settings, picture, mask)
  log.info("Fill described", { text })

  reportStep("Editing your image")
  const image = await fill(picture, mask, text)
  return settings.source.endsWith(".jpg")
    ? {
        body: await image
          .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
          .toBuffer(),
        contentType: "image/jpeg",
      }
    : { body: await image.png().toBuffer(), contentType: "image/png" }
}

/** The editing room: one thing changed about an image. */
export const retouchImageTask = task({
  id: "retouch-image",
  // Holds a few uncompressed copies of a large picture.
  machine: "medium-1x",
  // A retry would bill the provider for a second edit.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "image-retouch") {
      throw new AbortTaskRunError("Not an image edit.")
    }

    reportStep("Reading your image")
    const filled = settings.tool === "area" || settings.tool === "reframe"
    const image = await (filled ? fillIn(settings) : redraw(settings))
    const { width, height } = await sharp(image.body).metadata()

    reportStep("Saving")
    return completeGeneration(row, [image], {
      ...settings,
      size: { width, height },
    })
  },
})
