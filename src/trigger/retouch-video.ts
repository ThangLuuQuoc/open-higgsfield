import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { frameOf, getRetouchVideoModel, sizeFor } from "@/lib/catalog"
import type { VideoRetouchSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { LIGHTS, type RetouchTool } from "@/lib/retouch"
import { findChoice } from "@/lib/studios"
import { directEdit } from "@/src/trigger/direct-edit"
import {
  inFolder,
  mixSound,
  readClip,
  readSound,
  setInFrame,
} from "@/src/trigger/ffmpeg"
import {
  AS_LONG_AS_THE_CLIP,
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceFile,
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
}: VideoRetouchSettings & { tool: Exclude<RetouchTool, "area" | "reframe"> }) {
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
  }
}

/**
 * The clip in another shape, with a blurred copy of it around. No model: they
 * give an edit the shape of the clip it is made from, and leave bars as bars.
 */
async function reframe({
  source,
  aspectRatio,
  resolution,
}: VideoRetouchSettings) {
  return inFolder(async (folder): Promise<GeneratedFile> => {
    const original = join(folder, "old.mp4")
    const saved = await saveReference(source, original)
    const clip = saved && (await readClip(original))
    if (!clip) throw new AbortTaskRunError("The clip could not be read.")

    const size = frameOf(aspectRatio!, resolution)
    const framed = await setInFrame(clip, size, folder).catch((error) => {
      log.error("Reframing a clip failed", { error })
      throw new AbortTaskRunError("The clip could not be reframed. Try again.")
    })
    return { body: await readFile(framed), contentType: "video/mp4" }
  })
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
    if (settings.kind !== "video-retouch") {
      throw new AbortTaskRunError("Not a video edit.")
    }
    const { elements = [], tool } = settings

    if (tool === "reframe") {
      reportStep("Reframing your clip")
      const framed = await reframe(settings)
      reportStep("Saving")
      return completeGeneration(row, [framed])
    }

    const model = getRetouchVideoModel(settings.model)
    if (!model?.references) throw new AbortTaskRunError("Not a video edit.")

    reportStep("Reading your clip")
    const [clip, references] = await Promise.all([
      referenceFile(settings.source),
      referenceImages([...settings.references, ...imagesOf(elements)]),
    ])

    reportStep("Directing the edit")
    const edit = describeEdit({ ...settings, tool })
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
      clip,
      images: references.map(({ data }) => data),
      fallback: [edit, request].filter(Boolean).join("\n\n"),
    })

    reportStep("Generating the new clip")
    const video = await generateVideo({
      model: model.id,
      prompt: direction,
      inputReferences: [
        { data: clip, mediaType: "video/mp4" },
        ...references,
      ],
      duration: AS_LONG_AS_THE_CLIP,
      // An edit always has the shape of the clip it is made from.
      aspectRatio: "adaptive",
      resolution: sizeFor(model, settings.resolution),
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
