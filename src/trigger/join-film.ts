import { createWriteStream } from "node:fs"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream } from "node:stream/web"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { FILM_STEPS } from "@/lib/film"
import { deleteObjects } from "@/lib/storage"
import { joinClips, readClip } from "@/src/trigger/ffmpeg"
import {
  completeGeneration,
  loadGeneration,
  referenceUrl,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** Saves one of our stored clips on this machine and looks at what it is. */
async function fetchClip(key: string, index: number, folder: string) {
  const response = await fetch(await referenceUrl(key))
  const path = join(folder, `take-${index}.mp4`)
  if (response.ok && response.body) {
    await pipeline(
      Readable.fromWeb(response.body as ReadableStream),
      createWriteStream(path)
    )
  }
  const clip = response.ok ? await readClip(path) : null
  if (!clip) {
    throw new AbortTaskRunError(`Shot ${index + 1} could not be read.`)
  }
  return clip
}

/**
 * Cinema Studio: the shots of a film joined into one clip. No model is
 * involved; the takes were generated, and paid for, one by one.
 */
export const joinFilmTask = task({
  id: "join-film",
  // Encodes video, and holds the film in memory while it is stored.
  machine: "medium-2x",
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "film") throw new AbortTaskRunError("Not a film.")

    const folder = await mkdtemp(join(tmpdir(), "film-"))
    try {
      reportStep(FILM_STEPS[0])
      const clips = await Promise.all(
        settings.clips.map((key, index) => fetchClip(key, index, folder))
      )
      log.info("Joining a film", { clips })

      reportStep(FILM_STEPS[1])
      const film = await joinClips(clips, folder).catch((error) => {
        log.error("Joining the film failed", { error })
        throw new AbortTaskRunError("The shots could not be joined. Try again.")
      })

      reportStep(FILM_STEPS[2])
      const result = await completeGeneration(row, [
        { body: await readFile(film), contentType: "video/mp4" },
      ])
      // The film has its own file now, and the takes still have theirs.
      await deleteObjects(settings.clips)
      return result
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  },
})
