import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import type { ImageSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { drawImages } from "@/src/trigger/draw"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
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
    const { model, aspectRatio, count } = settings
    const references = await Promise.all(
      [...settings.references, ...imagesOf(settings.elements)].map(readReference)
    )
    const images = await drawImages(
      { model, text: instruct(settings), references, aspectRatio },
      count
    )

    reportStep("Saving")
    return completeGeneration(row, images)
  },
})
