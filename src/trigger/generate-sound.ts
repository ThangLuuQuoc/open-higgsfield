import { generateSpeech } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import { SOUND_MODELS } from "@/lib/catalog"
import {
  completeGeneration,
  loadGeneration,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/**
 * Music and sound effects. Both models are called the way a voice is, with
 * what to make in place of the script and no voice.
 */
export const generateSoundTask = task({
  id: "generate-sound",
  // A retry would bill the provider twice.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "music" && settings.kind !== "sound-effect") {
      throw new AbortTaskRunError("Not music or a sound effect.")
    }

    const music = settings.kind === "music"
    reportStep(music ? "Composing your music" : "Making your sound effect")
    const { audio } = await generateSpeech({
      model: SOUND_MODELS[settings.kind].id,
      text: settings.prompt,
      providerOptions: {
        elevenlabs: music
          ? {
              musicLengthMs: settings.duration * 1000,
              forceInstrumental: settings.instrumental,
            }
          : { durationSeconds: settings.duration, loop: settings.loop },
      },
    })

    reportStep("Saving")
    return completeGeneration(row, [
      { body: audio.uint8Array, contentType: audio.mediaType },
    ])
  },
})
