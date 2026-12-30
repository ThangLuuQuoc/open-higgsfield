import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { transcribe } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { groupWords, spreadWords, type CaptionLine } from "@/lib/captions"
import { TRANSCRIBE_MODEL } from "@/lib/catalog"
import type { CaptionsSettings } from "@/lib/generation"
import {
  FFMPEG,
  inFolder,
  readClip,
  run,
  type Clip,
} from "@/src/trigger/ffmpeg"
import { writeSubtitles } from "@/src/trigger/subtitles"
import {
  completeGeneration,
  loadGeneration,
  reportStep,
  saveReference,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** What is heard but not said, noted between brackets: "[music]". */
const SOUNDS = /\[[^\]]*\]|\([^)]*\)/g

/** What is said in a clip, as captions of the style asked for. */
async function hear(
  clip: Clip,
  { style }: CaptionsSettings,
  folder: string
): Promise<CaptionLine[]> {
  if (!clip.hasSound) throw new AbortTaskRunError("This video has no sound.")
  const speech = join(folder, "speech.mp3")
  await run(FFMPEG, [
    ...[
      "-v",
      "error",
      "-y",
      "-i",
      clip.path,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
    ],
    ...["-b:a", "48k", speech],
  ])
  const { segments, words, text } = await transcribe({
    model: TRANSCRIBE_MODEL.id,
    audio: await readFile(speech),
    providerOptions: { elevenlabs: { tagAudioEvents: false } },
  })
  log.info("Heard a video", {
    text,
    words: words?.length,
    segments: segments.length,
  })

  // Some answers have a time for every word, others only for what is said in
  // one breath; those words get their part of it.
  const said = (words?.length ? words : segments).flatMap((part) =>
    spreadWords({
      text: part.text.replace(SOUNDS, " "),
      start: part.startSecond,
      end: Math.max(part.endSecond, part.startSecond + 0.05),
    })
  )
  const lines = groupWords(said, style).filter(
    ({ start }) => start < clip.seconds
  )
  if (lines.length === 0) {
    throw new AbortTaskRunError("Nobody could be heard speaking in this video.")
  }
  return lines.map((line) => ({
    text: line.text,
    start: Math.max(0, line.start),
    end: Math.min(line.end, clip.seconds),
  }))
}

/**
 * The editing room: what is said in a video, written over the picture. What
 * was heard is kept with the result, so that a member can put a word right
 * and have it written again without anybody listening to it again.
 */
export const writeCaptionsTask = task({
  id: "write-captions",
  // Encodes the video.
  machine: "medium-2x",
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "captions") {
      throw new AbortTaskRunError("Not a video to write captions on.")
    }

    return inFolder(async (folder) => {
      reportStep("Reading your video")
      const path = join(folder, "video")
      const clip =
        (await saveReference(settings.source, path)) && (await readClip(path))
      if (!clip) throw new AbortTaskRunError("The video could not be read.")
      // The price was set by how long it was said to be.
      if (clip.seconds > settings.seconds + 1) {
        throw new AbortTaskRunError(
          "The video is longer than it was said to be."
        )
      }

      if (!settings.lines) reportStep("Listening")
      const lines = settings.lines ?? (await hear(clip, settings, folder))

      reportStep("Writing the captions")
      const even = (side: number) => side - (side % 2)
      const frame = { width: even(clip.width), height: even(clip.height) }
      const subtitles = await writeSubtitles(folder, "captions", frame, {
        style: settings.style,
        lines: lines.filter(({ text }) => text.trim()),
      })
      await run(
        FFMPEG,
        [
          ...["-v", "error", "-y", "-i", "video"],
          ...["-map", "0:v:0", "-map", "0:a:0?"],
          ...[
            "-vf",
            `crop=${frame.width}:${frame.height}:0:0,${subtitles},format=yuv420p`,
          ],
          ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"],
          ...["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"],
          "written.mp4",
        ],
        { cwd: folder }
      ).catch((error) => {
        log.error("Writing the captions failed", { error })
        throw new AbortTaskRunError(
          "The captions could not be written. Try again."
        )
      })

      reportStep("Saving")
      return completeGeneration(
        row,
        [
          {
            body: await readFile(join(folder, "written.mp4")),
            contentType: "video/mp4",
          },
        ],
        { ...settings, lines }
      )
    })
  },
})
