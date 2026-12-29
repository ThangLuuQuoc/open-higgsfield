import { generateText, jsonSchema, Output } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { DIRECTOR_MODEL } from "@/lib/catalog"
import { listElements } from "@/lib/elements"
import type { AdIdeasSettings } from "@/lib/generation"
import {
  castRule,
  readMentions,
  recallNames,
  type StudioElement,
} from "@/lib/mentions"
import { quoteProduct, type AdIdea } from "@/lib/product"
import { deleteObjects } from "@/lib/storage"
import { AD_IDEAS, MARKETING_FORMATS, getAdFormat } from "@/lib/studios"
import {
  completeGeneration,
  loadGeneration,
  referenceImages,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"
import { isAutoVeoEnabled } from "@/src/trigger/autoveo"

const IDEAS = jsonSchema<{ ideas: AdIdea[] }>({
  type: "object",
  properties: {
    ideas: {
      type: "array",
      description: `Exactly ${AD_IDEAS}, each with its own angle.`,
      items: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "The angle in two to five words.",
          },
          format: {
            type: "string",
            enum: MARKETING_FORMATS.map(({ id }) => id),
          },
          brief: { type: "string", description: "What happens in the ad." },
        },
        required: ["title", "format", "brief"],
      },
    },
  },
  required: ["ideas"],
})

const FORMATS = MARKETING_FORMATS.map(
  ({ id, direction }) => `${id}: ${direction}`
).join("\n")

function instructions({ duration }: AdIdeasSettings, called: StudioElement[]) {
  return `You write short video ads. You are given a product, as facts from its page, photos or both, and sometimes what the advertiser wants. Write ${AD_IDEAS} different scripts for a ${duration}-second ad, each selling the product from another angle: a problem it solves, a moment it belongs to, what makes it unlike the rest.

Pick for each script the format that suits it, and use a different one each time unless the advertiser asks for one:
${FORMATS}

Write each script in at most 90 words: what is seen from beginning to end, and the spoken lines word for word, in quotation marks. Someone can say about ${Math.round(duration * 2.5)} words in that time. Write in the language the advertiser writes in, or else in that of the product's page. Claim only what the facts or the photos show: no prices, no numbers, no results and no awards of your own. Describe no text on the screen.${castRule(called, "script")}`
}

/** The scripts as the form takes them, with the names called again. */
function toIdeas(ideas: AdIdea[], called: StudioElement[]): AdIdea[] {
  return ideas
    .filter(({ brief }) => brief.trim())
    .slice(0, AD_IDEAS)
    .map(({ title, format, brief }) => ({
      title: title.trim().slice(0, 80),
      // A model may still answer with something that is not on the list.
      format: (getAdFormat(format) ?? MARKETING_FORMATS[0]).id,
      brief: recallNames(brief.trim(), called).slice(0, 2000),
    }))
}

/**
 * Marketing Studio: scripts for a product, to choose from before an ad is
 * paid for. They are kept in the generation, which has no files of its own.
 */
export const adIdeasTask = task({
  id: "ad-ideas",
  // It asks the model a second time itself.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "ad-ideas") {
      throw new AbortTaskRunError("Not a request for scripts.")
    }

    reportStep("Writing your scripts")
    const { prompt, product, products } = settings
    const { called } = prompt.includes("@")
      ? readMentions(prompt, await listElements(row.orgId))
      : { called: [] }
    const photos = await referenceImages(products)
    const facts = [
      product && quoteProduct(product),
      prompt && `What the advertiser wants: ${prompt}`,
      photos.length > 0 && "Photos of the product:",
    ]

    let ideas: AdIdea[] = []
    for (let attempt = 1; attempt <= 2 && ideas.length === 0; attempt++) {
      try {
        const { output } = await generateText({
          model: DIRECTOR_MODEL,
          output: Output.object({ schema: IDEAS }),
          instructions: instructions(settings, called),
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: facts.filter(Boolean).join("\n\n") },
                ...photos.map(({ data }) => ({
                  type: "image" as const,
                  image: new URL(data),
                })),
              ],
            },
          ],
        })
        ideas = toIdeas(output.ideas, called)
      } catch (error) {
        log.warn("Writing the scripts failed", { error, attempt })
      }
    }

    // Only the model needed them; the form still has the uploads.
    await deleteObjects(products)
    if (
      ideas.length === 0 &&
      isAutoVeoEnabled() &&
      !process.env.AI_GATEWAY_API_KEY?.trim()
    ) {
      const subject = product?.name || prompt.trim() || "this product"
      const about = product?.about ? ` Highlight: ${product.about.slice(0, 160)}.` : ""
      ideas = toIdeas(
        [
          {
            title: "Creator first impression",
            format: "ugc",
            brief: `Handheld phone video of a creator holding ${subject} in natural window light, showing it up close to the camera and reacting genuinely.${about}`,
          },
          {
            title: "Clean studio hero",
            format: "product-shot",
            brief: `Slow cinematic push-in on ${subject} set on a textured surface with soft rim lighting, crisp reflections and subtle motion around it.${about}`,
          },
          {
            title: "Hands-on unboxing",
            format: "unboxing",
            brief: `Close-up top-down and angled shots of hands opening and revealing ${subject}, turning it smoothly to show its finish and key details.${about}`,
          },
        ],
        called
      )
      log.info("Using local AutoVeo fallback ad ideas (no AI_GATEWAY_API_KEY set)")
    }
    if (ideas.length === 0) {
      throw new AbortTaskRunError(
        "The scripts could not be written. Try again."
      )
    }
    return completeGeneration(row, [], { ...settings, products: [], ideas })
  },
})
