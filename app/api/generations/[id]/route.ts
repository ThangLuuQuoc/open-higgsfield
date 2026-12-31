import { and, eq, ne } from "drizzle-orm"

import { getDb, isUuid, schema } from "@/lib/db"
import { moveToFolder } from "@/lib/folders"
import { deleteFiles } from "@/lib/generations"
import { requireMember } from "@/lib/server/session"

/** Puts a generation in a folder of the library: `{ folderId }`, null for none. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/generations/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  const body = await request.json().catch(() => null)
  const folderId: unknown = body?.folderId
  if (
    folderId !== null &&
    !(typeof folderId === "string" && isUuid(folderId))
  ) {
    return Response.json({ error: "Invalid folder." }, { status: 400 })
  }

  if (!isUuid(id) || !(await moveToFolder(member.orgId, id, folderId))) {
    return Response.json(
      { error: "That folder or result is gone." },
      { status: 404 }
    )
  }
  return new Response(null, { status: 204 })
}

/**
 * Removes one of the organization's generations and its stored files. One
 * that is still pending is only hidden: its run may be queued or working, and
 * the row is what lets a run that fails or never starts be refunded. The task
 * drops the row, and any result, when the run ends.
 */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/generations/[id]">
) {
  const member = await requireMember("generation:delete")
  if (member.error) return member.error

  const { id } = await params
  const db = getDb()
  const mine = and(
    eq(schema.generations.id, id),
    eq(schema.generations.orgId, member.orgId)
  )

  try {
    const hidden = await db
      .update(schema.generations)
      .set({
        removedAt: new Date(),
        // So that this part of the plan can be made again.
        planItemId: null,
      })
      .where(and(mine, eq(schema.generations.status, "pending")))
      .returning({ id: schema.generations.id })

    if (hidden.length === 0) {
      const [removed] = await db
        .delete(schema.generations)
        .where(and(mine, ne(schema.generations.status, "pending")))
        .returning()
      if (removed) await deleteFiles(removed)
    }
  } catch {
    // An id that is not a uuid matches nothing.
  }

  return new Response(null, { status: 204 })
}
