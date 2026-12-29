import {
  CINEMA_MODEL,
  DEFAULT_RESOLUTION,
  type AspectRatio,
  type Resolution,
} from "@/lib/catalog"
import type { CinemaSettings, FilmSettings, Job } from "@/lib/generation"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  findChoice,
} from "@/lib/studios"

/** What stays the same from the first shot of a film to the last. */
export type FilmLook = {
  genre: string
  camera: string
  lens: string
  aspectRatio: AspectRatio
  resolution: Resolution
  audio: boolean
}

/** One shot as the member wrote it. What was generated from it are its takes. */
export type FilmShot = {
  id: string
  /** The scene; may be empty while it is being written. */
  prompt: string
  movement: string
  lighting: string
  focal: string
  aperture: string
  duration: number
  /** The take to use, by generation; without one it is the newest. */
  take?: string
}

/** A film of several shots, shared by the organization. */
export type Film = {
  id: string
  title: string
  script: string
  look: FilmLook
  shots: FilmShot[]
  /** Goes up with every save, so an older copy cannot undo a newer one. */
  version: number
}

/** A film as the list of films shows it. */
export type FilmCard = {
  id: string
  title: string
  shots: number
  seconds: number
  updatedAt: number
  /** The newest thing made for it: the joined film, or else a shot. */
  cover: string | null
}

/** What a request to generate for a film says about it. */
export type FilmRequest = {
  id: string
  /** The shot a new take is of. */
  shotId?: string
  /** The takes to join, in order, by generation. */
  takes?: string[]
}

export const FILMS_PATH = "/studios/cinema/films"
export const FILM_TITLE_MAX = 120
export const FILM_SCRIPT_MAX = 8000
export const FILM_MAX_SHOTS = 20
/** How long a storyboard can be asked to last, in seconds. */
export const FILM_LENGTHS = [15, 30, 60, 90, 120] as const

/** The steps of joining a film, in order, as the task reports them. */
export const FILM_STEPS = [
  "Reading your shots",
  "Joining your film",
  "Saving",
] as const

export const NEW_LOOK: FilmLook = {
  genre: CINEMA_GENRES[0].id,
  camera: CINEMA_CAMERAS[0].id,
  lens: CINEMA_LENSES[0].id,
  aspectRatio: "16:9",
  resolution: DEFAULT_RESOLUTION,
  audio: true,
}

export function newShot(): FilmShot {
  return {
    id: crypto.randomUUID(),
    prompt: "",
    movement: CINEMA_MOVEMENTS[0].id,
    lighting: CINEMA_LIGHTING[0].id,
    focal: CINEMA_FOCALS[0].id,
    aperture: CINEMA_APERTURES[0].id,
    duration: CINEMA_MODEL.durations[0],
  }
}

export function filmTitle({ title }: { title: string }) {
  return title.trim() || "Untitled film"
}

export function filmSeconds(shots: FilmShot[]) {
  return shots.reduce((total, shot) => total + shot.duration, 0)
}

/** What a shot is generated with: the film's look and its own. */
export function shotSettings(
  look: FilmLook,
  { prompt, movement, lighting, focal, aperture, duration }: FilmShot
): CinemaSettings {
  return {
    kind: "cinema",
    ...look,
    prompt,
    movement,
    lighting,
    focal,
    aperture,
    duration,
  }
}

/** What joins takes of a film, in the order given. */
export function joinSettings(
  film: { title: string },
  takes: { clip: string; made: CinemaSettings }[]
): FilmSettings {
  const { aspectRatio, resolution } = takes[0].made
  return {
    kind: "film",
    prompt: filmTitle(film),
    clips: takes.map(({ clip }) => clip),
    duration: takes.reduce((total, { made }) => total + made.duration, 0),
    aspectRatio,
    resolution,
  }
}

/** Whether the shot, or the film's look, was changed after a take was made. */
export function isOutdated(take: Job, look: FilmLook, shot: FilmShot) {
  const made = take.settings as Partial<Record<string, unknown>>
  const now = shotSettings(look, { ...shot, prompt: shot.prompt.trim() })
  return Object.entries(now).some(([name, value]) => made[name] !== value)
}

/** Everything generated for one shot, and which of it the film uses. */
export function takesOf(shot: FilmShot, jobs: Job[]) {
  // Newest first, as the server lists them.
  const mine = jobs.filter(
    (job) => job.settings.kind === "cinema" && job.shotId === shot.id
  )
  const takes = mine.filter(
    (job) => job.status === "completed" && job.outputs.length > 0
  )
  return {
    takes,
    take: takes.find((job) => job.id === shot.take) ?? takes.at(0),
    pending: mine.find((job) => job.status === "pending"),
    /** Why the last attempt gave nothing, unless a newer one did. */
    failed: mine[0]?.status === "error" ? mine[0] : undefined,
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value : null
}

function parseLook(value: unknown): FilmLook | null {
  if (!isRecord(value)) return null
  const genre = findChoice(CINEMA_GENRES, value.genre)
  const camera = findChoice(CINEMA_CAMERAS, value.camera)
  const lens = findChoice(CINEMA_LENSES, value.lens)
  const { audio } = value
  const aspectRatio = value.aspectRatio as AspectRatio
  const resolution = value.resolution as Resolution
  if (!genre || !camera || !lens || typeof audio !== "boolean") return null
  if (!CINEMA_MODEL.aspectRatios.includes(aspectRatio)) return null
  if (!CINEMA_MODEL.resolutions.includes(resolution)) return null

  return {
    genre: genre.id,
    camera: camera.id,
    lens: lens.id,
    aspectRatio,
    resolution,
    audio,
  }
}

function parseShot(value: unknown): FilmShot | null {
  if (!isRecord(value)) return null
  const { id, take } = value
  // As long as a scene in the Cinema form, which the shot becomes.
  const prompt = text(value.prompt, 4000)
  const movement = findChoice(CINEMA_MOVEMENTS, value.movement)
  const lighting = findChoice(CINEMA_LIGHTING, value.lighting)
  const focal = findChoice(CINEMA_FOCALS, value.focal)
  const aperture = findChoice(CINEMA_APERTURES, value.aperture)
  const duration = value.duration as number
  if (typeof id !== "string" || !UUID.test(id) || prompt === null) return null
  if (!movement || !lighting || !focal || !aperture) return null
  if (!CINEMA_MODEL.durations.includes(duration)) return null
  if (take !== undefined && !(typeof take === "string" && UUID.test(take))) {
    return null
  }

  return {
    id,
    prompt,
    movement: movement.id,
    lighting: lighting.id,
    focal: focal.id,
    aperture: aperture.id,
    duration,
    ...(take && { take }),
  }
}

/** Validates an untrusted film. Returns null when it is malformed. */
export function parseFilm(body: unknown): Omit<Film, "id"> | null {
  if (!isRecord(body)) return null
  const title = text(body.title, FILM_TITLE_MAX)
  const script = text(body.script, FILM_SCRIPT_MAX)
  const look = parseLook(body.look)
  const version = body.version as number
  if (title === null || script === null || !look) return null
  if (!Number.isInteger(version)) return null
  if (!Array.isArray(body.shots) || body.shots.length > FILM_MAX_SHOTS) {
    return null
  }
  const shots = body.shots.map(parseShot)
  if (!shots.every((shot) => shot !== null)) return null
  if (new Set(shots.map((shot) => shot.id)).size < shots.length) return null

  return { title, script, look, shots, version }
}
