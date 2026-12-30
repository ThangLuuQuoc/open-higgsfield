import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import { EDIT_MODEL, EDIT_STEPS, sizeFor } from "@/lib/catalog"
import type { VideoEditSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { directEdit } from "@/src/trigger/direct-edit"
import {
  AS_LONG_AS_THE_CLIP,
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceFile,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

const BRIEFS = {
  motion:
    "MOTION TRANSFER. The output must keep the reference clip's motion, choreography, camera movement, framing and timing beat for beat, while the cast, the setting and the visual style are rebuilt.",
  swap: "OBJECTS SWAP. The output must be the reference clip unchanged, same motion, camera, light and background, except for one element that is replaced.",
}

/** Who and what the request calls, among the images; empty when none. */
function introduceCalled({ elements = [], references }: VideoEditSettings) {
  return elements.length > 0
    ? introduce(elements, EDIT_MODEL.references.tag, references.length)
    : ""
}

/** What the model is told when the director step cannot be used. */
function fallbackDirection(settings: VideoEditSettings) {
  const subject =
    settings.references.length > 0 ? "the subject from the reference images" : ""
  const prompt = spellOut(settings.prompt, settings.elements)

  return settings.mode === "motion"
    ? `Recreate the reference video's exact motion, camera movement and timing${subject ? ` with ${subject}` : ""}. ${prompt}`.trim()
    : `Keep the reference video exactly as it is, but replace the main element${subject ? ` with ${subject}` : ""}. ${prompt}`.trim()
}

/**
 * Edit Video: a multi-step workflow over an uploaded clip. It reads the clip
 * and references, has a director model write the instruction, generates the
 * new video with the clip as a motion and content reference, and stores it.
 *
 * Each step is reported through run metadata, and the long generation step
 * waits with the run suspended, so the workflow survives restarts and costs
 * nothing while the provider works.
 */
export const editVideoTask = task({
  id: "edit-video",
  // A retry would start, and bill the provider for, a second generation.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "video-edit") {
      throw new AbortTaskRunError("Not a video edit.")
    }

    reportStep(EDIT_STEPS[0])
    const [clip, references] = await Promise.all([
      referenceFile(settings.clip),
      referenceImages([...settings.references, ...imagesOf(settings.elements)]),
    ])

    reportStep(EDIT_STEPS[1])
    const direction = await directEdit({
      brief: BRIEFS[settings.mode],
      request: settings.prompt
        ? `Request: ${spellOut(settings.prompt, settings.elements)}`
        : "No written request: use the reference images.",
      known: introduceCalled(settings),
      clip,
      images: references.map(({ data }) => data),
      fallback: fallbackDirection(settings),
    })

    reportStep(EDIT_STEPS[2])
    const video = await generateVideo({
      model: EDIT_MODEL.id,
      prompt: direction,
      inputReferences: [
        { data: clip, mediaType: "video/mp4" },
        ...references,
      ],
      duration: AS_LONG_AS_THE_CLIP,
      // The new video keeps the clip's shape.
      aspectRatio: "adaptive",
      resolution: sizeFor(EDIT_MODEL, settings.resolution),
      generateAudio: true,
    })

    reportStep(EDIT_STEPS[3])
    return completeGeneration(row, [video])
  },
})
