import { generateImage } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import { IMAGE_UPSCALE } from "@/lib/catalog"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/**
 * Upscale: one of the organization's images, made larger by Topaz. Only the
 * width is set, so the image keeps its own shape.
 */
export const upscaleImageTask = task({
  id: "upscale-image",
  // A retry would bill the provider for a second pass.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "image-upscale") {
      throw new AbortTaskRunError("Not an image upscale.")
    }

    reportStep("Upscaling your image")
    const [width, height] = settings.aspectRatio.split(":").map(Number)
    const { image } = await generateImage({
      model: IMAGE_UPSCALE.id,
      prompt: { images: [await readReference(settings.source)] },
      providerOptions: {
        topaz: {
          outputWidth: Math.floor(
            Math.sqrt((IMAGE_UPSCALE.megapixels * 1e6 * width) / height)
          ),
        },
      },
    })

    reportStep("Saving")
    return completeGeneration(row, [
      { body: image.uint8Array, contentType: image.mediaType },
    ])
  },
})
