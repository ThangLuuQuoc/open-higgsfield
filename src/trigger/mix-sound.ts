import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import type { SoundtrackSettings } from "@/lib/generation"
import { inFolder, mixSound, readClip, readSound } from "@/src/trigger/ffmpeg"
import {
  completeGeneration,
  loadGeneration,
  reportStep,
  saveReference,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

async function fetchVideo(key: string, folder: string) {
  const path = join(folder, "video")
  const clip = (await saveReference(key, path)) ? await readClip(path) : null
  if (!clip) throw new AbortTaskRunError("The video could not be read.")
  return clip
}

async function fetchTrack(
  { file, name, volume, start, loop }: SoundtrackSettings["tracks"][number],
  index: number,
  folder: string
) {
  const path = join(folder, `track-${index}`)
  const sound = (await saveReference(file, path)) && (await readSound(path))
  if (!sound) throw new AbortTaskRunError(`“${name}” could not be read.`)
  return { ...sound, volume, start, loop }
}

/** The editing room: music, effects and voices laid under a video. */
export const mixSoundTask = task({
  id: "mix-sound",
  // Encodes the video when browsers would not play it as it is.
  machine: "medium-2x",
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "soundtrack") {
      throw new AbortTaskRunError("Not a video to add sound to.")
    }

    return inFolder(async (folder) => {
      reportStep("Reading your video")
      const [clip, tracks] = await Promise.all([
        fetchVideo(settings.source, folder),
        Promise.all(
          settings.tracks.map((track, index) =>
            fetchTrack(track, index, folder)
          )
        ),
      ])
      if (tracks.every((track) => track.start >= clip.seconds)) {
        throw new AbortTaskRunError("Every sound begins after the video ends.")
      }

      reportStep("Mixing the sound")
      const mixed = await mixSound(clip, settings.volume, tracks, folder).catch(
        (error) => {
          log.error("Mixing the sound failed", { error })
          throw new AbortTaskRunError(
            "The sound could not be mixed. Try again."
          )
        }
      )

      reportStep("Saving")
      return completeGeneration(row, [
        { body: await readFile(mixed), contentType: "video/mp4" },
      ])
    })
  },
})
