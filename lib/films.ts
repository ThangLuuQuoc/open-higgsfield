import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import { getDb, isUuid, schema } from "@/lib/db"
import type { GenerationRow } from "@/lib/db/schema"
import {
  FILM_MAX_SHOTS,
  NEW_LOOK,
  filmSeconds,
  joinSettings,
  type Film,
  type FilmCard,
  type FilmShot,
} from "@/lib/film"
import type { CinemaSettings, FilmSettings } from "@/lib/generation"
import { fileUrl } from "@/lib/media"

const { films, generations } = schema

/** How many an organization may keep. */
const FILMS_MAX = 200

/** Why something cannot be done with a film, in words for the member. */
export class FilmError extends Error {}

const columns = {
  id: films.id,
  title: films.title,
  script: films.script,
  look: films.look,
  shots: films.shots,
  version: films.version,
}

function mine(orgId: string, id: string) {
  return and(eq(films.id, id), eq(films.orgId, orgId))
}

/** The organization's films, the last one worked on first. */
export async function listFilms(orgId: string): Promise<FilmCard[]> {
  const db = getDb()
  const rows = await db
    .select({ ...columns, updatedAt: films.updatedAt })
    .from(films)
    .where(eq(films.orgId, orgId))
    .orderBy(desc(films.updatedAt))
  if (rows.length === 0) return []

  const made = await db
    .selectDistinctOn([generations.filmId], {
      filmId: generations.filmId,
      outputs: generations.outputs,
    })
    .from(generations)
    .where(
      and(
        eq(generations.orgId, orgId),
        inArray(
          generations.filmId,
          rows.map((film) => film.id)
        ),
        inArray(generations.kind, ["film", "cinema"]),
        eq(generations.status, "completed"),
        isNull(generations.removedAt)
      )
    )
    .orderBy(
      generations.filmId,
      desc(sql`${generations.kind} = 'film'`),
      desc(generations.createdAt)
    )
  const covers = new Map(
    made.map(({ filmId, outputs }) => [filmId, outputs[0]?.key])
  )

  return rows.map((film) => {
    const cover = covers.get(film.id)
    return {
      id: film.id,
      title: film.title,
      shots: film.shots.length,
      seconds: filmSeconds(film.shots),
      updatedAt: film.updatedAt.getTime(),
      cover: cover ? fileUrl(cover) : null,
    }
  })
}

/** Starts a film, empty but for its script. */
export async function createFilm(
  orgId: string,
  createdBy: string,
  script = ""
): Promise<Film> {
  const db = getDb()
  const [{ total }] = await db
    .select({ total: count() })
    .from(films)
    .where(eq(films.orgId, orgId))
  if (total >= FILMS_MAX) {
    throw new FilmError(
      `Your organization keeps ${FILMS_MAX} films already. Delete one first.`
    )
  }
  const [film] = await db
    .insert(films)
    .values({
      orgId,
      createdBy,
      title: "",
      script,
      look: NEW_LOOK,
      shots: [],
    })
    .returning(columns)
  return film
}

export async function getFilm(
  orgId: string,
  id: string
): Promise<Film | undefined> {
  const [film] = await getDb()
    .select(columns)
    .from(films)
    .where(mine(orgId, id))
  return film
}

/**
 * Saves a film over the version the member was looking at. `saved` is false
 * when somebody saved a newer one first; `film` is then theirs, untouched.
 * Undefined when the organization has no such film.
 */
export async function saveFilm(
  orgId: string,
  { id, version, ...changed }: Film
): Promise<{ film: Film; saved: boolean } | undefined> {
  const [film] = await getDb()
    .update(films)
    .set({ ...changed, version: version + 1, updatedAt: new Date() })
    .where(and(mine(orgId, id), eq(films.version, version)))
    .returning(columns)
  if (film) return { film, saved: true }

  const current = await getFilm(orgId, id)
  return current && { film: current, saved: false }
}

/** Deletes a film. What was generated for it stays in the library. */
export async function deleteFilm(orgId: string, id: string) {
  await getDb().delete(films).where(mine(orgId, id))
}

/**
 * The film, and the shot of it, a request says it generates for; null when it
 * names none. Throws `FilmError` when the organization no longer has the film.
 */
export async function readFilmLink(orgId: string, value: unknown) {
  if (typeof value !== "object" || value === null) return null
  const { id, shotId, takes } = value as Record<string, unknown>
  if (typeof id !== "string" || !isUuid(id)) return null

  const [film] = await getDb()
    .select({ id: films.id, title: films.title })
    .from(films)
    .where(mine(orgId, id))
  if (!film) throw new FilmError("This film was deleted.")

  return {
    film,
    shotId: typeof shotId === "string" && isUuid(shotId) ? shotId : null,
    takes,
  }
}

/**
 * The settings that join takes of a film, in the order given. Their files,
 * and the length that sets the price, are read from the generations that made
 * them. Null when the list is malformed; throws `FilmError` when one is gone.
 */
export async function joinTakes(
  orgId: string,
  film: { id: string; title: string },
  takes: unknown
): Promise<FilmSettings | null> {
  if (!Array.isArray(takes)) return null
  if (takes.length < 2 || takes.length > FILM_MAX_SHOTS) return null
  if (!takes.every((id) => typeof id === "string" && isUuid(id))) return null

  const rows = await getDb()
    .select()
    .from(generations)
    .where(
      and(
        inArray(generations.id, takes),
        eq(generations.orgId, orgId),
        eq(generations.filmId, film.id),
        eq(generations.kind, "cinema"),
        eq(generations.status, "completed"),
        isNull(generations.removedAt)
      )
    )
  const byId = new Map(rows.map((row) => [row.id, row]))
  const shots = takes.flatMap((id: string) => {
    const row = byId.get(id.toLowerCase())
    const clip = row?.outputs[0]?.key
    return clip
      ? [{ id: row!.id, clip, made: row!.settings as CinemaSettings }]
      : []
  })
  if (shots.length < takes.length) {
    throw new FilmError(
      "One of these shots was just removed. Check the film and try again."
    )
  }

  return joinSettings(film, shots)
}

/**
 * Gives a shot the picture it opens on: a still of this film, or the take
 * whose last frame the task will take. Throws `FilmError` when that is gone.
 */
export async function openShot(
  orgId: string,
  filmId: string,
  settings: CinemaSettings
): Promise<CinemaSettings> {
  const { from, id } = settings.opening!
  const [made] = await getDb()
    .select({ outputs: generations.outputs })
    .from(generations)
    .where(
      and(
        eq(generations.id, id),
        eq(generations.orgId, orgId),
        eq(generations.filmId, filmId),
        eq(generations.kind, from === "still" ? "still" : "cinema"),
        eq(generations.status, "completed"),
        isNull(generations.removedAt)
      )
    )
  const file = made?.outputs[0]?.key
  if (!file) {
    throw new FilmError(
      from === "still"
        ? "The still this shot opens on was just removed. Check the film and try again."
        : "The shot before this one was just removed. Check the film and try again."
    )
  }
  return from === "still"
    ? { ...settings, startFrame: file }
    : { ...settings, follows: file }
}

/**
 * Puts the shots a script was split into in its film and settles the
 * generation, together or not at all. They replace the shots that were there;
 * a title the member wrote stays.
 */
export async function completeStoryboard(
  row: Pick<GenerationRow, "id">,
  { title, shots }: { title: string; shots: FilmShot[] }
) {
  await getDb().transaction(async (tx) => {
    const [settled] = await tx
      .update(generations)
      .set({ status: "completed", completedAt: new Date() })
      .where(and(eq(generations.id, row.id), isNull(generations.removedAt)))
      .returning({ filmId: generations.filmId })

    // The member removed it while it was running: it changes nothing.
    if (!settled) {
      await tx.delete(generations).where(eq(generations.id, row.id))
      return
    }
    if (!settled.filmId) return
    await tx
      .update(films)
      .set({
        title: sql`case when trim(${films.title}) = '' then ${title} else ${films.title} end`,
        shots,
        version: sql`${films.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(films.id, settled.filmId))
  })
}
