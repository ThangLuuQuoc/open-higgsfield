import { generateText, jsonSchema, Output } from "ai"
import { AbortTaskRunError, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { CINEMA_MODEL, DIRECTOR_MODEL } from "@/lib/catalog"
import { listElements } from "@/lib/elements"
import {
  FILM_MAX_SHOTS,
  FILM_TITLE_MAX,
  newShot,
  type FilmShot,
} from "@/lib/film"
import { completeStoryboard } from "@/lib/films"
import type { StoryboardSettings } from "@/lib/generation"
import {
  castRule,
  readMentions,
  recallNames,
  type StudioElement,
} from "@/lib/mentions"
import {
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  findChoice,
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
  }[]
}

/** "5, 10, 15, or 30" */
const LENGTHS = new Intl.ListFormat("en", { type: "disjunction" }).format(
  CINEMA_MODEL.durations.map(String)
)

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
            description: `In seconds: ${LENGTHS}.`,
          },
          movement: { type: "string", enum: ids(CINEMA_MOVEMENTS) },
          lighting: { type: "string", enum: ids(CINEMA_LIGHTING) },
          focal: { type: "string", enum: ids(CINEMA_FOCALS) },
        },
        required: ["prompt", "duration", "movement", "lighting", "focal"],
      },
    },
  },
  required: ["title", "shots"],
})

const listChoices = (choices: readonly Choice[]) =>
  choices
    .map(({ id, direction }) => `${id}: ${direction || "leave it open"}`)
    .join("\n")

function instructions(settings: StoryboardSettings, called: StudioElement[]) {
  const genre = findChoice(CINEMA_GENRES, settings.genre)?.direction
  return `You are a film director turning a script into a shot list. Every shot is generated on its own, by a video model that sees neither the script nor the other shots.

Split the script into shots that cut together into one film and last about ${settings.seconds} seconds in all. Use at most ${FILM_MAX_SHOTS} shots. A shot is one continuous take of ${LENGTHS} seconds, and what happens in it has to fit that time. A new place or moment is a new shot.

Write each shot in two to four sentences, in the language of the script. Repeat in every shot whatever has to stay the same from one to the next: the place, the time of day, the weather, who is there and what they wear. Never refer to another shot. Quote spoken lines word for word, in the shot where they are said. Leave out camera models, lenses and film stock: those are chosen for the whole film.${castRule(called, "shot")}
${genre ? `\nGenre. ${genre}\n` : ""}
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
function toShots({ shots }: Storyboard, called: StudioElement[]): FilmShot[] {
  return shots
    .filter((shot) => shot.prompt.trim())
    .slice(0, FILM_MAX_SHOTS)
    .map((shot) => ({
      ...newShot(),
      prompt: recallNames(shot.prompt.trim(), called).slice(0, 4000),
      movement: pick(CINEMA_MOVEMENTS, shot.movement),
      lighting: pick(CINEMA_LIGHTING, shot.lighting),
      focal: pick(CINEMA_FOCALS, shot.focal),
      // The nearest length the model can make.
      duration: CINEMA_MODEL.durations.reduce((best, duration) =>
        Math.abs(duration - shot.duration) < Math.abs(best - shot.duration)
          ? duration
          : best
      ),
    }))
}

function fallbackStoryboard(
  script: string,
  totalSeconds: number,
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
  const perShot = Math.max(
    CINEMA_MODEL.durations[0],
    Math.round(totalSeconds / Math.max(1, chosen.length))
  )
  const nearestDuration = CINEMA_MODEL.durations.reduce((best, duration) =>
    Math.abs(duration - perShot) < Math.abs(best - perShot) ? duration : best
  )
  const title = (chosen[0] ?? "Untitled film")
    .replace(/[@#]/g, "")
    .slice(0, 48)
    .trim()

  return {
    title: (title || "Untitled film").slice(0, FILM_TITLE_MAX),
    shots: chosen.map((line) => ({
      ...newShot(),
      prompt: recallNames(line, called).slice(0, 4000),
      duration: nearestDuration,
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
    if (!row.filmId) throw new AbortTaskRunError("The film was deleted.")

    reportStep("Splitting your script")
    const { called } = settings.prompt.includes("@")
      ? readMentions(settings.prompt, await listElements(row.orgId))
      : { called: [] }

    for (let attempt = 1; ; attempt++) {
      try {
        const { output } = await generateText({
          model: DIRECTOR_MODEL,
          output: Output.object({ schema: STORYBOARD }),
          instructions: instructions(settings, called),
          prompt: `Script:\n${settings.prompt}`,
        })
        const shots = toShots(output, called)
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
