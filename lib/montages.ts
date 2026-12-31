import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import { getDb, isUuid, schema } from "@/lib/db"
import type { GenerationRow } from "@/lib/db/schema"
import { fileUrl } from "@/lib/media"
import {
  MONTAGE_MAX_MEDIA,
  NEW_MONTAGE,
  montageSeconds,
  type Montage,
  type MontageLine,
  type MontageTile,
} from "@/lib/montage"
import type { Sample } from "@/lib/sample"
import {
  copyMontageFile,
  deleteObjects,
  listObjects,
  montagePrefix,
} from "@/lib/storage"

const { montages, generations } = schema

/** How many an organization may keep. */
const MONTAGES_MAX = 200
/** A file may wait this long to be saved into the montage it was added to. */
const UNSAVED_MS = 60 * 60 * 1000

/** Why something cannot be done with a montage, in words for the member. */
export class MontageError extends Error {}

const columns = {
  id: montages.id,
  title: montages.title,
  brief: montages.brief,
  product: montages.product,
  sample: montages.sample,
  media: montages.media,
  lines: montages.lines,
  openings: montages.openings,
  card: montages.card,
  look: montages.look,
  version: montages.version,
}

function mine(orgId: string, id: string) {
  return and(eq(montages.id, id), eq(montages.orgId, orgId))
}

/** The organization's montages, the last one worked on first. */
export async function listMontages(orgId: string): Promise<MontageTile[]> {
  const db = getDb()
  const rows = await db
    .select({ ...columns, updatedAt: montages.updatedAt })
    .from(montages)
    .where(eq(montages.orgId, orgId))
    .orderBy(desc(montages.updatedAt))
  if (rows.length === 0) return []

  const made = await db
    .selectDistinctOn([generations.montageId], {
      montageId: generations.montageId,
      outputs: generations.outputs,
    })
    .from(generations)
    .where(
      and(
        eq(generations.orgId, orgId),
        inArray(
          generations.montageId,
          rows.map(({ id }) => id)
        ),
        eq(generations.kind, "montage"),
        eq(generations.status, "completed"),
        isNull(generations.removedAt)
      )
    )
    .orderBy(generations.montageId, desc(generations.createdAt))
  const covers = new Map(
    made.map(({ montageId, outputs }) => [montageId, outputs[0]?.key])
  )

  return rows.map((montage) => {
    const cover = covers.get(montage.id) ?? montage.media[0]?.file
    return {
      id: montage.id,
      title: montage.title,
      lines: montage.lines.length,
      seconds: montageSeconds(montage),
      updatedAt: montage.updatedAt.getTime(),
      cover: cover ? fileUrl(cover) : null,
    }
  })
}

/** Starts an empty montage. */
export async function createMontage(
  orgId: string,
  createdBy: string
): Promise<Montage> {
  const db = getDb()
  const [{ total }] = await db
    .select({ total: count() })
    .from(montages)
    .where(eq(montages.orgId, orgId))
  if (total >= MONTAGES_MAX) {
    throw new MontageError(
      `Your organization keeps ${MONTAGES_MAX} montages already. Delete one first.`
    )
  }
  const [montage] = await db
    .insert(montages)
    .values({ ...NEW_MONTAGE, orgId, createdBy })
    .returning(columns)
  return montage
}

export async function getMontage(
  orgId: string,
  id: string
): Promise<Montage | undefined> {
  const [montage] = await getDb()
    .select(columns)
    .from(montages)
    .where(mine(orgId, id))
  return montage
}

/** Saves a montage over the version the member was looking at. See `saveFilm`. */
export async function saveMontage(
  orgId: string,
  { id, version, ...changed }: Montage
): Promise<{ montage: Montage; saved: boolean } | undefined> {
  const [montage] = await getDb()
    .update(montages)
    .set({ ...changed, version: version + 1, updatedAt: new Date() })
    .where(and(mine(orgId, id), eq(montages.version, version)))
    .returning(columns)
  if (montage) return { montage, saved: true }

  const current = await getMontage(orgId, id)
  return current && { montage: current, saved: false }
}

/** Deletes a montage and its files. The videos made of it stay. */
export async function deleteMontage(orgId: string, id: string) {
  const [deleted] = await getDb()
    .delete(montages)
    .where(mine(orgId, id))
    .returning({ id: montages.id })
  if (!deleted) return
  const files = await listObjects(montagePrefix({ id, orgId }))
  await deleteObjects(files.map(({ key }) => key))
}

function filesIn({
  media,
  look,
  sample,
}: Pick<Montage, "media" | "look" | "sample">) {
  return [
    ...(sample ? [sample.file] : []),
    ...media.map(({ file }) => file),
    ...(look.music ? [look.music.file] : []),
  ]
}

/**
 * Gives a montage its own copy of files, in the order given: uploads are gone
 * after a day, and what it takes from the library can be removed there. Files
 * it no longer uses are cleared at the same time.
 */
export async function addMontageFiles(
  orgId: string,
  id: string,
  keys: string[]
): Promise<string[]> {
  const montage = await getMontage(orgId, id)
  if (!montage) throw new MontageError("This montage was deleted.")

  const used = new Set(filesIn(montage))
  const unsaved: string[] = []
  const left: string[] = []
  for (const { key, modifiedAt } of await listObjects(
    montagePrefix({ id, orgId })
  )) {
    if (used.has(key)) continue
    const old = Date.now() - modifiedAt.getTime() > UNSAVED_MS
    ;(old ? left : unsaved).push(key)
  }
  await deleteObjects(left)
  // Added and taken out again, over and over: that has to end somewhere.
  if (unsaved.length + keys.length > MONTAGE_MAX_MEDIA * 5) {
    throw new MontageError("Too many files at once. Try again in an hour.")
  }

  const copies = await Promise.allSettled(
    keys.map((key) => copyMontageFile(key, { id, orgId }))
  )
  const kept = copies.flatMap((copy) =>
    copy.status === "fulfilled" ? [copy.value] : []
  )
  const failed = copies.find((copy) => copy.status === "rejected")
  if (failed) {
    await deleteObjects(kept)
    throw failed.reason
  }
  return kept
}

/**
 * The montage a request says it generates for; null when it names none. Throws
 * `MontageError` when the organization no longer has it.
 */
export async function readMontageLink(orgId: string, value: unknown) {
  if (typeof value !== "object" || value === null) return null
  const { id } = value as Record<string, unknown>
  if (typeof id !== "string" || !isUuid(id)) return null
  const montage = await getMontage(orgId, id)
  if (!montage) throw new MontageError("This montage was deleted.")
  return montage
}

/** What was written for a montage: a whole script, or only other openings. */
export type WrittenScript = {
  title?: string
  action?: string
  lines?: MontageLine[]
  openings?: MontageLine[]
  /** The sample, now that it was watched. */
  sample?: Sample
}

/**
 * Puts what was written in its montage and settles the generation, together or
 * not at all. What the member wrote on the card or as a title stays.
 */
export async function completeMontageScript(
  row: Pick<GenerationRow, "id">,
  { title = "", action = "", lines, openings, sample }: WrittenScript
) {
  await getDb().transaction(async (tx) => {
    const [settled] = await tx
      .update(generations)
      .set({ status: "completed", completedAt: new Date() })
      .where(and(eq(generations.id, row.id), isNull(generations.removedAt)))
      .returning({ montageId: generations.montageId })

    // The member removed it while it was running: it changes nothing.
    if (!settled) {
      await tx.delete(generations).where(eq(generations.id, row.id))
      return
    }
    if (!settled.montageId) return
    const [montage] = await tx
      .select({
        title: montages.title,
        card: montages.card,
        sample: montages.sample,
      })
      .from(montages)
      .where(eq(montages.id, settled.montageId))
      .for("update")
    if (!montage) return
    await tx
      .update(montages)
      .set({
        title: montage.title.trim() ? montage.title : title,
        card: {
          ...montage.card,
          action: montage.card.action.trim() ? montage.card.action : action,
        },
        ...(lines && { lines }),
        ...(openings && { openings }),
        // Not when another one took its place meanwhile.
        ...(sample && montage.sample?.file === sample.file && { sample }),
        version: sql`${montages.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(montages.id, settled.montageId))
  })
}
