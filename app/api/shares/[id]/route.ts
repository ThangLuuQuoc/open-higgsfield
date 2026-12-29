import { and, eq, isNull } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"
import { requireMember } from "@/lib/server/session"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Immediately revokes one share link owned by the member's organization. */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await context.params
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid link id." }, { status: 400 })
  }

  const updated = await getDb()
    .update(schema.shareLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(schema.shareLinks.id, id),
        eq(schema.shareLinks.orgId, member.orgId),
        isNull(schema.shareLinks.revokedAt)
      )
    )
    .returning({ id: schema.shareLinks.id })

  if (updated.length === 0) {
    return Response.json({ error: "Share link not found." }, { status: 404 })
  }

  return Response.json({ ok: true })
}
