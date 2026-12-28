import type { Metadata } from "next"

import { OrganizationPlans } from "@/components/admin/organization-plans"
import { ScrollArea } from "@/components/ui/scroll-area"

export const metadata: Metadata = { title: "Organization plans" }

export default function OrganizationPlansPage() {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col items-center px-4 pt-7 pb-12">
        <div className="flex w-full max-w-240 flex-col gap-3.5">
          <div className="flex flex-col gap-1.5 pb-1.5">
            <h1 className="font-heading text-[26px]/7.5 font-bold tracking-[-0.01em] uppercase">
              Organization plans
            </h1>
            <p className="text-sm text-muted-foreground">
              A new plan adds its first month of credits at once, then more
              every month until you remove it
            </p>
          </div>
          <OrganizationPlans />
        </div>
      </div>
    </ScrollArea>
  )
}
