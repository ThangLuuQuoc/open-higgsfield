import { generateText, jsonSchema, Output } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { DIRECTOR_MODEL, getStudioModel } from "@/lib/catalog"
import { listElements } from "@/lib/elements"
import {
  FILM_MAX_SHOTS,
  FILM_TITLE_MAX,
  nearestDuration,
  newShot,
  type FilmLook,
  type FilmShot,
} from "@/lib/film"
import { completeStoryboard, getFilm } from "@/lib/films"
import type { StoryboardSettings } from "@/lib/generation"
import {
  castRule,
  handleOf,
  readMentions,
  recallNames,
  type StudioElement,
} from "@/lib/mentions"
import {
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  LIPSYNC_CHARS_PER_SECOND,
  LIPSYNC_LINE_MAX,
  findChoice,
  lipsyncMaxChars,
  type Choice,
} from "@/lib/studios"
import {
  loadGeneration,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"
import { isAutoVeoEnabled } from "@/src/trigger/autoveo"

type Storyboard = {
  title: string
  shots: {
    prompt: string
    duration: number
    movement: string
    lighting: string
    focal: string
    follows: boolean
    speaker: string
    line: string
  }[]
}

/** "5, 10, 15, or 30" */
function lengthsOf({ model }: FilmLook) {
  return new Intl.ListFormat("en", { type: "disjunction" }).format(
    getStudioModel(model).durations.map(String)
  )
}

const ids = (choices: readonly Choice[]) => choices.map(({ id }) => id)

const STORYBOARD = jsonSchema<Storyboard>({
  type: "object",
  properties: {
    title: { type: "string", description: "A short title for the film." },
    shots: {
      type: "array",
      items: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description: "What the camera sees and what happens.",
          },
          duration: {
            type: "integer",
            description: "In seconds, one of the lengths on offer.",
          },
          movement: { type: "string", enum: ids(CINEMA_MOVEMENTS) },
          lighting: { type: "string", enum: ids(CINEMA_LIGHTING) },
          focal: { type: "string", enum: ids(CINEMA_FOCALS) },
          follows: {
            type: "boolean",
            description:
              "Whether it carries on from the last frame of the shot before.",
          },
          speaker: {
            type: "string",
            description: "Who says the line, by name; empty if nobody does.",
          },
          line: {
            type: "string",
            description: "The words that are said; empty if there are none.",
          },
        },
        required: [
          "prompt",
          "duration",
          "movement",
          "lighting",
          "focal",
          "follows",
          "speaker",
          "line",
        ],
      },
    },
  },
  required: ["title", "shots"],
})

const listChoices = (choices: readonly Choice[]) =>
  choices
    .map(({ id, direction }) => `${id}: ${direction || "leave it open"}`)
    .join("\n")

/** How spoken lines are written down: apart for a character that was called. */
function speechRule(called: StudioElement[]) {
  const names = called
    .filter(({ type }) => type === "character")
    .map(({ name }) => name)
  const quote =
    "Quote spoken lines word for word, in the shot where they are said."
  if (names.length === 0) return `${quote} Leave speaker and line empty.`
  return `When ${names.join(" or ")} speaks, put the words in line, word for word, the name in speaker, and only that they speak in the prompt. One person speaks in a shot, for at most ${LIPSYNC_CHARS_PER_SECOND - 3} characters a second of it; an answer is a new shot. What anybody else says goes in the prompt, quoted word for word.`
}

function instructions(
  settings: StoryboardSettings,
  look: FilmLook,
  called: StudioElement[]
) {
  const genre = findChoice(CINEMA_GENRES, settings.genre)?.direction
  return `You are a film director turning a script into a shot list. Every shot is generated on its own, by a video model that sees neither the script nor the other shots.

Split the script into shots that cut together into one film and last about ${settings.seconds} seconds in all. Use at most ${FILM_MAX_SHOTS} shots. A shot is one continuous take of ${lengthsOf(look)} seconds, and what happens in it has to fit that time. A new place or moment is a new shot.

Write each shot in two to four sentences, in the language of the script. Repeat in every shot whatever has to stay the same from one to the next: the place, the time of day, the weather, who is there and what they wear. Never refer to another shot. ${speechRule(called)} Leave out camera models, lenses and film stock: those are chosen for the whole film.${castRule(called, "shot")}
${genre ? `\nGenre. ${genre}\n` : ""}
Set follows when a shot starts on the very last frame of the one before, as if the camera never stopped: the same place, moment and framing. Use it where movement or talk runs on. A cut to another angle, place or time does not follow, and neither does the first shot.

Pick for each shot what serves it best, and vary it from shot to shot.
Movement:
${listChoices(CINEMA_MOVEMENTS)}
Lighting:
${listChoices(CINEMA_LIGHTING)}
Focal length:
${listChoices(CINEMA_FOCALS)}`
}

/** A model may still answer with something that is not on the list. */
function pick(choices: readonly Choice[], id: unknown) {
  return (findChoice(choices, id) ?? choices[0]).id
}

/** The shots as a film keeps them, with the names called again. */
function toShots(
  { shots }: Storyboard,
  look: FilmLook,
  called: StudioElement[]
): FilmShot[] {
  return shots
    .filter((shot) => shot.prompt.trim())
    .slice(0, FILM_MAX_SHOTS)
    .map((shot, index) => ({
      ...newShot(),
      ...toLine(shot, look, called),
      follows: index > 0 && shot.follows === true,
      movement: pick(CINEMA_MOVEMENTS, shot.movement),
      lighting: pick(CINEMA_LIGHTING, shot.lighting),
      focal: pick(CINEMA_FOCALS, shot.focal),
    }))
}

/** What is said in a shot, and what goes with that: the scene and its length. */
function toLine(
  shot: Storyboard["shots"][number],
  { model }: FilmLook,
  called: StudioElement[]
) {
  const prompt = recallNames(shot.prompt.trim(), called)
  const duration = nearestDuration(model, shot.duration)
  const said = shot.line?.trim()
  const name = handleOf(shot.speaker?.trim().replace(/^@/, "") ?? "")
  const speaker = called.find(
    (one) => one.type === "character" && handleOf(one.name) === name
  )
  if (!said) return { prompt: prompt.slice(0, 4000), duration }
  // Somebody who is no character has no voice of their own: the scene says it.
  if (!speaker || said.length > LIPSYNC_LINE_MAX) {
    const quoted = `${prompt} ${shot.speaker}: "${said}"`
    return { prompt: quoted.slice(0, 4000), duration }
  }

  const { durations } = getStudioModel(model)
  return {
    // Whoever speaks has to be called in the scene.
    prompt: (readMentions(prompt, called).called.includes(speaker)
      ? prompt
      : `@${speaker.name}: ${prompt}`
    ).slice(0, 4000),
    speaker: speaker.id,
    line: said,
    // Long enough to say it in.
    duration:
      durations.find(
        (seconds) =>
          seconds >= duration && lipsyncMaxChars(seconds) >= said.length
      ) ?? duration,
  }
}

function fallbackStoryboard(
  script: string,
  totalSeconds: number,
  look: FilmLook,
  called: StudioElement[]
): { title: string; shots: FilmShot[] } {
  const blocks = script
    .split(/\n\s*\n|\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
  const parts =
    blocks.length > 1
      ? blocks
      : script
          .split(/(?<=[.!?])\s+/)
          .map((line) => line.trim())
          .filter(Boolean)
  const chosen = (parts.length > 0 ? parts : [script.trim()]).slice(
    0,
    FILM_MAX_SHOTS
  )
  const perShot = Math.round(totalSeconds / Math.max(1, chosen.length))
  const title = (chosen[0] ?? "Untitled film")
    .replace(/[@#]/g, "")
    .slice(0, 48)
    .trim()

  return {
    title: (title || "Untitled film").slice(0, FILM_TITLE_MAX),
    shots: chosen.map((line) => ({
      ...newShot(),
      prompt: recallNames(line, called).slice(0, 4000),
      duration: nearestDuration(look.model, perShot),
    })),
  }
}

/**
 * Cinema Studio: a script split into the shots of a film. Nothing is filmed
 * yet: the shots replace the ones in the film, for the member to go over.
 */
export const storyboardTask = task({
  id: "storyboard",
  // It asks the model a second time itself.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "storyboard") {
      throw new AbortTaskRunError("Not a storyboard.")
    }
    const film = row.filmId && (await getFilm(row.orgId, row.filmId))
    if (!film) throw new AbortTaskRunError("The film was deleted.")
    const { look } = film

    reportStep("Splitting your script")
    const { called } = settings.prompt.includes("@")
      ? readMentions(settings.prompt, await listElements(row.orgId))
      : { called: [] }

    for (let attempt = 1; ; attempt++) {
      try {
        const { output } = await generateText({
          model: DIRECTOR_MODEL,
          output: Output.object({ schema: STORYBOARD }),
          instructions: instructions(settings, look, called),
          prompt: `Script:\n${settings.prompt}`,
        })
        const shots = toShots(output, look, called)
        if (shots.length === 0) throw new Error("The storyboard was empty.")

        const title = output.title.trim().slice(0, FILM_TITLE_MAX)
        await completeStoryboard(row, { title, shots })
        return { generationId: row.id, shots: shots.length }
      } catch (error) {
        log.warn("Splitting the script failed", { error, attempt })
        if (attempt === 2) {
          if (isAutoVeoEnabled() && !process.env.AI_GATEWAY_API_KEY?.trim()) {
            const fallback = fallbackStoryboard(
              settings.prompt,
              settings.seconds,
              look,
              called
            )
            log.info(
              "Using local AutoVeo storyboard splitter (no AI_GATEWAY_API_KEY set)",
              { shots: fallback.shots.length }
            )
            await completeStoryboard(row, fallback)
            return { generationId: row.id, shots: fallback.shots.length }
          }
          throw new AbortTaskRunError(
            "The script could not be split into shots. Try again."
          )
        }
      }
    }
  },
})
