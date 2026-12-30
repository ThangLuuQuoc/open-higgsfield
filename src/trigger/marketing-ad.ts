import { generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { DIRECTOR_MODEL, getStudioModel, sizeFor } from "@/lib/catalog"
import type { MarketingSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { quoteProduct } from "@/lib/product"
import { MARKETING_STEPS, getAdFormat, type AdFormat } from "@/lib/studios"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  reportStep,
  settleFailure,
  toSee,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** Who and what the brief calls, among the images; empty when it calls none. */
function introduceCalled({ elements = [], products, model }: MarketingSettings) {
  const { tag } = getStudioModel(model).references
  return elements.length > 0
    ? introduce(elements, tag, products.length)
    : ""
}

/** What the model is told when the director step cannot be used. */
function fallbackDirection(settings: MarketingSettings, format: AdFormat) {
  const name = settings.product ? `The product is "${settings.product.name}", ` : "The product is "
  return `${format.direction} ${name}exactly the one in the reference images: same shape, colours, label and logo. ${spellOut(settings.prompt, settings.elements)}`.trim()
}

/**
 * Step one: a vision model looks at the product photos and writes the ad for
 * the chosen format, so the video model is told what the product is and how
 * it must look instead of guessing from the images alone.
 */
async function writeAd(
  settings: MarketingSettings,
  format: AdFormat,
  images: (string | Uint8Array)[]
) {
  const brief = settings.prompt
    ? `Brief: ${spellOut(settings.prompt, settings.elements)}`
    : "No brief: build the ad from the product and the format."

  try {
    const { text } = await generateText({
      model: DIRECTOR_MODEL,
      instructions: `You direct a video model that makes ${settings.duration}-second product ads in ${settings.aspectRatio}. You are given photos of the product, sometimes what its page says about it, the ad format and an optional brief. ${format.direction} Write one instruction of at most 120 words for the video model. Say what the product is and describe its shape, colours and label so it stays exactly as photographed (refer to the photos as "the reference image(s)"). Then describe the ad beat by beat, with sound, for this format. Keep the spoken lines of the brief word for word, in their own language. Claim only what the brief or the page says, and invent no prices or on-screen text. When some of the images are introduced by name, use those names, written exactly like that. Reply with the instruction only.`,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: [
                settings.product && quoteProduct(settings.product),
                brief,
                introduceCalled(settings),
              ]
                .filter(Boolean)
                .join("\n\n"),
            },
            ...images.map((image) => ({
              type: "image" as const,
              image: toSee(image),
            })),
          ],
        },
      ],
    })
    return text.trim() || fallbackDirection(settings, format)
  } catch (error) {
    log.warn("Writing the ad failed, using the template", { error })
    return fallbackDirection(settings, format)
  }
}

/**
 * Marketing Studio: product photos become a video ad in one of the formats.
 * A director model studies the photos and writes the ad, then the video
 * model generates it with the photos as references.
 */
export const marketingAdTask = task({
  id: "marketing-ad",
  // A retry would start, and bill the provider for, a second generation.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "marketing") {
      throw new AbortTaskRunError("Not an ad.")
    }

    const format = getAdFormat(settings.format)!

    reportStep(MARKETING_STEPS[0])
    const references = await referenceImages([
      ...settings.products,
      ...imagesOf(settings.elements),
    ])
    const ad = await writeAd(
      settings,
      format,
      references.map(({ data }) => data)
    )
    const direction = [ad, introduceCalled(settings)].filter(Boolean).join("\n\n")
    log.info("Ad written", { direction })

    reportStep(MARKETING_STEPS[1])
    const video = await generateVideo({
      model: getStudioModel(settings.model).id,
      prompt: direction,
      inputReferences: references,
      duration: settings.duration,
      aspectRatio: settings.aspectRatio,
      resolution: sizeFor(getStudioModel(settings.model), settings.resolution),
      generateAudio: true,
    })

    reportStep(MARKETING_STEPS[2])
    return completeGeneration(row, [video])
  },
})
