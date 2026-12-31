import { FILM_SCRIPT_MAX } from "@/lib/film"

/** What a part of an ad is there for. */
export const SAMPLE_PARTS = [
  { id: "hook", name: "Hook" },
  { id: "problem", name: "Problem" },
  { id: "product", name: "Product" },
  { id: "proof", name: "Proof" },
  { id: "offer", name: "Offer" },
  { id: "action", name: "Call to action" },
] as const
export type SamplePart = (typeof SAMPLE_PARTS)[number]["id"]

/** One thought of an ad: how long it takes, what it does and how it is shot. */
export type SampleBeat = {
  part: SamplePart
  seconds: number
  /** What it does for whoever watches, in general words. */
  does: string
  /** How it is filmed, so that it can be filmed with something else. */
  shot: string
}

/**
 * An ad the member likes, to take the rhythm of. Only that is used: never its
 * pictures, its words, its music or the people in it.
 */
export type Sample = {
  /** File key of the clip. */
  file: string
  seconds: number
  /** What makes it work, in a sentence; empty until it has been watched. */
  idea: string
  /** None until it has been watched. */
  beats: SampleBeat[]
}

/** How long a sample may last, in seconds. */
export const SAMPLE_SECONDS = { min: 5, max: 60 }
export const SAMPLE_MAX_BEATS = 12
const TEXT_MAX = 300
/** Nothing can be said in less. */
const BEAT_MIN = 1.2
/** How far from a cut a beat may end and still be meant to end there. */
const NEAR_CUT = 0.5

export function getSamplePart(id: unknown) {
  return SAMPLE_PARTS.find((part) => part.id === id)
}

/** Whether its rhythm is known. */
export function isWatched(sample: Sample | null): sample is Sample {
  return sample !== null && sample.beats.length > 0
}

/** Says why a clip cannot be a sample, or null when it can. */
export function sampleProblem(seconds: number | undefined) {
  const { min, max } = SAMPLE_SECONDS
  // A browser measures a little past the last picture.
  return seconds && seconds >= min && seconds < max + 1
    ? null
    : `Use a video of ${min} to ${max} seconds.`
}

const round = (seconds: number) => Math.round(seconds * 10) / 10

/**
 * The beats a model saw, made to add up. It says when each ends, by ear and
 * eye; the cuts are measured, so a beat that ends near one ends there. What is
 * too short to say anything in goes with the beat after it.
 */
export function toBeats(
  seen: { part: string; until: number; does: string; shot: string }[],
  seconds: number,
  cuts: number[]
): SampleBeat[] {
  const beats: SampleBeat[] = []
  let from = 0
  for (const { part, until, does, shot } of seen.slice(0, SAMPLE_MAX_BEATS)) {
    if (!does.trim() || !shot.trim() || !Number.isFinite(until)) continue
    const cut = cuts.reduce(
      (best, at) => (Math.abs(at - until) < Math.abs(best - until) ? at : best),
      Infinity
    )
    const end = Math.min(
      seconds,
      Math.abs(cut - until) <= NEAR_CUT ? cut : until
    )
    if (end - from < BEAT_MIN) continue
    beats.push({
      part: getSamplePart(part)?.id ?? "product",
      seconds: round(end - from),
      does: does.trim().slice(0, TEXT_MAX),
      shot: shot.trim().slice(0, TEXT_MAX),
    })
    from = end
  }
  // The last one runs to the end, whatever was said about it.
  const last = beats.at(-1)
  if (last) last.seconds = round(last.seconds + seconds - from)
  return beats
}

/**
 * The sample as a script for a film, a scene for each beat. The film's own
 * storyboard makes shots of it, and people and products are called there.
 */
export function filmScript(
  { idea, beats }: Sample,
  about: { name: string; about: string }
) {
  const scenes = beats.map(
    ({ part, seconds, does, shot }, index) =>
      `${index + 1}. ${getSamplePart(part)!.name}, about ${Math.round(seconds)} seconds. ${does} ${shot}`
  )
  const script = [
    `A short video ad for ${about.name || "our product"}.${about.about ? ` ${about.about}` : ""}`,
    idea,
    ...scenes,
  ].join("\n\n")
  return script.slice(0, FILM_SCRIPT_MAX)
}

function text(value: unknown) {
  return typeof value === "string" && value.length <= TEXT_MAX ? value : null
}

/** Validates an untrusted sample; null when it is malformed. */
export function parseSample(
  value: unknown,
  keeps: (file: string) => boolean
): Sample | null {
  if (typeof value !== "object" || value === null) return null
  const { file, seconds, idea, beats } = value as Record<string, unknown>
  if (typeof file !== "string" || !/\.(mp4|mov)$/.test(file) || !keeps(file))
    return null
  if (typeof seconds !== "number" || sampleProblem(seconds)) return null
  const said = text(idea)
  if (said === null || !Array.isArray(beats)) return null
  if (beats.length > SAMPLE_MAX_BEATS) return null

  const read = beats.map((beat): SampleBeat | null => {
    const part = getSamplePart(beat?.part)?.id
    const does = text(beat?.does)
    const shot = text(beat?.shot)
    const length = beat?.seconds
    if (!part || does === null || shot === null) return null
    if (typeof length !== "number" || !(length > 0 && length <= seconds + 1))
      return null
    return { part, seconds: length, does, shot }
  })
  return read.every((beat) => beat !== null)
    ? { file, seconds, idea: said, beats: read as SampleBeat[] }
    : null
}
