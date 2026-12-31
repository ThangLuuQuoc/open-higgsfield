"use client"

import { PiggyBankIcon } from "lucide-react"

import { Toggle } from "@/components/ui/toggle"
import { setSaving, useSaving } from "@/lib/saver"
import { cn } from "@/lib/utils"

/** Turns saver mode on and off, for every form at once. */
export function SaverSwitch({ className }: { className?: string }) {
  const saving = useSaving()
  return (
    <Toggle
      size="sm"
      pressed={saving}
      onPressedChange={setSaving}
      aria-label="Saver mode"
      title="The cheapest model for the job, at its smallest size. For drafts."
      className={cn(
        "h-8 shrink-0 gap-1.5 rounded-[9px] bg-secondary px-2.5 text-xs font-semibold aria-pressed:bg-primary/15 aria-pressed:text-primary",
        !saving && "text-muted-foreground",
        className
      )}
    >
      <PiggyBankIcon />
      {saving ? "Saver on" : "Saver off"}
    </Toggle>
  )
}

/** The switch on a line of its own in a rail, with what it does. */
export function SaverRow({ note }: { note: string }) {
  const saving = useSaving()
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <SaverSwitch />
      <p className="text-xs/4.5 text-muted-foreground">
        {saving ? note : "Cheapest model, draft quality."}
      </p>
    </div>
  )
}
