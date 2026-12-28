"use client"

import { HeartIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Job } from "@/lib/generation"
import { toggleFavorite } from "@/lib/jobs"
import { cn } from "@/lib/utils"

/** Marks one result as a favorite of the member's own. */
export function FavoriteButton({
  job,
  index,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick" | "children"> & {
  job: Job
  index: number
}) {
  const marked = job.favorites.includes(index)

  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label="Favorite"
      aria-pressed={marked}
      onClick={() => void toggleFavorite(job, index)}
      className={cn("rounded-md", className)}
      {...props}
    >
      <HeartIcon className={cn(marked && "fill-primary text-primary")} />
    </Button>
  )
}
