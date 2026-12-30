import { MontageError, createMontage, listMontages } from "@/lib/montages"
import { requireMember } from "@/lib/server/session"

/** The organization's montages, the last one worked on first. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ montages: await listMontages(member.orgId) })
}

/** Starts an empty montage every member of the organization can work on. */
export async function POST() {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  try {
    return Response.json({
      montage: await createMontage(member.orgId, member.userId),
    })
  } catch (error) {
    if (!(error instanceof MontageError)) throw error
    return Response.json({ error: error.message }, { status: 409 })
  }
}
