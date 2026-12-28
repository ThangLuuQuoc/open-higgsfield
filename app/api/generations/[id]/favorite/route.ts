import { and, eq } from "drizzle-orm"

import { getDb, isUuid, schema } from "@/lib/db"
import { requireMember } from "@/lib/server/session"

/** Finds the result `?i=` names, if it is the member's organization's. */
async function findResult(
  request: Request,
  params: RouteContext<"/api/generations/[id]/favorite">["params"]
) {
  // Marks are the member's own, so whoever may look may also mark.
  const member = await requireMember("generation:read")
  if (member.error) return member

  const { id } = await params
  const output = Number(new URL(request.url).searchParams.get("i") ?? 0)
  const [generation] = isUuid(id)
    ? await getDb()
        .select({ outputs: schema.generations.outputs })
        .from(schema.generations)
        .where(
          and(
            eq(schema.generations.id, id),
            eq(schema.generations.orgId, member.orgId)
          )
        )
    : []

  if (!generation?.outputs[output]) {
    return {
      error: Response.json({ error: "That result is gone." }, { status: 404 }),
    }
  }
  return {
    error: undefined,
    mark: { userId: member.userId, generationId: id, output },
  }
}

/** Marks a result as one of the member's favorites. */
export async function PUT(
  request: Request,
  { params }: RouteContext<"/api/generations/[id]/favorite">
) {
  const found = await findResult(request, params)
  if (found.error) return found.error

  await getDb()
    .insert(schema.favorites)
    .values(found.mark)
    .onConflictDoNothing()
  return new Response(null, { status: 204 })
}

/** Takes the mark off again. */
export async function DELETE(
  request: Request,
  { params }: RouteContext<"/api/generations/[id]/favorite">
) {
  const found = await findResult(request, params)
  if (found.error) return found.error

  const { userId, generationId, output } = found.mark
  await getDb()
    .delete(schema.favorites)
    .where(
      and(
        eq(schema.favorites.userId, userId),
        eq(schema.favorites.generationId, generationId),
        eq(schema.favorites.output, output)
      )
    )
  return new Response(null, { status: 204 })
}
