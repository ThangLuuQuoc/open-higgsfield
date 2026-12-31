import { desc, eq, inArray, sql } from "drizzle-orm"

import { getDb } from "@/lib/db"
import { creditLedger, organizationPlans } from "@/lib/db/schema"
import { getPlan, type PlanId } from "@/lib/plans"

type Db = ReturnType<typeof getDb>
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0]

export class InsufficientCreditsError extends Error {
  constructor(
    public balance: number,
    public cost: number
  ) {
    super(
      `This needs ${cost} credits and your organization has ${balance}. Add credits to continue.`
    )
  }
}

export async function getBalance(orgId: string, db: Db | Tx = getDb()) {
  const [row] = await db
    .select({ balance: sql<number>`coalesce(sum(${creditLedger.amount}), 0)::int` })
    .from(creditLedger)
    .where(eq(creditLedger.orgId, orgId))
  return row.balance
}

/** The balances of several organizations; one with no entries is left out. */
export async function getBalances(orgIds: string[]) {
  const rows = await getDb()
    .select({
      orgId: creditLedger.orgId,
      balance: sql<number>`sum(${creditLedger.amount})::int`,
    })
    .from(creditLedger)
    .where(inArray(creditLedger.orgId, orgIds))
    .groupBy(creditLedger.orgId)
  return new Map(rows.map((row) => [row.orgId, row.balance]))
}

/** Makes changes to one organization's credits take turns until `tx` ends. */
function lockOrganization(tx: Tx, orgId: string) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtext(${orgId}))`)
}

/**
 * Charges the organization inside `tx`, or throws when it cannot afford it.
 * The lock makes concurrent charges for one organization take turns, so two
 * requests cannot both spend the same balance.
 */
export async function charge(
  tx: Tx,
  entry: {
    orgId: string
    userId: string
    generationId: string
    credits: number
    description: string
  }
) {
  if (entry.credits <= 0) return
  await lockOrganization(tx, entry.orgId)

  const balance = await getBalance(entry.orgId, tx)
  if (balance < entry.credits) {
    throw new InsufficientCreditsError(balance, entry.credits)
  }

  await tx.insert(creditLedger).values({
    orgId: entry.orgId,
    userId: entry.userId,
    type: "charge",
    amount: -entry.credits,
    description: entry.description,
    generationId: entry.generationId,
    key: `charge:${entry.generationId}`,
  })
}

/**
 * Charges for something whose price is known only once it is done, such as an
 * answer of the assistant, and returns what was taken: never more than there
 * is. Safe to call more than once with the same key.
 */
export async function chargeUsed(
  tx: Tx,
  entry: {
    orgId: string
    userId: string
    credits: number
    description: string
    key: string
  }
) {
  await lockOrganization(tx, entry.orgId)
  const balance = await getBalance(entry.orgId, tx)
  const credits = Math.min(entry.credits, Math.max(0, balance))
  if (credits <= 0) return 0

  const { orgId, userId, description, key } = entry
  const taken = await tx
    .insert(creditLedger)
    .values({ orgId, userId, type: "charge", amount: -credits, description, key })
    .onConflictDoNothing({ target: creditLedger.key })
    .returning({ id: creditLedger.id })
  return taken.length > 0 ? credits : 0
}

/**
 * Gives back what a generation was charged. Safe to call more than once: the
 * key lets only the first refund through.
 */
export async function refund(
  generation: { id: string; orgId: string; userId: string; credits: number },
  db: Db | Tx = getDb()
) {
  if (generation.credits <= 0) return

  await db
    .insert(creditLedger)
    .values({
      orgId: generation.orgId,
      userId: generation.userId,
      type: "refund",
      amount: generation.credits,
      description: "Refund for a failed generation",
      generationId: generation.id,
      key: `refund:${generation.id}`,
    })
    .onConflictDoNothing({ target: creditLedger.key })
}

/** How many months of a plan have started, counting the first. */
function monthsBegun(start: Date) {
  const now = new Date()
  const months =
    (now.getFullYear() - start.getFullYear()) * 12 +
    now.getMonth() -
    start.getMonth() -
    (now.getDate() < start.getDate() ? 1 : 0)
  return Math.max(0, months) + 1
}

/**
 * Adds the credits of every month of the organization's plan that has begun,
 * once. Each grant is recorded under a key made of the plan's start and the
 * month, so calling this on every page view grants each month exactly once.
 * Returns the plan, if there is one.
 */
export async function syncPlanCredits(orgId: string, db: Db | Tx = getDb()) {
  const [current] = await db
    .select()
    .from(organizationPlans)
    .where(eq(organizationPlans.orgId, orgId))
  const plan = current && getPlan(current.plan)
  if (!plan) return null

  const start = current.startedAt
  await db
    .insert(creditLedger)
    .values(
      Array.from({ length: monthsBegun(start) }, (_, month) => ({
        orgId,
        type: "grant" as const,
        amount: plan.credits,
        description: `${plan.name} plan credits`,
        key: `grant:${orgId}:${start.getTime()}:${month}`,
      }))
    )
    .onConflictDoNothing({ target: creditLedger.key })

  return plan
}

/**
 * Puts the organization on a plan, or takes it off with null. The first
 * month's credits arrive at once; what is left of earlier ones stays. Setting
 * the plan it already has changes nothing.
 */
export async function setPlan(
  orgId: string,
  plan: PlanId | null,
  assignedBy: string
) {
  await getDb().transaction(async (tx) => {
    await lockOrganization(tx, orgId)

    // Settles the plan it is leaving, whose last months nobody may have seen.
    const current = await syncPlanCredits(orgId, tx)
    if ((current?.id ?? null) === plan) return

    await tx.delete(organizationPlans).where(eq(organizationPlans.orgId, orgId))
    if (plan) {
      await tx.insert(organizationPlans).values({ orgId, plan, assignedBy })
      await syncPlanCredits(orgId, tx)
    }
  })
}

/** The organization's most recent ledger entries, newest first. */
export function listLedger(orgId: string, limit = 100) {
  return getDb()
    .select()
    .from(creditLedger)
    .where(eq(creditLedger.orgId, orgId))
    .orderBy(desc(creditLedger.createdAt))
    .limit(limit)
}
