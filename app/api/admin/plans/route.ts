import { cookies } from "next/headers"
import { inArray } from "drizzle-orm"

import { AUTH_APP_KEY, AUTH_URL } from "@/lib/auth/config"
import { getBalances, setPlan } from "@/lib/credits"
import { getDb, schema } from "@/lib/db"
import { getPlan } from "@/lib/plans"
import { requireSuperAdmin, sessionCookie } from "@/lib/server/session"

const PAGE_SIZE = 50

type Tenants = {
  data: {
    organization: { id: string; name: string }
    ownerOrganizationUser: { email: string }
  }[]
  totalPages: number
}

/** The platform's list of this app's organizations, as the admin sees it. */
async function listTenants(search: string, page: number): Promise<Tenants> {
  const query = new URLSearchParams({
    appKey: AUTH_APP_KEY,
    sortField: "createdAt",
    sortOrder: "desc",
    page: String(page),
    limit: String(PAGE_SIZE),
    ...(search ? { search } : {}),
  })
  const response = await fetch(
    `${AUTH_URL}/api/auth/organization/get-super-admin-tenant-table-data?${query}`,
    { headers: { cookie: sessionCookie(await cookies()) }, cache: "no-store" }
  )
  if (!response.ok) {
    throw new Error(`The auth platform answered ${response.status}.`)
  }
  return response.json()
}

/** One page of organizations with their plan and balance; `?search=&page=`. */
export async function GET(request: Request) {
  const admin = await requireSuperAdmin()
  if (admin.error) return admin.error

  const params = new URL(request.url).searchParams
  const page = Math.max(1, Math.trunc(Number(params.get("page"))) || 1)

  let tenants
  try {
    tenants = await listTenants(params.get("search")?.trim() ?? "", page)
  } catch (error) {
    console.error("Could not list organizations", error)
    return Response.json(
      { error: "The organizations could not be loaded." },
      { status: 502 }
    )
  }

  const ids = tenants.data.map(({ organization }) => organization.id)
  const [plans, balances] = await Promise.all([
    getDb()
      .select()
      .from(schema.organizationPlans)
      .where(inArray(schema.organizationPlans.orgId, ids)),
    getBalances(ids),
  ])
  const planOf = new Map(plans.map((row) => [row.orgId, row.plan]))

  return Response.json({
    totalPages: tenants.totalPages,
    organizations: tenants.data.map(({ organization, ownerOrganizationUser }) => ({
      id: organization.id,
      name: organization.name,
      owner: ownerOrganizationUser.email,
      plan: planOf.get(organization.id) ?? null,
      balance: balances.get(organization.id) ?? 0,
    })),
  })
}

/** Puts one organization on a plan, or takes it off with `plan: null`. */
export async function PUT(request: Request) {
  const admin = await requireSuperAdmin()
  if (admin.error) return admin.error

  const body = await request.json().catch(() => null)
  const plan = body?.plan === null ? null : getPlan(body?.plan)?.id
  if (typeof body?.orgId !== "string" || !body.orgId || plan === undefined) {
    return Response.json({ error: "Invalid plan." }, { status: 400 })
  }

  await setPlan(body.orgId, plan, admin.userId)
  const balance = (await getBalances([body.orgId])).get(body.orgId) ?? 0
  return Response.json({ plan, balance })
}
