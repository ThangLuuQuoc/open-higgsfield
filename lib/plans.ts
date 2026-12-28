/** The plans an organization can be on, and the credits each adds a month. */
export const PLANS = [
  { id: "studio", name: "Studio", credits: 5_000 },
  { id: "scale", name: "Scale", credits: 22_000 },
] as const

export type Plan = (typeof PLANS)[number]
export type PlanId = Plan["id"]

export function getPlan(id: unknown): Plan | undefined {
  return PLANS.find((plan) => plan.id === id)
}
