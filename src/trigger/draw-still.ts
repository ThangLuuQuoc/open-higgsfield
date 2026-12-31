import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import { STILL_MODEL } from "@/lib/catalog"
import type { StillSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  STILL_STEPS,
  findChoice,
} from "@/lib/studios"
import { drawImages } from "@/src/trigger/draw"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** The picture as the model is told it, after which one shows what. */
function instruct(settings: StillSettings) {
  const { prompt, like, elements = [] } = settings
  const image = (position: number) => `image ${position}`
  const rig = [
    findChoice(CINEMA_GENRES, settings.genre),
    findChoice(CINEMA_CAMERAS, settings.camera),
    findChoice(CINEMA_LENSES, settings.lens),
    findChoice(CINEMA_FOCALS, settings.focal),
    findChoice(CINEMA_APERTURES, settings.aperture),
    findChoice(CINEMA_LIGHTING, settings.lighting),
  ].flatMap((choice) => (choice?.direction ? [choice.direction] : []))

  return [
    "Draw one frame of a live-action film: the very first frame of the shot described below, at the moment before anything in it happens. Whoever is about to speak still has their mouth closed.",
    like &&
      "Image 1 is a frame from earlier in the same film. Keep its colours, grain and style. Where the same people or the same place come back, they look as they do there, with the same clothes and things around them. The framing is new, and so is everything the shot says is different.",
    elements.length > 0 && introduce(elements, image, like ? 1 : 0),
    `The shot: ${spellOut(prompt, elements)}`,
    rig.length > 0 && `How it is filmed:\n${rig.join("\n")}`,
    "The result is a single full frame, as the camera saw it: no borders, black bars, panels, captions or added text, and no camera or crew in sight.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

/**
 * Cinema Studio: the picture a shot of a film can open on. It costs a small
 * part of the clip, so this is where to find out that a shot is wrong.
 */
export const drawStillTask = task({
  id: "draw-still",
  // A retry would bill the provider for a second picture.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "still") {
      throw new AbortTaskRunError("Not a still.")
    }

    reportStep(STILL_STEPS[0])
    const { model, like, elements, aspectRatio } = settings
    const references = await Promise.all(
      [...(like ? [like] : []), ...imagesOf(elements)].map(readReference)
    )
    const images = await drawImages({
      model,
      text: instruct(settings),
      references,
      aspectRatio,
      imageSize: STILL_MODEL.imageSize,
    })

    reportStep(STILL_STEPS[1])
    return completeGeneration(row, images)
  },
})
