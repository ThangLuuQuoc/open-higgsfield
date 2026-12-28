import { generateImage, generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { getImageModel } from "@/lib/catalog"
import type { ImageSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
  type GeneratedFile,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** What the model is told: the prompt, after who and what is in the images. */
function instruct({ prompt, references, elements = [] }: ImageSettings) {
  if (elements.length === 0) return prompt
  const tag = (position: number) => `image ${position}`
  const known = introduce(elements, tag, references.length)
  return `${known}\n\n${spellOut(prompt, elements)}`
}

/**
 * One image from a language model that draws. It may answer in words instead,
 * so it is asked a second time before the generation is given up.
 */
async function draw(
  settings: ImageSettings,
  references: Uint8Array[],
  imageSize: string
): Promise<GeneratedFile> {
  for (let attempt = 1; ; attempt++) {
    const { files, text } = await generateText({
      model: settings.model,
      messages: [
        {
          role: "user",
          content: [
            ...references.map((image) => ({ type: "image" as const, image })),
            { type: "text", text: instruct(settings) },
          ],
        },
      ],
      providerOptions: {
        google: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: settings.aspectRatio, imageSize },
        },
      },
    })

    const image = files.find((file) => file.mediaType.startsWith("image/"))
    if (image) return { body: image.uint8Array, contentType: image.mediaType }
    log.warn("The model answered without an image", { text, attempt })
    if (attempt === 2) {
      throw new AbortTaskRunError(
        "The model did not make an image of this. Try describing it differently."
      )
    }
  }
}

/** The whole batch from a model that only makes images, in one call. */
async function generateBatch(
  settings: ImageSettings,
  references: Uint8Array[]
): Promise<GeneratedFile[]> {
  const text = instruct(settings)
  const { images } = await generateImage({
    model: settings.model,
    prompt: references.length > 0 ? { images: references, text } : text,
    n: settings.count,
    aspectRatio: settings.aspectRatio,
  })
  return images.map((image) => ({
    body: image.uint8Array,
    contentType: image.mediaType,
  }))
}

/**
 * Create Image: text to image, or from images when some are attached or the
 * prompt calls a character, place or product.
 */
export const generateImageTask = task({
  id: "generate-image",
  // A retry would bill the provider for a second batch.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "image") {
      throw new AbortTaskRunError("Not an image generation.")
    }

    reportStep("Generating your images")
    const references = await Promise.all(
      [...settings.references, ...imagesOf(settings.elements)].map(readReference)
    )

    const imageSize = getImageModel(settings.model)?.imageSize
    const images = imageSize
      ? await Promise.all(
          Array.from({ length: settings.count }, () =>
            draw(settings, references, imageSize)
          )
        )
      : await generateBatch(settings, references)

    reportStep("Saving")
    return completeGeneration(row, images)
  },
})
