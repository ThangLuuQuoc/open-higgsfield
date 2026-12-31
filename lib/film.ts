import {
  DEFAULT_RESOLUTION,
  FILM_MODEL,
  STILL_MODEL,
  STUDIO_MODELS,
  getStudioModel,
  type AspectRatio,
  type Resolution,
} from "@/lib/catalog"
import type {
  CinemaSettings,
  FilmSettings,
  Job,
  Opening,
  StillSettings,
} from "@/lib/generation"
import {
  CINEMA_APERTURES,
  CINEMA_CAMERAS,
  CINEMA_FOCALS,
  CINEMA_GENRES,
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  LIPSYNC_LINE_MAX,
  findChoice,
} from "@/lib/studios"
import { keep } from "@/lib/utils"

/** What stays the same from the first shot of a film to the last. */
export type FilmLook = {
  /** One of `STUDIO_MODELS`; all shots are made on it. */
  model: string
  genre: string
  camera: string
  lens: string
  aspectRatio: AspectRatio
  resolution: Resolution
  audio: boolean
}

/**
 * One shot as the member wrote it. What was generated from it are its stills,
 * to look at first, and its takes.
 */
export type FilmShot = {
  id: string
  /** The scene; may be empty while it is being written. */
  prompt: string
  movement: string
  lighting: string
  focal: string
  aperture: string
  duration: number
  /** Carries straight on from the last frame of the shot before it. */
  follows: boolean
  /** What is said, and by which character, by id; the scene has to call them. */
  line: string
  speaker?: string
  /** The still and the take to use, by generation; else it is the newest. */
  still?: string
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
  model: FILM_MODEL.id,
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
    // Every model of the studio makes this length.
    duration: 5,
    follows: false,
    line: "",
  }
}

/** The film on another model, with what that one cannot do brought in line. */
export function onModel(
  { look, shots }: Pick<Film, "look" | "shots">,
  id: string
) {
  const model = getStudioModel(id)
  return {
    look: {
      ...look,
      model: model.id,
      aspectRatio: keep(model.aspectRatios, look.aspectRatio),
      resolution: keep(model.resolutions, look.resolution),
    },
    shots: shots.map((shot) => ({
      ...shot,
      duration: nearestDuration(id, shot.duration),
    })),
  }
}

/** The length closest to this one that a model makes. */
export function nearestDuration(id: string, seconds: number) {
  return getStudioModel(id).durations.reduce((best, duration) =>
    Math.abs(duration - seconds) < Math.abs(best - seconds) ? duration : best
  )
}

export function filmTitle({ title }: { title: string }) {
  return title.trim() || "Untitled film"
}

export function filmSeconds(shots: FilmShot[]) {
  return shots.reduce((total, shot) => total + shot.duration, 0)
}

/** What a shot is generated with: the film's look, its own, and its opening. */
export function shotSettings(
  look: FilmLook,
  shot: FilmShot,
  opening?: Opening
): CinemaSettings {
  const { prompt, movement, lighting, focal, aperture, duration } = shot
  const line = shot.line.trim()
  return {
    kind: "cinema",
    ...look,
    prompt,
    movement,
    lighting,
    focal,
    aperture,
    duration,
    opening,
    line:
      shot.speaker && line ? { speaker: shot.speaker, text: line } : undefined,
  }
}

/**
 * What the still of a shot is drawn with. `like` is the still of a shot before
 * it, so that the same place and clothes come back.
 */
export function stillSettings(
  { genre, camera, lens, aspectRatio }: FilmLook,
  { prompt, lighting, focal, aperture }: FilmShot,
  like?: string
): StillSettings {
  return {
    kind: "still",
    prompt,
    model: STILL_MODEL.id,
    genre,
    camera,
    lens,
    focal,
    aperture,
    lighting,
    aspectRatio,
    like,
  }
}

/** What joins takes of a film, in the order given. */
export function joinSettings(
  film: { title: string },
  takes: { id: string; clip: string; made: CinemaSettings }[]
): FilmSettings {
  const { aspectRatio, resolution } = takes[0].made
  return {
    kind: "film",
    prompt: filmTitle(film),
    clips: takes.map(({ clip }) => clip),
    // Only from this very take: after another one there is a cut.
    carriesOn: takes.map(
      ({ made: { opening } }, index) =>
        opening?.from === "take" && opening.id === takes[index - 1]?.id
    ),
    duration: takes.reduce((total, { made }) => total + made.duration, 0),
    aspectRatio,
    resolution,
  }
}

/** Compares what was asked for, whatever order the database keeps it in. */
function same(one: unknown, other: unknown): boolean {
  if (!isRecord(one) || !isRecord(other)) return one === other
  const names = new Set([...Object.keys(one), ...Object.keys(other)])
  return [...names].every((name) => same(one[name], other[name]))
}

/** Whether something made for a shot is not what it would be made with now. */
export function isOutdated(made: Job, now: CinemaSettings | StillSettings) {
  const was = made.settings as Partial<Record<string, unknown>>
  return Object.entries({ ...now, prompt: now.prompt.trim() }).some(
    // What a still was drawn after says nothing about the shot itself.
    ([name, value]) => name !== "like" && !same(was[name], value)
  )
}

/** The stills or the takes of one shot, and which of them the film uses. */
function madeFor(shot: FilmShot, jobs: Job[], kind: "still" | "cinema") {
  // Newest first, as the server lists them.
  const mine = jobs.filter(
    (job) => job.settings.kind === kind && job.shotId === shot.id
  )
  const all = mine.filter(
    (job) => job.status === "completed" && job.outputs.length > 0
  )
  const chosen = kind === "still" ? shot.still : shot.take
  return {
    all,
    used: all.find((job) => job.id === chosen) ?? all.at(0),
    pending: mine.find((job) => job.status === "pending"),
    /** Why the last attempt gave nothing, unless a newer one did. */
    failed: mine[0]?.status === "error" ? mine[0] : undefined,
  }
}

export type Made = ReturnType<typeof madeFor>

/** A shot with what was made for it, and what its next take opens on. */
export type ListedShot = {
  shot: FilmShot
  stills: Made
  takes: Made
  /** It carries on from a shot before it. */
  follows: boolean
  opening?: Opening
  /** The shot before has to be there first. */
  waiting: boolean
  /** File key of the still to draw its own after: the last one before it. */
  like?: string
}

/** The shots of a film, in order, each with everything generated for it. */
export function listShots(shots: FilmShot[], jobs: Job[]) {
  const listed: ListedShot[] = []
  for (const [index, shot] of shots.entries()) {
    const before = listed.at(-1)
    const stills = madeFor(shot, jobs, "still")
    // There is nothing before the first shot, wherever it stood earlier.
    const follows = shot.follows && index > 0
    const source = follows ? before?.takes.used : stills.used
    listed.push({
      shot,
      stills,
      takes: madeFor(shot, jobs, "cinema"),
      follows,
      opening: source && { from: follows ? "take" : "still", id: source.id },
      waiting: follows && !source,
      like: before?.stills.used?.outputs[0].key ?? before?.like,
    })
  }
  // Before the first still there is, that one shows the place and the clothes.
  const first = listed.find(({ stills }) => stills.used)
  return listed.map((entry) =>
    entry.like || entry === first
      ? entry
      : { ...entry, like: first?.stills.used?.outputs[0].key }
  )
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
  const model = STUDIO_MODELS.find(({ id }) => id === value.model)
  if (!model?.aspectRatios.includes(aspectRatio)) return null
  if (!model.resolutions.includes(resolution)) return null

  return {
    model: model.id,
    genre: genre.id,
    camera: camera.id,
    lens: lens.id,
    aspectRatio,
    resolution,
    audio,
  }
}

function isId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

function parseShot(value: unknown, model: string): FilmShot | null {
  if (!isRecord(value)) return null
  const { id, follows, speaker, still, take } = value
  // As long as a scene in the Cinema form, which the shot becomes.
  const prompt = text(value.prompt, 4000)
  const movement = findChoice(CINEMA_MOVEMENTS, value.movement)
  const lighting = findChoice(CINEMA_LIGHTING, value.lighting)
  const focal = findChoice(CINEMA_FOCALS, value.focal)
  const aperture = findChoice(CINEMA_APERTURES, value.aperture)
  const duration = value.duration as number
  const line = text(value.line, LIPSYNC_LINE_MAX)
  if (!isId(id) || prompt === null || line === null) return null
  if (!movement || !lighting || !focal || !aperture) return null
  if (!getStudioModel(model).durations.includes(duration)) return null
  if (typeof follows !== "boolean") return null
  const linked = [speaker, still, take]
  if (!linked.every((id) => id === undefined || isId(id))) return null

  return {
    id,
    prompt,
    movement: movement.id,
    lighting: lighting.id,
    focal: focal.id,
    aperture: aperture.id,
    duration,
    follows,
    line,
    ...(isId(speaker) && { speaker }),
    ...(isId(still) && { still }),
    ...(isId(take) && { take }),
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
  const shots = body.shots.map((shot) => parseShot(shot, look.model))
  if (!shots.every((shot) => shot !== null)) return null
  if (new Set(shots.map((shot) => shot.id)).size < shots.length) return null

  return { title, script, look, shots, version }
}
