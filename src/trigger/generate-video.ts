import { generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { DIRECTOR_MODEL, getVideoModel, sizeFor } from "@/lib/catalog"
import {
  imagesOf,
  introduce,
  keepNames,
  spellOut,
  type StudioElement,
} from "@/lib/mentions"
import { getPreset } from "@/lib/presets"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceFile,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/**
 * Rewrites a short idea into a fuller shot description. The generation is
 * already paid for, so if this fails the member's own prompt is used.
 */
async function enhance(prompt: string, called: StudioElement[]) {
  try {
    const { text } = await generateText({
      model: DIRECTOR_MODEL,
      instructions: `You write prompts for a text-to-video model. Rewrite the user's idea as one vivid paragraph of at most 90 words: subject, action, setting, light, lens and mood. Keep every detail the user gave.${keepNames(called)} Do not add camera movement. Reply with the prompt only.`,
      prompt,
    })
    return text.trim() || prompt
  } catch (error) {
    log.warn("Enhancing the prompt failed, using it as written", { error })
    return prompt
  }
}

/**
 * Create Video: text to video, image to video when frames are pinned, or
 * reference to video when the prompt calls a character, place or product.
 * The route handler has already charged for it and created the row; this
 * generates the clip, stores it and records how the run ended.
 */
export const generateVideoTask = task({
  id: "generate-video",
  // A 4K clip is held in memory while it is stored.
  machine: "medium-1x",
  // A retry would start, and bill the provider for, a second generation.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "video") {
      throw new AbortTaskRunError("Not a video generation.")
    }

    const model = getVideoModel(settings.model)!
    const direction = getPreset(settings.preset)?.direction

    const called = settings.elements ?? []

    let text = spellOut(settings.prompt, called)
    if (settings.enhance) {
      reportStep("Enhancing your prompt")
      text = await enhance(text, called)
    }
    if (direction) text = `${text}\n\n${direction}`
    if (called.length > 0) {
      text = `${text}\n\n${introduce(called, model.references.tag)}`
    }

    reportStep("Generating your video")
    const [startFrame, endFrame, references] = await Promise.all([
      settings.startFrame && referenceFile(settings.startFrame),
      settings.endFrame && referenceFile(settings.endFrame),
      referenceImages(imagesOf(called)),
    ])

    const video = await generateVideo({
      model: model.id,
      duration: settings.duration,
      resolution: sizeFor(model, settings.resolution),
      generateAudio: settings.audio,
      // With a start frame, models that can take the ratio from it must.
      aspectRatio:
        startFrame && model.adaptiveRatio ? "adaptive" : settings.aspectRatio,
      ...(startFrame && endFrame
        ? {
            prompt: text,
            frameImages: [
              { image: startFrame, frameType: "first_frame" as const },
              { image: endFrame, frameType: "last_frame" as const },
            ],
          }
        : startFrame
          ? { prompt: { image: startFrame, text } }
          : {
              prompt: text,
              ...(references.length > 0 && { inputReferences: references }),
            }),
    })

    reportStep("Saving")
    return completeGeneration(row, [video])
  },
})
