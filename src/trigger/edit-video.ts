import { generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import {
  DIRECTOR_MODEL,
  EDIT_MODEL,
  EDIT_STEPS,
  RESOLUTIONS,
} from "@/lib/catalog"
import { editDuration, type VideoEditSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceUrl,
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
 * Step two: a vision model watches the clip, looks at the references and
 * turns the member's intent into a precise instruction for the video model,
 * naming what moves, what stays and what changes.
 */
async function writeDirection(
  settings: VideoEditSettings,
  clipUrl: string,
  imageUrls: string[]
) {
  const request = settings.prompt
    ? `Request: ${spellOut(settings.prompt, settings.elements)}`
    : "No written request: use the reference images."

  try {
    const { text } = await generateText({
      model: DIRECTOR_MODEL,
      instructions: `You direct a video-to-video model. You are given a reference clip, optional reference images of characters or objects, and the user's request. ${BRIEFS[settings.mode]} Write one instruction of at most 120 words for the video model. Describe the clip's motion and camera concretely, say exactly what is replaced and by what (refer to the images as "the reference image(s)"), and what must stay. When some of the images are introduced by name, use those names, written exactly like that. Reply with the instruction only.`,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: [request, introduceCalled(settings)]
                .filter(Boolean)
                .join("\n\n"),
            },
            { type: "file", data: new URL(clipUrl), mediaType: "video/mp4" },
            ...imageUrls.map((url) => ({
              type: "image" as const,
              image: new URL(url),
            })),
          ],
        },
      ],
    })
    return text.trim() || fallbackDirection(settings)
  } catch (error) {
    log.warn("Writing the direction failed, using the template", { error })
    return fallbackDirection(settings)
  }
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
    const [clipUrl, references] = await Promise.all([
      referenceUrl(settings.clip),
      referenceImages([...settings.references, ...imagesOf(settings.elements)]),
    ])

    reportStep(EDIT_STEPS[1])
    const written = await writeDirection(
      settings,
      clipUrl,
      references.map(({ data }) => data)
    )
    const direction = [written, introduceCalled(settings)]
      .filter(Boolean)
      .join("\n\n")
    log.info("Direction written", { direction })

    reportStep(EDIT_STEPS[2])
    const video = await generateVideo({
      model: EDIT_MODEL.id,
      prompt: direction,
      inputReferences: [
        { data: clipUrl, mediaType: "video/mp4" },
        ...references,
      ],
      duration: editDuration(settings.clipDuration),
      // The new video keeps the clip's shape.
      aspectRatio: "adaptive",
      resolution: RESOLUTIONS[settings.resolution],
      generateAudio: true,
    })

    reportStep(EDIT_STEPS[3])
    return completeGeneration(row, [video])
  },
})
