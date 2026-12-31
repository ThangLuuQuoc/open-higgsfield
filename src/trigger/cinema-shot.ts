import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { generateSpeech, generateText } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { eq } from "drizzle-orm"
import { log } from "./log"

import {
  DEFAULT_SPEECH_MODEL,
  DIRECTOR_MODEL,
  getStudioModel,
  sizeFor,
} from "@/lib/catalog"
import { getDb, schema } from "@/lib/db"
import type { GenerationRow } from "@/lib/db/schema"
import { voiceOf, type CinemaSettings } from "@/lib/generation"
import { imagesOf, introduce, keepNames, spellOut } from "@/lib/mentions"
import { deleteObjects, frameKey, putObject } from "@/lib/storage"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  CINEMA_STEPS,
  findChoice,
} from "@/lib/studios"
import { trimVoice } from "@/src/trigger/cut-ad"
import {
  FFMPEG,
  inFolder,
  lastFrame,
  readSound,
  run as execute,
} from "@/src/trigger/ffmpeg"
import {
  completeGeneration,
  generateVideo,
  loadGeneration,
  referenceImages,
  referenceFile,
  reportStep,
  saveReference,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

/** The rig as lines of direction, leaving out whatever was left on Auto. */
function rig(settings: CinemaSettings) {
  return [
    findChoice(CINEMA_GENRES, settings.genre),
    findChoice(CINEMA_CAMERAS, settings.camera),
    findChoice(CINEMA_LENSES, settings.lens),
    findChoice(CINEMA_FOCALS, settings.focal),
    findChoice(CINEMA_APERTURES, settings.aperture),
    findChoice(CINEMA_MOVEMENTS, settings.movement),
    findChoice(CINEMA_LIGHTING, settings.lighting),
  ].flatMap((choice) => (choice?.direction ? [choice.direction] : []))
}

/**
 * Step one: a director model folds the scene and the rig into one shot
 * description. The shot is already paid for, so if this fails the scene is
 * used as written, with the rig listed under it.
 */
async function writeShot(settings: CinemaSettings, directions: string[]) {
  const scene = spellOut(settings.prompt, settings.elements)
  const fallback = [scene, ...directions].join("\n\n")
  const rest = settings.opening
    ? "Say nothing about what was not chosen, least of all the lens, the distance or the framing: the first frame has settled those."
    : "Decide yourself whatever was not chosen."
  // What the shot opens on is fixed, and so is what is said: neither is the
  // director's to change.
  const given = [
    settings.opening &&
      "The first frame is given to the video model as a picture: describe what happens from there, and do not change the place, the framing or anybody's looks.",
    settings.line &&
      "Somebody speaks in this shot. The words are added after yours: write no dialogue.",
  ]
    .filter(Boolean)
    .map((rule) => ` ${rule}`)
    .join("")

  try {
    const { text } = await generateText({
      model: DIRECTOR_MODEL,
      instructions: `You are a cinematographer writing the prompt for a text-to-video model. You are given a scene and the rig chosen for it. Write one shot description of at most 110 words that stages the scene with exactly that rig: name the camera format, lens, focal length, aperture, camera movement and lighting that were chosen, and let the genre set pacing and mood. ${rest} Keep every detail of the scene.${given}${keepNames(settings.elements)} Reply with the shot description only.`,
      prompt: `Scene: ${scene}\n\nRig:\n${directions.map((line) => `- ${line}`).join("\n")}`,
    })
    return text.trim() || fallback
  } catch (error) {
    log.warn("Writing the shot failed, using the scene as written", { error })
    return fallback
  }
}

/** Silence a model leaves around a line, so it is not cut off at the end. */
const LINE_MARGIN_SECONDS = 0.5
/** The shortest recording the model takes. */
const VOICE_MIN_SECONDS = 2

/**
 * Has the character's own voice say the line, for the model to speak with. It
 * is kept small, a long one more so: a request to a video model holds 300 KB
 * of files.
 */
function recordLine(text: string, voice: string, duration: number) {
  return inFolder(async (folder) => {
    const { audio } = await generateSpeech({
      model: DEFAULT_SPEECH_MODEL,
      text,
      voice,
    })
    const raw = join(folder, "raw")
    await writeFile(raw, audio.uint8Array)
    const said = await readSound(await trimVoice(raw, join(folder, "said.wav")))
    if (!said) throw new AbortTaskRunError("The line could not be recorded.")
    if (said.seconds + LINE_MARGIN_SECONDS > duration) {
      throw new AbortTaskRunError(
        `Saying the line takes ${said.seconds.toFixed(1)} seconds, too long for this shot. Shorten it, or make the shot longer.`
      )
    }

    const line = join(folder, "line.mp3")
    await execute(FFMPEG, [
      ...["-v", "error", "-y", "-i", said.path],
      ...["-af", `apad=whole_dur=${VOICE_MIN_SECONDS}`],
      ...["-ac", "1", "-ar", "44100"],
      ...["-b:a", said.seconds > 10 ? "32k" : "64k", line],
    ])
    return new Uint8Array(await readFile(line))
  })
}

/**
 * Takes the last frame of the shot before, which this one opens on, and keeps
 * that in place of the clip.
 */
async function takeFrame(row: GenerationRow, settings: CinemaSettings) {
  const { follows, ...rest } = settings
  if (!follows) return settings

  const startFrame = frameKey(row)
  await inFolder(async (folder) => {
    const clip = join(folder, "before.mp4")
    if (!(await saveReference(follows, clip))) {
      throw new AbortTaskRunError("The shot before this one could not be read.")
    }
    const frame = await readFile(await lastFrame(clip, folder))
    await putObject(startFrame, new Uint8Array(frame), "image/jpeg")
  })
  const opened: CinemaSettings = { ...rest, startFrame }
  await getDb()
    .update(schema.generations)
    .set({ settings: opened })
    .where(eq(schema.generations.id, row.id))
  await deleteObjects([follows])
  return opened
}

/** What is said, for a model that makes up the voice, or is given one. */
function speak(settings: CinemaSettings, recorded: boolean) {
  const { line, elements = [] } = settings
  if (!line) return ""
  const { name } = elements.find(({ id }) => id === line.speaker)!
  const said = `${name} says: "${line.text.replaceAll('"', "'")}"`
  const voice = recorded
    ? `${name} speaks with the voice in Audio 1: the same voice, words and timing.`
    : `${name} speaks with a voice that fits them.`
  return `${said} ${voice} Their lips match every word. Nobody else speaks. No captions, no music.`
}

/**
 * Cinema Studio: a scene shot on a chosen camera, lens, movement and light.
 * The route handler has already charged for it and created the row; this
 * writes the shot, generates it, stores it and records how the run ended.
 */
export const cinemaShotTask = task({
  id: "cinema-shot",
  // A retry would start, and bill the provider for, a second generation.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    if (row.settings.kind !== "cinema") {
      throw new AbortTaskRunError("Not a cinema shot.")
    }

    reportStep(CINEMA_STEPS[0])
    const settings = await takeFrame(row, row.settings)
    const model = getStudioModel(settings.model)
    const called = settings.elements ?? []
    const voice = voiceOf(settings, called)
    // First, as a line that does not fit ends it before anything is filmed.
    const recording =
      voice && (await recordLine(settings.line!.text, voice, settings.duration))

    // A model takes a frame or references, never both. With a voice to speak
    // with, the opening is the first of its reference pictures.
    const pinned = recording ? undefined : settings.startFrame
    const opening = recording ? settings.startFrame : undefined
    const { tag } = model.references
    const shown = called.filter(({ images }) => images.length > 0)

    const text = [
      opening &&
        `${tag(1)} is the first frame of the clip. Start on exactly that picture, uncropped: the same framing and camera distance, with everything at the same size and in the same spot, the same place, people, clothes, colours and light. Everything moves on from there. One take, no cuts.`,
      await writeShot(settings, rig(settings)),
      speak(settings, recording !== undefined),
      shown.length > 0 && introduce(shown, tag, opening ? 1 : 0),
      // Who is in the opening frame, for when there are several.
      ...called
        .filter(({ images, description }) => images.length === 0 && description)
        .map(({ name, description }) => `${name}: ${description}`),
    ]
      .filter(Boolean)
      .join("\n\n")
    log.info("Shot written", { text })

    reportStep(CINEMA_STEPS[1])
    const startFrame = pinned && (await referenceFile(pinned))
    const references = [
      ...(await referenceImages([
        ...(opening ? [opening] : []),
        ...imagesOf(shown),
      ])),
      ...(recording ? [{ data: recording, mediaType: "audio/mpeg" }] : []),
    ]

    const video = await generateVideo({
      model: model.id,
      duration: settings.duration,
      resolution: sizeFor(model, settings.resolution),
      generateAudio: settings.audio,
      // With a start frame, models that can take the ratio from it must.
      aspectRatio:
        startFrame && model.adaptiveRatio ? "adaptive" : settings.aspectRatio,
      ...(startFrame
        ? { prompt: { image: startFrame, text } }
        : {
            prompt: text,
            ...(references.length > 0 && { inputReferences: references }),
          }),
    })

    reportStep(CINEMA_STEPS[2])
    return completeGeneration({ ...row, settings }, [video])
  },
})
