import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { RESOLUTIONS, getRetouchVideoModel } from "@/lib/catalog"
import { editDuration, type VideoRetouchSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { LIGHTS } from "@/lib/retouch"
import { findChoice } from "@/lib/studios"
import { directEdit } from "@/src/trigger/direct-edit"
import { inFolder, mixSound, readClip, readSound } from "@/src/trigger/ffmpeg"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceUrl,
  reportStep,
  saveReference,
  settleFailure,
  type GeneratedFile,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** The edit in words that work with and without a director. */
function describeEdit({
  tool,
  references,
  light,
  aspectRatio,
}: VideoRetouchSettings) {
  const from =
    references.length > 0
      ? "shown in the reference images"
      : "the request describes"

  switch (tool) {
    case "person":
      return `Keep the reference clip as it is, with the same movement, performance, timing, camera, place and light, and replace the main person in it with the one ${from}. The new person has their own face, hair, build and clothes, unless the request says otherwise, and does exactly what the old one did. Everybody else stays.`
    case "background":
      return `Keep who and what is in front in the reference clip exactly as it is, with the same faces, clothes, movement, timing and camera, and replace the background with the one ${from}. The light on them follows the new background, and it moves with the camera.`
    case "relight":
      return `Keep the reference clip as it is, with the same people, objects, place, movement, timing and camera, and change only the light, to ${findChoice(LIGHTS, light)?.direction}. Shadows, reflections and skin follow the new light through the whole clip.`
    case "reframe":
      return `Show the reference clip again in a ${aspectRatio} frame, with the same people, objects, movement, timing, camera and light. The scene goes on past the old edges of the frame. Everybody stays whole and at the size they had: nothing is cropped or stretched, and there are no bars.`
  }
}

/** The new picture with the sound the clip had, which may be none at all. */
async function keepSound(video: GeneratedFile, source: string) {
  return inFolder(async (folder): Promise<GeneratedFile> => {
    const [picture, original] = [
      join(folder, "new.mp4"),
      join(folder, "old.mp4"),
    ]
    await writeFile(picture, video.body)
    const saved = await saveReference(source, original)
    const clip = await readClip(picture)
    if (!saved || !clip) throw new Error("The clip could not be read.")

    const sound = await readSound(original)
    const tracks = sound
      ? [{ ...sound, volume: 100, start: 0, loop: false }]
      : []
    const mixed = await mixSound(clip, 0, tracks, folder)
    return { body: await readFile(mixed), contentType: "video/mp4" }
  })
}

/** The editing room: one thing changed about a clip. */
export const retouchVideoTask = task({
  id: "retouch-video",
  // Holds the clip in memory while its sound is put back.
  machine: "medium-1x",
  // A retry would start, and bill the provider for, a second generation.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    const model =
      settings.kind === "video-retouch"
        ? getRetouchVideoModel(settings.model)
        : undefined
    if (settings.kind !== "video-retouch" || !model?.references) {
      throw new AbortTaskRunError("Not a video edit.")
    }

    reportStep("Reading your clip")
    const { elements = [], tool } = settings
    const [clipUrl, references] = await Promise.all([
      referenceUrl(settings.source),
      referenceImages([...settings.references, ...imagesOf(elements)]),
    ])

    reportStep("Directing the edit")
    const edit = describeEdit(settings)
    const request =
      settings.prompt && `Request: ${spellOut(settings.prompt, elements)}`
    const direction = await directEdit({
      brief: `This is the edit: ${edit}`,
      request: request || "No written request beyond that.",
      known:
        elements.length > 0
          ? introduce(
              elements,
              model.references.tag,
              settings.references.length
            )
          : "",
      clipUrl,
      imageUrls: references.map(({ data }) => data),
      fallback: [edit, request].filter(Boolean).join("\n\n"),
    })

    reportStep("Generating the new clip")
    const video = await generateVideo({
      model: model.id,
      prompt: direction,
      inputReferences: [
        { data: clipUrl, mediaType: "video/mp4" },
        ...references,
      ],
      duration: editDuration(settings.clipDuration),
      // Every other edit keeps the clip's shape.
      aspectRatio: tool === "reframe" ? settings.aspectRatio! : "adaptive",
      resolution: RESOLUTIONS[settings.resolution],
      generateAudio: true,
    })

    if (settings.keepSound) {
      reportStep("Putting the sound back")
      try {
        const whole = await keepSound(video, settings.source)
        reportStep("Saving")
        return await completeGeneration(row, [whole])
      } catch (error) {
        // The new clip is paid for, so it is kept with the sound it came with.
        log.error("Putting the sound back failed", { error })
        return completeGeneration(row, [video], {
          ...settings,
          keepSound: false,
        })
      }
    }

    reportStep("Saving")
    return completeGeneration(row, [video])
  },
})
