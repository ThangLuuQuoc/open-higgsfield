import { generateSpeech } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { SAVER_SPEECH_FALLBACK, getSpeechModel } from "@/lib/catalog"
import type { AudioSettings } from "@/lib/generation"

import {
  completeGeneration,
  loadGeneration,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** How long the free voice may take, and then its slower twin, which needs it. */
const FREE_SECONDS = 45
const FREE_SLOW_SECONDS = 240

/**
 * Reads with the free voice. When that one is busy or gone, the slower free
 * one gets a try; never one that costs, which was not what was agreed.
 */
async function readForFree({ model, prompt }: AudioSettings) {
  const read = (id: string, seconds: number) =>
    generateSpeech({
      model: id,
      text: prompt,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(seconds * 1000),
    })
  try {
    return await read(model, FREE_SECONDS)
  } catch (error) {
    log.warn("The free voice did not answer, trying the slow one", { error })
  }
  reportStep("Waiting for the free voice")
  try {
    return await read(SAVER_SPEECH_FALLBACK, FREE_SLOW_SECONDS)
  } catch (error) {
    log.error("The free voices do not answer", { error })
    throw new AbortTaskRunError(
      "The free voice is not available right now. Try again later, or turn off saver mode."
    )
  }
}

/** Text to Speech: reads the script in the chosen voice and stores the audio. */
export const generateSpeechTask = task({
  id: "generate-speech",
  // A retry would bill the provider for the script twice.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "audio") {
      throw new AbortTaskRunError("Not a voiceover.")
    }

    reportStep("Recording your voiceover")
    const { audio } = getSpeechModel(settings.model)?.ownVoice
      ? await readForFree(settings)
      : await generateSpeech({
          model: settings.model,
          text: settings.prompt,
          voice: settings.voice,
        })

    reportStep("Saving")
    return completeGeneration(row, [
      { body: audio.uint8Array, contentType: audio.mediaType },
    ])
  },
})
