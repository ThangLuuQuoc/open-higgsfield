import { and, eq, gt, isNull } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"

/** 24 random bytes in base64url = 32 URL-safe characters. */
const TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/

export type PublicShare = {
  token: string
  mediaType: "image" | "video"
  contentType: string
  fileKey: string
  expiresAt: Date
}

/**
 * Resolves a public share token into safe display metadata + file key.
 * Returns null if the token is malformed, revoked, expired, or its generation
 * was deleted. Never exposes orgId, userId, the prompt, or
 * sibling outputs.
 */
export async function resolvePublicShare(
  token: string
): Promise<PublicShare | null> {
  if (!TOKEN_RE.test(token)) return null

  const db = getDb()
  const [row] = await db
    .select({
      token: schema.shareLinks.token,
      output: schema.shareLinks.output,
      expiresAt: schema.shareLinks.expiresAt,
      outputs: schema.generations.outputs,
    })
    .from(schema.shareLinks)
    .innerJoin(
      schema.generations,
      eq(schema.shareLinks.generationId, schema.generations.id)
    )
    .where(
      and(
        eq(schema.shareLinks.token, token),
        isNull(schema.shareLinks.revokedAt),
        gt(schema.shareLinks.expiresAt, new Date()),
        eq(schema.generations.status, "completed"),
        isNull(schema.generations.removedAt)
      )
    )
    .limit(1)

  if (!row) return null

  const file = row.outputs[row.output]
  if (!file) return null
  const isImage = file.contentType.startsWith("image/")
  const isVideo = file.contentType.startsWith("video/")
  if (!isImage && !isVideo) return null

  return {
    token: row.token,
    mediaType: isVideo ? "video" : "image",
    contentType: file.contentType,
    fileKey: file.key,
    expiresAt: row.expiresAt,
  }
}
