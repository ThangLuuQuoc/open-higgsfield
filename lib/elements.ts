import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { and, asc, count, eq, isNull } from "drizzle-orm"

import { castImage, type CastMember } from "@/lib/cast"
import { getVoice } from "@/lib/catalog"
import { getDb, schema } from "@/lib/db"
import { callElements, type GenerationSettings } from "@/lib/generation"
import {
  ELEMENT_DESCRIPTION_MAX,
  ELEMENT_MAX_IMAGES,
  ELEMENT_NAME_MAX,
  getElementType,
  handleOf,
  readMentions,
  toName,
  type StudioElement,
} from "@/lib/mentions"
import { storeUpload } from "@/lib/server/uploads"
import { copyElementImage, deleteObjects, ownsKey } from "@/lib/storage"

const { elements } = schema

/** How many an organization may keep. */
const ELEMENTS_MAX = 200

/** Why an element cannot be saved, or called, in words for the member. */
export class ElementError extends Error {}

/** There already is one with this name. */
class NameTakenError extends ElementError {}

type ElementInput = Omit<StudioElement, "id">

const columns = {
  id: elements.id,
  type: elements.type,
  name: elements.name,
  description: elements.description,
  images: elements.images,
  cast: elements.cast,
  voice: elements.voice,
}

/** What a member wants to save, checked; or what is wrong with it. */
export function parseElement(
  orgId: string,
  body: unknown
): ElementInput | { problem: string } {
  const input = (typeof body === "object" && body ? body : {}) as Record<
    string,
    unknown
  >
  const type = getElementType(input.type)
  const name = typeof input.name === "string" ? toName(input.name) : null
  const description =
    typeof input.description === "string" ? input.description.trim() : ""
  const images = Array.isArray(input.images) ? [...new Set(input.images)] : []

  if (!type) return { problem: "Choose a character, a place or a product." }
  if (!name) {
    return {
      problem: `Use a name of up to ${ELEMENT_NAME_MAX} letters, digits and hyphens.`,
    }
  }
  if (description.length > ELEMENT_DESCRIPTION_MAX) {
    return {
      problem: `Keep the description under ${ELEMENT_DESCRIPTION_MAX} characters.`,
    }
  }
  if (images.length === 0 || images.length > ELEMENT_MAX_IMAGES) {
    return { problem: `Add 1 to ${ELEMENT_MAX_IMAGES} pictures.` }
  }
  // Not every model reads WebP, and an element has to work in all of them.
  const usable = images.every(
    (key) =>
      typeof key === "string" && /\.(jpg|png)$/.test(key) && ownsKey(orgId, key)
  )
  if (!usable) return { problem: "Use JPEG or PNG pictures." }

  // Only somebody can speak.
  const voice =
    type.id === "character" ? getVoice(String(input.voice))?.id : undefined
  return {
    type: type.id,
    name,
    description,
    images: images as string[],
    voice: voice ?? null,
  }
}

/** The organization's characters, places and products, by name. */
export function listElements(orgId: string): Promise<StudioElement[]> {
  return getDb()
    .select(columns)
    .from(elements)
    .where(eq(elements.orgId, orgId))
    .orderBy(asc(elements.handle))
}

/** Drizzle wraps what the driver throws; Postgres's code is on the cause. */
function explain(error: unknown, name: string) {
  const cause = error instanceof Error ? (error.cause ?? error) : error
  return (cause as { code?: string } | null)?.code === "23505"
    ? new NameTakenError(`There is already an @${name}. Use another name.`)
    : error
}

/** Copies pictures into an element's folder: all of them, or none. */
async function keepImages(
  element: { id: string; orgId: string },
  keys: string[]
) {
  const copies = await Promise.allSettled(
    keys.map((key) => copyElementImage(key, element))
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

export async function createElement(
  orgId: string,
  createdBy: string,
  input: ElementInput
): Promise<StudioElement> {
  const db = getDb()
  // Ready-made people are few, and do not take the place of the member's own.
  const [{ total }] = await db
    .select({ total: count() })
    .from(elements)
    .where(and(eq(elements.orgId, orgId), isNull(elements.cast)))
  if (!input.cast && total >= ELEMENTS_MAX) {
    throw new ElementError(
      `Your organization keeps ${ELEMENTS_MAX} already. Delete one first.`
    )
  }

  const id = crypto.randomUUID()
  const images = await keepImages({ id, orgId }, input.images)
  try {
    const [created] = await db
      .insert(elements)
      .values({
        ...input,
        id,
        orgId,
        createdBy,
        images,
        handle: handleOf(input.name),
      })
      .returning(columns)
    return created
  } catch (error) {
    await deleteObjects(images)
    throw explain(error, input.name)
  }
}

/** The organization's own copy of a ready-made person, if it has one. */
async function findCast(orgId: string, cast: string) {
  const [found] = await getDb()
    .select(columns)
    .from(elements)
    .where(and(eq(elements.orgId, orgId), eq(elements.cast, cast)))
  return found as StudioElement | undefined
}

/**
 * The organization's copy of a ready-made person, saved the first time one is
 * asked for. When its name is taken it gets a number.
 */
export async function castElement(
  orgId: string,
  createdBy: string,
  member: CastMember
): Promise<StudioElement> {
  const existing = await findCast(orgId, member.id)
  if (existing) return existing

  const picture = await readFile(
    join(process.cwd(), "public", castImage(member.id))
  )
  const upload = await storeUpload(orgId, new Uint8Array(picture), "image/jpeg")
  try {
    for (let number = 1; ; number++) {
      const name = number === 1 ? member.name : `${member.name}-${number}`
      try {
        return await createElement(orgId, createdBy, {
          type: "character",
          name,
          description: member.description,
          images: [upload],
          cast: member.id,
          voice: member.speech,
        })
      } catch (error) {
        // Two members can ask at once: the second gets what the first saved.
        const saved = await findCast(orgId, member.id)
        if (saved) return saved
        if (!(error instanceof NameTakenError) || number === 9) throw error
      }
    }
  } finally {
    await deleteObjects([upload])
  }
}

/** Saves an element anew; undefined when the organization has no such one. */
export async function updateElement(
  orgId: string,
  id: string,
  input: ElementInput
): Promise<StudioElement | undefined> {
  const mine = and(eq(elements.id, id), eq(elements.orgId, orgId))
  let copied: string[] = []
  let dropped: string[] = []

  try {
    const updated = await getDb().transaction(async (tx) => {
      // Locked, so two members saving at once cannot drop each other's files.
      const [current] = await tx
        .select({ images: elements.images })
        .from(elements)
        .where(mine)
        .for("update")
      if (!current) return undefined

      const added = input.images.filter((key) => !current.images.includes(key))
      copied = await keepImages({ id, orgId }, added)
      dropped = current.images.filter((key) => !input.images.includes(key))
      const images = input.images.map(
        (key) => copied[added.indexOf(key)] ?? key
      )

      const [saved] = await tx
        .update(elements)
        .set({ ...input, images, handle: handleOf(input.name) })
        .where(mine)
        .returning(columns)
      return saved
    })
    await deleteObjects(dropped)
    return updated
  } catch (error) {
    await deleteObjects(copied)
    throw explain(error, input.name)
  }
}

/** Deletes an element. What was made with it has its own copies and stays. */
export async function deleteElement(orgId: string, id: string) {
  const [deleted] = await getDb()
    .delete(elements)
    .where(and(eq(elements.id, id), eq(elements.orgId, orgId)))
    .returning({ images: elements.images })
  if (deleted) await deleteObjects(deleted.images)
}

/**
 * Puts the elements a prompt calls into its settings, read from the database
 * by name. `shown` is what the member saw it call: if one of those is gone or
 * has another name by now, nothing is generated, and charged, without it.
 */
export async function resolveElements(
  orgId: string,
  settings: GenerationSettings,
  shown: unknown
) {
  const { called } = settings.prompt.includes("@")
    ? readMentions(settings.prompt, await listElements(orgId))
    : { called: [] }

  const { settings: ready, problem } = callElements(settings, called)
  if (problem) throw new ElementError(problem)

  const expected: unknown[] = Array.isArray(shown) ? shown : []
  const missing = expected.some(
    (element) =>
      !called.some(({ id }) => id === (element as { id?: unknown } | null)?.id)
  )
  if (missing) {
    throw new ElementError(
      "Something this prompt calls was just renamed or deleted. Check the names and try again."
    )
  }
  return ready
}
