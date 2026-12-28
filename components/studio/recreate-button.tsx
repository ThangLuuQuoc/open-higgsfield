"use client"

import { useJobActions } from "@/components/studio/use-job-actions"
import { Button } from "@/components/ui/button"
import type { Job } from "@/lib/generation"
import { cn } from "@/lib/utils"

/** Opens the form a job was made with, filled the way it was. */
export function RecreateButton({
  job,
  className,
}: {
  job: Job
  className?: string
}) {
  const { recreate } = useJobActions(job)
  if (!recreate) return null

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={recreate.run}
      className={cn("rounded-md text-xs font-semibold", className)}
    >
      <recreate.icon data-icon="inline-start" />
      {recreate.label}
    </Button>
  )
}
