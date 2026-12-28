"use client"

import { useEffect, useState } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { PLANS, type PlanId } from "@/lib/plans"
import { cn } from "@/lib/utils"

/** The plans, with the one the visitor's organization is on marked. */
export function PlanCards() {
  const { orgId } = useAuth()
  const [current, setCurrent] = useState<{
    orgId: string
    plan: PlanId | null
  } | null>(null)

  useEffect(() => {
    if (!orgId) return
    let latest = true
    void fetch("/api/credits")
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (latest) setCurrent({ orgId, plan: result?.plan?.id ?? null })
      })
      .catch(() => {})
    return () => {
      latest = false
    }
  }, [orgId])

  return (
    <ul className="grid w-full gap-3.5 sm:grid-cols-2">
      {PLANS.map((plan) => {
        const active = current?.orgId === orgId && current?.plan === plan.id
        return (
          <li
            key={plan.id}
            className={cn(
              "flex flex-col gap-3 rounded-[16px] border bg-card p-6",
              active && "border-primary"
            )}
          >
            <div className="flex h-6 items-center justify-between">
              <h2 className="font-heading text-lg font-bold uppercase">
                {plan.name}
              </h2>
              {active && <Badge>Current plan</Badge>}
            </div>
            <p className="flex items-baseline gap-2">
              <span className="font-heading text-[34px]/9 font-bold">
                {plan.credits.toLocaleString()}
              </span>
              <span className="text-[13px] text-muted-foreground">
                credits a month
              </span>
            </p>
          </li>
        )
      })}
    </ul>
  )
}
