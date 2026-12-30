import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { upscaledSize } from "@/lib/catalog"
import { readClipInfo } from "@/lib/mp4"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  readReference,
  referenceFile,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** Enhancing takes several minutes for every second of a large clip. */
const TIMEOUT_MS = 90 * 60 * 1000

/**
 * Upscale: one of the organization's clips, made larger by Topaz. Nothing in
 * it is generated anew, so there is no prompt; the sound is carried over.
 */
export const upscaleVideoTask = task({
  id: "upscale-video",
  // A 4K clip is held in memory while it is stored.
  machine: "medium-1x",
  // A retry would start, and bill the provider for, a second pass.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "video-upscale") {
      throw new AbortTaskRunError("Not a video upscale.")
    }

    reportStep("Reading your clip")
    const source = readClipInfo(await readReference(settings.source))
    if (!source) throw new AbortTaskRunError("The clip could not be read.")
    const size = upscaledSize(source, settings.resolution)
    log.info("Upscaling a clip", { source, size })

    reportStep("Upscaling your video")
    const video = await generateVideo(
      {
        model: settings.model,
        prompt: "",
        inputReferences: [
          { data: await referenceFile(settings.source), mediaType: "video/mp4" },
        ],
        resolution: `${size.width}x${size.height}`,
        providerOptions: {
          topaz: {
            source,
            // Its default, H.265, does not play in every browser.
            output: { videoEncoder: "H264", container: "mp4" },
          },
        },
      },
      TIMEOUT_MS
    )

    reportStep("Saving")
    return completeGeneration(row, [video])
  },
})
