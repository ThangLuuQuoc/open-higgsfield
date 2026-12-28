"use client"

import { FavoriteButton } from "@/components/studio/favorite-button"
import { JobMenu } from "@/components/studio/job-menu"
import type { Job } from "@/lib/generation"
import { cn } from "@/lib/utils"

/**
 * Hides part of a tile until the pointer or the keyboard is on it. The tile
 * is a `group`. A finger cannot hover, so there it always shows.
 */
export const revealClass =
  "opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"

/**
 * The menu and the heart in the corner of a finished result's tile. The heart
 * comes last: a mark stays in the corner while the rest is hidden.
 */
export function TileButtons({
  job,
  index = 0,
  className,
}: {
  job: Job
  index?: number
  className?: string
}) {
  return (
    <div className={cn("absolute top-2 right-2 flex gap-1.5", className)}>
      <JobMenu
        job={job}
        index={index}
        className={cn(
          "bg-background/60 aria-expanded:opacity-100",
          revealClass
        )}
      />
      <FavoriteButton
        job={job}
        index={index}
        className={cn(
          "bg-background/60",
          !job.favorites.includes(index) && revealClass
        )}
      />
    </div>
  )
}
