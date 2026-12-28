import { and, asc, count, eq, isNull, sql } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"
import { FOLDER_NAME_MAX, type Folder } from "@/lib/media"

const { folders, generations } = schema

/** The organization already has a folder of that name. */
export class FolderExistsError extends Error {}

/** The name out of a request body, or null when it will not do. */
export async function readFolderName(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  const name =
    typeof body === "object" && body !== null && "name" in body
      ? body.name
      : null
  if (typeof name !== "string") return null
  const trimmed = name.trim()
  return trimmed && trimmed.length <= FOLDER_NAME_MAX ? trimmed : null
}

/** Drizzle wraps what the driver throws; Postgres's code is on the cause. */
function unique(error: unknown): never {
  const cause = error instanceof Error ? (error.cause ?? error) : error
  if ((cause as { code?: string } | null)?.code === "23505") {
    throw new FolderExistsError()
  }
  throw error
}

/** The organization's folders by name, with how much is in each. */
export function listFolders(orgId: string): Promise<Folder[]> {
  return getDb()
    .select({
      id: folders.id,
      name: folders.name,
      count: count(generations.id),
    })
    .from(folders)
    .leftJoin(
      generations,
      and(eq(generations.folderId, folders.id), isNull(generations.removedAt))
    )
    .where(eq(folders.orgId, orgId))
    .groupBy(folders.id)
    .orderBy(asc(sql`lower(${folders.name})`))
}

export async function createFolder(
  orgId: string,
  createdBy: string,
  name: string
): Promise<Folder> {
  const [folder] = await getDb()
    .insert(folders)
    .values({ orgId, createdBy, name })
    .returning({ id: folders.id, name: folders.name })
    .catch(unique)
  return { ...folder, count: 0 }
}

/** Returns whether the organization has that folder. */
export async function renameFolder(orgId: string, id: string, name: string) {
  const renamed = await getDb()
    .update(folders)
    .set({ name })
    .where(and(eq(folders.id, id), eq(folders.orgId, orgId)))
    .returning({ id: folders.id })
    .catch(unique)
  return renamed.length > 0
}

/** Deletes a folder. What was in it stays in the library. */
export async function deleteFolder(orgId: string, id: string) {
  await getDb()
    .delete(folders)
    .where(and(eq(folders.id, id), eq(folders.orgId, orgId)))
}

/**
 * Puts one of the organization's generations in one of its folders, or takes
 * it out with null. Returns whether both exist.
 */
export async function moveToFolder(
  orgId: string,
  generationId: string,
  folderId: string | null
) {
  return getDb().transaction(async (tx) => {
    if (folderId) {
      // Locked, so the folder cannot be deleted before the move lands.
      const [folder] = await tx
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, folderId), eq(folders.orgId, orgId)))
        .for("key share")
      if (!folder) return false
    }
    const moved = await tx
      .update(generations)
      .set({ folderId })
      .where(
        and(
          eq(generations.id, generationId),
          eq(generations.orgId, orgId),
          isNull(generations.removedAt)
        )
      )
      .returning({ id: generations.id })
    return moved.length > 0
  })
}
