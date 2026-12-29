import { randomBytes } from "node:crypto"
import { and, desc, eq, gt, isNull } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"
import { requireMember } from "@/lib/server/session"
import { DEFAULT_SHARE_EXPIRY, expiryMs } from "@/lib/share-options"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function serialize(row: {
  id: string
  token: string
  expiresAt: Date
  createdAt: Date
}) {
  return {
    id: row.id,
    token: row.token,
    url: `/s/${row.token}`,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }
}

/** Active (non-revoked, non-expired) share links for one result in the org. */
export async function GET(request: Request) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const { searchParams } = new URL(request.url)
  const generationId = searchParams.get("generationId") ?? ""
  const output = Number(searchParams.get("output") ?? "0")
  if (
    !UUID_RE.test(generationId) ||
    !Number.isInteger(output) ||
    output < 0
  ) {
    return Response.json({ error: "Invalid result reference." }, { status: 400 })
  }

  const rows = await getDb()
    .select({
      id: schema.shareLinks.id,
      token: schema.shareLinks.token,
      expiresAt: schema.shareLinks.expiresAt,
      createdAt: schema.shareLinks.createdAt,
    })
    .from(schema.shareLinks)
    .where(
      and(
        eq(schema.shareLinks.orgId, member.orgId),
        eq(schema.shareLinks.generationId, generationId),
        eq(schema.shareLinks.output, output),
        isNull(schema.shareLinks.revokedAt),
        gt(schema.shareLinks.expiresAt, new Date())
      )
    )
    .orderBy(desc(schema.shareLinks.createdAt))

  return Response.json({ links: rows.map(serialize) })
}

/**
 * Creates a new expiring public share link for one completed image or video.
 * Making a file public takes more than being allowed to look at it.
 */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const body = (await request.json().catch(() => null)) as {
    generationId?: unknown
    output?: unknown
    expiry?: unknown
  } | null

  const generationId =
    typeof body?.generationId === "string" ? body.generationId : ""
  const output = typeof body?.output === "number" ? body.output : 0
  const ms = expiryMs(body?.expiry ?? DEFAULT_SHARE_EXPIRY)

  if (
    !UUID_RE.test(generationId) ||
    !Number.isInteger(output) ||
    output < 0 ||
    ms === null
  ) {
    return Response.json({ error: "Invalid share settings." }, { status: 400 })
  }

  const db = getDb()
  const [generation] = await db
    .select({
      id: schema.generations.id,
      outputs: schema.generations.outputs,
    })
    .from(schema.generations)
    .where(
      and(
        eq(schema.generations.id, generationId),
        eq(schema.generations.orgId, member.orgId),
        eq(schema.generations.status, "completed"),
        isNull(schema.generations.removedAt)
      )
    )
    .limit(1)

  const file = generation?.outputs[output]
  if (
    !file ||
    (!file.contentType.startsWith("image/") &&
      !file.contentType.startsWith("video/"))
  ) {
    return Response.json(
      { error: "Only completed images and videos can be shared." },
      { status: 404 }
    )
  }

  const token = randomBytes(24).toString("base64url")
  const expiresAt = new Date(Date.now() + ms)

  const [created] = await db
    .insert(schema.shareLinks)
    .values({
      token,
      orgId: member.orgId,
      generationId,
      output,
      createdBy: member.userId,
      expiresAt,
    })
    .returning({
      id: schema.shareLinks.id,
      token: schema.shareLinks.token,
      expiresAt: schema.shareLinks.expiresAt,
      createdAt: schema.shareLinks.createdAt,
    })

  return Response.json({ link: serialize(created) }, { status: 201 })
}
