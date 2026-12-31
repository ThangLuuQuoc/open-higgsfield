import { auth, idempotencyKeys, runs, tasks } from "@trigger.dev/sdk"
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm"

import { CAPTIONS_MAX_SECONDS } from "@/lib/catalog"
import { refund } from "@/lib/credits"
import { getDb, isUuid, schema } from "@/lib/db"
import type { GenerationRow } from "@/lib/db/schema"
import { resolveElements } from "@/lib/elements"
import { joinTakes, openShot, readFilmLink } from "@/lib/films"
import { buildSettings, scriptProblem } from "@/lib/montage"
import { MontageError, readMontageLink } from "@/lib/montages"
import {
  TASK_IDS,
  clipOf,
  filesOf,
  mapFiles,
  parseGenerationSettings,
  upscaleSettings,
  type GenerationKind,
  type GenerationSettings,
  type Job,
} from "@/lib/generation"
import {
  LIBRARY_KINDS,
  MEDIA_KINDS,
  type LibraryPage,
  type Media,
  type Versions,
} from "@/lib/media"
import {
  belongsTo,
  copyReference,
  deleteObjects,
  keeperOf,
  ownsKey,
} from "@/lib/storage"

/** How long a pending row may go without a run before one is looked for. */
const DISPATCH_GRACE_MS = 2 * 60 * 1000

/** How many generations the library shows at a time. */
const LIBRARY_PAGE = 48

/** How many files the editing room offers to go on with. */
const RECENT_EDITS = 12

/** How many of the generations made for a film or a montage are looked at. */
const OWNED_JOBS = 300

/** Shapes a row for the browser, with a token to follow it while it runs. */
export async function toJob(
  row: GenerationRow,
  favorites: number[] = []
): Promise<Job> {
  const pending = row.status === "pending" && row.runId

  return {
    id: row.id,
    userId: row.userId,
    settings: row.settings,
    credits: row.credits,
    createdAt: row.createdAt.getTime(),
    status: row.status,
    error: row.error ?? undefined,
    favorites,
    folderId: row.folderId,
    filmId: row.filmId,
    shotId: row.shotId,
    montageId: row.montageId,
    chatId: row.chatId,
    planItemId: row.planItemId,
    parentId: row.parentId,
    outputs: row.outputs.map((output, index) => ({
      key: output.key,
      url: `/api/generations/${row.id}/file?i=${index}`,
      contentType: output.contentType,
      size: output.size,
    })),
    runId: pending ? row.runId! : undefined,
    publicAccessToken: pending
      ? await auth.createPublicToken({
          scopes: { read: { runs: [row.runId!] } },
          expirationTime: "1d",
        })
      : undefined,
  }
}

/**
 * Hands a generation to its Trigger.dev task and returns the run's id. Keyed
 * by the generation, so asking again returns the run it already has instead
 * of starting, and paying for, a second one.
 */
export async function dispatch(row: Pick<GenerationRow, "id" | "kind" | "orgId" | "userId">) {
  const handle = await tasks.trigger(
    TASK_IDS[row.kind],
    { generationId: row.id },
    {
      tags: [row.orgId, row.userId],
      // A backlog expires instead of running, and charging, hours later.
      ttl: "15m",
      idempotencyKey: await idempotencyKeys.create(row.id, { scope: "global" }),
    }
  )
  return handle.id
}

/**
 * Records which run is doing a generation. The run exists by now, so a failed
 * write is not a failed generation: it is logged, and `reconcile` finds the
 * run again later.
 */
export async function saveRunId(id: string, runId: string) {
  try {
    await getDb()
      .update(schema.generations)
      .set({ runId })
      .where(eq(schema.generations.id, id))
  } catch (error) {
    console.error("Failed to record the run of generation", id, error)
  }
}

/** What gives away that a message is about our account, not the request. */
const OURS = /https?:\/\/|vercel|ai.?gateway|api.?key|credit card|insufficient (funds|credit)/i

/**
 * What members read about a failure. A provider's own words help when they are
 * about the prompt; about our account with it, they are only for the log.
 */
function publicReason(id: string, reason: string) {
  if (/may contain real person/i.test(reason)) {
    return "This model does not take pictures of real people. Choose another one, such as Wan or Grok Imagine, or use a picture without people."
  }
  if (!OURS.test(reason)) return reason
  console.error("Generation failed on our side", id, reason)
  return "The service that makes this is not available right now. Try again later."
}

/**
 * Marks a pending generation as failed and gives its credits back, together
 * or not at all. Does nothing if it already settled, so the task and the
 * reconciler can both call it.
 */
export async function failGeneration(id: string, reason: string) {
  const message = publicReason(id, reason)
  const failed = await getDb().transaction(async (tx) => {
    const [failed] = await tx
      .update(schema.generations)
      .set({ status: "error", error: message, completedAt: new Date() })
      .where(
        and(eq(schema.generations.id, id), eq(schema.generations.status, "pending"))
      )
      .returning()
    if (!failed) return undefined

    await refund(failed, tx)
    // The member removed it while it was pending; it was kept only for this.
    if (failed.removedAt) {
      await tx.delete(schema.generations).where(eq(schema.generations.id, id))
    }
    return failed
  })
  if (failed?.removedAt) await deleteFiles(failed)
  return failed
}

/**
 * The task records how its own run ends, but a run that never starts, such as
 * one that expires in the queue or is cancelled, cannot. This settles a
 * pending row whose run is over without having done so.
 */
async function reconcile(row: GenerationRow): Promise<GenerationRow> {
  if (row.status !== "pending") return row

  try {
    let runId = row.runId
    if (!runId) {
      // The request that created it is probably still handing it over.
      if (Date.now() - row.createdAt.getTime() < DISPATCH_GRACE_MS) return row
      // Its run was never recorded. This returns that run, or starts the one
      // the organization paid for if the handover never happened.
      runId = await dispatch(row)
      await saveRunId(row.id, runId)
      row = { ...row, runId }
    }

    const run = await runs.retrieve(runId)
    if (!run.isCompleted || run.isSuccess) return row

    const settled = await failGeneration(
      row.id,
      run.status === "EXPIRED"
        ? "The generation waited too long to start. Try again."
        : (run.error?.message ?? "The generation did not finish.")
    )
    if (settled) return settled

    // The task settled it in the meantime.
    const [current] = await getDb()
      .select()
      .from(schema.generations)
      .where(eq(schema.generations.id, row.id))
    return current ?? row
  } catch (error) {
    console.error("Failed to reconcile generation", row.id, error)
    return row
  }
}

/** Brings pending rows up to date and shapes them all for one member. */
async function toJobs(rows: GenerationRow[], userId: string) {
  const [reconciled, marks] = await Promise.all([
    Promise.all(rows.map(reconcile)),
    rows.length === 0
      ? []
      : getDb()
          .select()
          .from(schema.favorites)
          .where(
            and(
              eq(schema.favorites.userId, userId),
              inArray(
                schema.favorites.generationId,
                rows.map((row) => row.id)
              )
            )
          ),
  ])

  const favorites = new Map<string, number[]>()
  for (const { generationId, output } of marks) {
    favorites.set(generationId, [...(favorites.get(generationId) ?? []), output])
  }
  return Promise.all(
    reconciled
      .filter((row) => !row.removedAt)
      .map((row) => toJob(row, favorites.get(row.id)))
  )
}

/** Not removed, or removed while pending: those are loaded to be reconciled. */
function alive() {
  const { removedAt, status } = schema.generations
  return or(isNull(removedAt), eq(status, "pending"))
}

/** An organization's generations of one kind, newest first. */
export async function listJobs(
  orgId: string,
  userId: string,
  kind: GenerationKind
) {
  const rows = await getDb()
    .select()
    .from(schema.generations)
    .where(
      and(
        eq(schema.generations.orgId, orgId),
        eq(schema.generations.kind, kind),
        alive()
      )
    )
    .orderBy(desc(schema.generations.createdAt))
    .limit(100)

  return toJobs(rows, userId)
}

/** What was made for one film or montage, newest first, whatever the kind. */
export async function listJobsFor(
  orgId: string,
  userId: string,
  owner: "filmId" | "montageId" | "chatId",
  id: string
) {
  const rows = await getDb()
    .select()
    .from(schema.generations)
    .where(
      and(
        eq(schema.generations.orgId, orgId),
        eq(schema.generations[owner], id),
        alive()
      )
    )
    .orderBy(desc(schema.generations.createdAt))
    .limit(OWNED_JOBS)

  return toJobs(rows, userId)
}

/** Where a file belongs in a line of edits. */
type Line = { origin: string; parentId: string | null }

/** The organization's generation that a stored file is kept with. */
async function findKeeper(orgId: string, key: string) {
  const id = keeperOf(key)
  if (!id || !isUuid(id)) return null
  const [row] = await getDb()
    .select()
    .from(schema.generations)
    .where(
      and(eq(schema.generations.id, id), eq(schema.generations.orgId, orgId))
    )
  return row ?? null
}

function isOutputOf(row: GenerationRow, key: string) {
  return row.outputs.some((output) => output.key === key)
}

/** Which file an edit of this one goes back to, and through which edit. */
async function lineOf(orgId: string, key: string): Promise<Line> {
  const row = await findKeeper(orgId, key)
  if (row?.origin) {
    if (isOutputOf(row, key)) return { origin: row.origin, parentId: row.id }
    // Its copy of what it was made from is that same file over again.
    if ("source" in row.settings && row.settings.source === key) {
      return { origin: row.origin, parentId: row.parentId }
    }
  }
  return { origin: key, parentId: null }
}

/** Everything made out of the file this one goes back to, oldest first. */
export async function listVersions(
  orgId: string,
  userId: string,
  key: string
): Promise<Versions> {
  const { origin } = await lineOf(orgId, key)
  const { generations } = schema
  const rows = await getDb()
    .select()
    .from(generations)
    .where(
      and(
        eq(generations.orgId, orgId),
        eq(generations.origin, origin),
        alive()
      )
    )
    .orderBy(generations.createdAt)

  const versions = await toJobs(rows, userId)
  // An upload is gone after a day. An edit made from it has its own copy.
  const first = versions.find((version) => !version.parentId)?.settings
  return {
    original: first && "source" in first ? first.source : origin,
    versions,
  }
}

/** The newest edit of each file the organization worked on last. */
export async function listRecentEdits(orgId: string, userId: string) {
  const { generations } = schema
  const db = getDb()
  const newest = db
    .selectDistinctOn([generations.origin], { id: generations.id })
    .from(generations)
    .where(
      and(
        eq(generations.orgId, orgId),
        inArray(generations.kind, [
          "image-retouch",
          "video-retouch",
          "soundtrack",
          "captions",
        ]),
        eq(generations.status, "completed"),
        isNull(generations.removedAt)
      )
    )
    .orderBy(generations.origin, desc(generations.createdAt))

  const rows = await db
    .select()
    .from(generations)
    .where(inArray(generations.id, newest))
    .orderBy(desc(generations.createdAt))
    .limit(RECENT_EDITS)
  return toJobs(rows, userId)
}

export type LibraryFilter = {
  media?: Media
  /** Words to look for in the prompt, or in the name of the product. */
  query?: string
  folderId?: string
  /** Only what this member marked. */
  favorites?: boolean
  /** Where the previous page ended. */
  cursor?: { createdAt: string; id: string }
}

/** One page of everything the organization has made, newest first. */
export async function listLibrary(
  orgId: string,
  userId: string,
  { media, query, folderId, favorites, cursor }: LibraryFilter
): Promise<LibraryPage> {
  const { generations, favorites: marks } = schema
  const db = getDb()

  const rows = await db
    .select({
      row: generations,
      // As text: a JavaScript date would drop the microseconds, and with them
      // the exact place the next page starts from.
      createdAt: sql<string>`${generations.createdAt}::text`,
    })
    .from(generations)
    .where(
      and(
        eq(generations.orgId, orgId),
        isNull(generations.removedAt),
        inArray(
          generations.kind,
          media ? [...MEDIA_KINDS[media]] : LIBRARY_KINDS
        ),
        folderId ? eq(generations.folderId, folderId) : undefined,
        query
          ? sql`concat_ws(' ', ${generations.settings}->>'prompt', ${generations.settings}#>>'{product,name}') ilike ${`%${query.replace(/[\\%_]/g, "\\$&")}%`}`
          : undefined,
        favorites
          ? inArray(
              generations.id,
              db
                .select({ id: marks.generationId })
                .from(marks)
                .where(eq(marks.userId, userId))
            )
          : undefined,
        cursor &&
          sql`(${generations.createdAt}, ${generations.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
      )
    )
    .orderBy(desc(generations.createdAt), desc(generations.id))
    // One more than a page, to know whether another one follows.
    .limit(LIBRARY_PAGE + 1)

  const page = rows.slice(0, LIBRARY_PAGE)
  const last = page.at(-1)
  return {
    jobs: await toJobs(
      page.map(({ row }) => row),
      userId
    ),
    nextCursor:
      rows.length > LIBRARY_PAGE && last
        ? `${last.createdAt}_${last.row.id}`
        : null,
  }
}

/** What to generate, and what it belongs to. */
type GenerationRequest = {
  settings: GenerationSettings
  filmId: string | null
  shotId: string | null
  montageId: string | null
  origin: string | null
  parentId: string | null
}

/**
 * Validates what a member asked to generate; null when it is malformed. Work
 * on a film names the film, and its shots by the generations that made them;
 * throws `FilmError` when one of those is gone. A montage is built from what is
 * saved of it, whatever the request says. See also `parseSettings`.
 */
export async function parseRequest(
  orgId: string,
  body: unknown
): Promise<GenerationRequest | null> {
  if (typeof body !== "object" || body === null) return null
  const { kind, film, montage } = body as Record<string, unknown>
  if (kind === "montage" || kind === "montage-script") {
    return parseMontageRequest(orgId, kind, body, montage)
  }
  const filmed =
    kind === "cinema" ||
    kind === "still" ||
    kind === "storyboard" ||
    kind === "film"
  const link = filmed ? await readFilmLink(orgId, film) : null
  // Only a shot can also be made on its own.
  if (!link && filmed && kind !== "cinema") return null

  let settings =
    link && kind === "film"
      ? await joinTakes(orgId, link.film, link.takes)
      : await parseSettings(orgId, body)
  if (!settings) return null
  if (settings.kind === "cinema" && settings.opening) {
    if (!link) return null
    settings = await openShot(orgId, link.film.id, settings)
  }

  const line = "source" in settings && (await lineOf(orgId, settings.source))
  return {
    settings,
    filmId: link?.film.id ?? null,
    shotId: ((kind === "cinema" || kind === "still") && link?.shotId) || null,
    montageId: null,
    origin: null,
    parentId: null,
    ...line,
  }
}

async function parseMontageRequest(
  orgId: string,
  kind: "montage" | "montage-script",
  body: object,
  link: unknown
): Promise<GenerationRequest | null> {
  const montage = await readMontageLink(orgId, link)
  if (!montage) return null

  let settings: GenerationSettings | null
  if (kind === "montage-script") {
    settings = parseGenerationSettings(body, () => false)
    if (settings?.kind !== "montage-script") return null
    const problem = scriptProblem(montage, settings.part)
    if (problem) throw new MontageError(problem)
  } else {
    const built = buildSettings(montage)
    if (built.problem !== null) throw new MontageError(built.problem)
    settings = built.settings
  }
  return {
    settings,
    filmId: null,
    shotId: null,
    montageId: montage.id,
    origin: null,
    parentId: null,
  }
}

/**
 * An upscale names only the result to enlarge: its length and size, which set
 * the price, are read from the generation that made it. What a prompt calls
 * with @ is read from the database too; throws `ElementError` when that will
 * not work.
 */
async function parseSettings(
  orgId: string,
  body: object
): Promise<GenerationSettings | null> {
  const { kind, source, model, resolution } = body as Record<string, unknown>
  if (kind === "image-upscale" || kind === "video-upscale") {
    if (typeof source !== "string") return null
    const made = await findKeeper(orgId, source)
    const settings =
      made && isOutputOf(made, source)
        ? upscaleSettings(made.settings, {
            source,
            size: made.outputs.find(({ key }) => key === source)?.size,
            model,
            resolution,
          })
        : null
    // What was made decides the kind; anything else was not what was asked.
    return settings?.kind === kind ? settings : null
  }

  const settings = parseGenerationSettings(body, (key) => ownsKey(orgId, key))
  if (settings?.kind === "soundtrack" || settings?.kind === "captions") {
    const { source } = settings
    const made = await findKeeper(orgId, source)
    // Made again, it starts from the copy the first one kept of its video.
    const again =
      (made?.settings.kind === "soundtrack" ||
        made?.settings.kind === "captions") &&
      made.settings.source === source
    if (!made || !(again || isOutputOf(made, source))) return settings
    const clip = clipOf(made.settings) ?? undefined
    const from = { prompt: made.settings.prompt, clip }
    if (settings.kind === "soundtrack") return { ...settings, ...from }

    // Its price goes by its length. The videos of a montage differ in theirs,
    // so for one of those the task alone checks what the browser measured.
    const known =
      made.settings.kind === "captions"
        ? made.settings.seconds
        : made.settings.kind === "montage"
          ? 0
          : (clip?.duration ?? 0)
    const seconds = Math.max(settings.seconds, known)
    return seconds > CAPTIONS_MAX_SECONDS
      ? null
      : { ...settings, ...from, seconds }
  }
  return (
    settings &&
    resolveElements(orgId, settings, (body as { elements?: unknown }).elements)
  )
}

/**
 * Gives a generation about to start its own copy of every file it works from,
 * and returns the settings pointing at those. Throws `MissingFileError` when
 * one is gone; whatever was copied by then is removed again.
 */
export async function adoptFiles(
  generation: { id: string; orgId: string },
  settings: GenerationSettings
) {
  const keys = [...new Set(filesOf(settings))]
  const copies = await Promise.allSettled(
    keys.map((key, index) => copyReference(key, generation, index))
  )
  const copied = new Map(
    copies.flatMap((copy, index) =>
      copy.status === "fulfilled" ? [[keys[index], copy.value] as const] : []
    )
  )

  const failed = copies.find((copy) => copy.status === "rejected")
  if (failed) {
    await deleteObjects([...copied.values()])
    throw failed.reason
  }
  return mapFiles(settings, (key) => copied.get(key)!)
}

/** Removes a generation's results and its copies of what it was made from. */
export async function deleteFiles(
  row: Pick<GenerationRow, "id" | "orgId" | "outputs" | "settings">
) {
  await deleteObjects([
    ...row.outputs.map((output) => output.key),
    ...filesOf(row.settings).filter((key) => belongsTo(row, key)),
  ])
}
