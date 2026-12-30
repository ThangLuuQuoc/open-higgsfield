import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { generateSpeech } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { frameOf } from "@/lib/catalog"
import type { CutLine, MontageSettings } from "@/lib/generation"
import {
  MONTAGE_CARD_SECONDS,
  MONTAGE_CLIP_SECONDS,
  isClip,
} from "@/lib/montage"
import {
  cutAds,
  framesFor,
  trimVoice,
  type Picture,
  type Scene,
} from "@/src/trigger/cut-ad"
import {
  FPS,
  inFolder,
  mixSound,
  readClip,
  readSound,
  type Clip,
} from "@/src/trigger/ffmpeg"
import {
  completeGeneration,
  loadGeneration,
  reportStep,
  saveReference,
  settleFailure,
  type GeneratedFile,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** How many lines are recorded at the same time. */
const VOICES_AT_ONCE = 4

type Media = { path: string; clip: Clip | null }

/** Saves every file the lines point at, once each. */
async function fetchMedia(lines: CutLine[], folder: string) {
  const keys = [...new Set(lines.map(({ file }) => file))]
  const media = await Promise.all(
    keys.map(async (file, index): Promise<[string, Media]> => {
      const path = join(
        folder,
        `media-${index}${file.slice(file.lastIndexOf("."))}`
      )
      const saved = await saveReference(file, path)
      const clip = saved && isClip({ file }) ? await readClip(path) : null
      if (!saved || (isClip({ file }) && !clip)) {
        throw new AbortTaskRunError(
          "One of the clips or photos could not be read."
        )
      }
      return [file, { path, clip }]
    })
  )
  return new Map(media)
}

/** Has a line read aloud, and saves it without the silence around it. */
async function record(
  text: string,
  { model, voice }: MontageSettings,
  name: string,
  folder: string
) {
  const { audio } = await generateSpeech({ model, text, voice })
  const raw = join(folder, `${name}-raw`)
  await writeFile(raw, audio.uint8Array)
  const sound = await readSound(
    await trimVoice(raw, join(folder, `${name}.wav`))
  )
  if (!sound?.seconds) {
    throw new AbortTaskRunError(
      `Nothing was heard for “${text}”. Change that line.`
    )
  }
  return sound
}

/** What is heard with each line, a few at a time. */
async function recordAll(
  lines: CutLine[],
  settings: MontageSettings,
  media: Map<string, Media>,
  folder: string
) {
  const sounds: Scene["sound"][] = Array(lines.length).fill(null)
  let next = 0
  const work = async () => {
    while (next < lines.length) {
      const index = next++
      const { text, file, sound } = lines[index]
      if (sound === "voice") {
        sounds[index] = await record(text, settings, `voice-${index}`, folder)
      } else {
        const { clip } = media.get(file)!
        const seconds = Math.min(MONTAGE_CLIP_SECONDS, clip?.seconds ?? 0)
        sounds[index] = clip?.hasSound
          ? { path: clip.path, mono: clip.mono, seconds }
          : null
      }
    }
  }
  await Promise.all(Array.from({ length: VOICES_AT_ONCE }, work))
  return sounds
}

/**
 * Puts pictures and sound together. A clip that comes back later goes on from
 * where it was left, as long as there is enough of it.
 */
function toScenes(
  lines: CutLine[],
  sounds: Scene["sound"][],
  media: Map<string, Media>
): Scene[] {
  const shown = new Map<string, number>()
  return lines.map(({ text, file, sound }, index) => {
    const { path, clip } = media.get(file)!
    const heard = sounds[index]
    if (!clip) {
      const frames = framesFor(heard?.seconds ?? 0)
      return {
        id: String(index),
        text,
        picture: { kind: "photo", path },
        sound: heard,
        frames,
      }
    }
    if (sound === "clip") {
      const seconds = Math.min(MONTAGE_CLIP_SECONDS, clip.seconds)
      const picture: Picture = { kind: "clip", clip, from: 0 }
      return {
        id: String(index),
        text,
        picture,
        sound: heard,
        frames: Math.round(seconds * FPS),
      }
    }
    const frames = framesFor(heard?.seconds ?? 0)
    const needed = frames / FPS
    const left = shown.get(file) ?? 0
    const from = clip.seconds - left >= needed ? left : 0
    shown.set(file, from + needed)
    return {
      id: String(index),
      text,
      picture: { kind: "clip", clip, from },
      sound: heard,
      frames,
    }
  })
}

/**
 * Marketing Studio: an ad cut from the shop's own clips and photos. A voice
 * reads the script, the pictures are cut to it, and captions, an end card and
 * music go on top. One video for every opening in every shape.
 */
export const cutMontageTask = task({
  id: "cut-montage",
  // Encodes several videos.
  machine: "medium-2x",
  // A retry would bill the provider for the voice twice.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "montage")
      throw new AbortTaskRunError("Not a montage.")
    const { openings, lines, music, card, captions } = settings

    return inFolder(async (folder) => {
      reportStep("Reading your clips and photos")
      // The first opening and what follows it, then the other openings.
      const all = [openings[0], ...lines, ...openings.slice(1)]
      const media = await fetchMedia(all, folder)
      const photo = card?.file ? join(folder, "product") : null
      if (photo && !(await saveReference(card!.file!, photo))) {
        throw new AbortTaskRunError(
          "The photo of the end card could not be read."
        )
      }
      const song = music ? join(folder, "music") : null
      const tune =
        song &&
        (await saveReference(music!.file, song)) &&
        (await readSound(song))
      if (song && !tune)
        throw new AbortTaskRunError("The music could not be read.")

      reportStep("Recording the voice")
      const sounds = await recordAll(all, settings, media, folder)
      const scenes = toScenes(all, sounds, media)
      const body = scenes.slice(1, lines.length + 1)
      const versions = [scenes[0], ...scenes.slice(lines.length + 1)].map(
        (opening) => [opening, ...body]
      )
      log.info("Cutting a montage", {
        seconds: scenes.map(({ frames }) => frames / FPS),
      })

      const count = versions.length * settings.aspectRatios.length
      const cutting = (at: number) =>
        reportStep(
          count > 1 ? `Cutting video ${at} of ${count}` : "Cutting your video"
        )
      cutting(1)
      const ads = await cutAds(
        {
          versions,
          card: card
            ? {
                ...card,
                // A clip has no still to show; the card does without.
                photo: card.file && !isClip({ file: card.file }) ? photo : null,
                frames: Math.round(MONTAGE_CARD_SECONDS * FPS),
              }
            : null,
          frames: settings.aspectRatios.map((ratio) =>
            frameOf(ratio, settings.resolution)
          ),
          captions,
        },
        folder,
        (done) => done < count && cutting(done + 1)
      ).catch((error) => {
        log.error("Cutting the montage failed", { error })
        throw new AbortTaskRunError("The video could not be cut. Try again.")
      })

      reportStep("Saving")
      const files: GeneratedFile[] = []
      let duration = settings.duration
      for (const [index, ad] of ads.entries()) {
        let path = ad
        const clip = (await readClip(ad))!
        duration = Math.max(
          index === 0 ? 0 : duration,
          Math.round(clip.seconds)
        )
        if (tune) {
          const own = join(folder, `mix-${index}`)
          await mkdir(own)
          path = await mixSound(
            clip,
            100,
            [{ ...tune, volume: music!.volume, start: 0, loop: true }],
            own
          )
        }
        files.push({ body: await readFile(path), contentType: "video/mp4" })
      }
      return completeGeneration(row, files, { ...settings, duration })
    })
  },
})
