"use client"

import { useState } from "react"
import {
  AtSignIcon,
  DownloadIcon,
  EllipsisIcon,
  FolderIcon,
  ScalingIcon,
  Trash2Icon,
} from "lucide-react"

import { ElementDialog } from "@/components/elements/element-dialogs"
import { FolderNameDialog } from "@/components/library/folder-dialogs"
import { FolderMenuItems } from "@/components/studio/folder-menu"
import { UpscaleDialog } from "@/components/studio/upscale-dialog"
import {
  canBeElement,
  canUpscale,
  useJobActions,
  type JobAction,
} from "@/components/studio/use-job-actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { moveJob } from "@/lib/folder-store"
import type { Job } from "@/lib/generation"
import { removeJob } from "@/lib/jobs"
import { cn } from "@/lib/utils"

function ActionItem({ action }: { action: JobAction }) {
  return (
    <DropdownMenuItem onClick={action.run}>
      <action.icon />
      {action.label}
    </DropdownMenuItem>
  )
}

/** Everything that can be done with one result, behind a button on its tile. */
export function JobMenu({
  job,
  index = 0,
  className,
}: {
  job: Job
  index?: number
  className?: string
}) {
  const { uses, moreUses, recreate } = useJobActions(job, index)
  const [upscaling, setUpscaling] = useState(false)
  const [naming, setNaming] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const output = job.status === "completed" ? job.outputs[index] : undefined
  const enlargeable = canUpscale(job, index)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="secondary"
              size="icon"
              aria-label="More"
              className={cn("rounded-md", className)}
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {(uses.length > 0 || enlargeable || recreate) && (
            <>
              <DropdownMenuGroup>
                {[...uses, ...moreUses].map((action) => (
                  <ActionItem key={action.label} action={action} />
                ))}
                {enlargeable && (
                  <DropdownMenuItem onClick={() => setUpscaling(true)}>
                    <ScalingIcon />
                    Upscale
                  </DropdownMenuItem>
                )}
                {canBeElement(job, index) && (
                  <DropdownMenuItem onClick={() => setKeeping(true)}>
                    <AtSignIcon />
                    Save as element
                  </DropdownMenuItem>
                )}
                {recreate && <ActionItem action={recreate} />}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuGroup>
            {job.status !== "error" && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <FolderIcon />
                  Move to folder
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-w-60 min-w-44">
                  <FolderMenuItems job={job} onNew={() => setNaming(true)} />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            {output && (
              <DropdownMenuItem render={<a href={`${output.url}&download`} />}>
                <DownloadIcon />
                Download
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => void removeJob(job.settings.kind, job.id)}
            >
              <Trash2Icon />
              {job.outputs.length > 1
                ? `Remove all ${job.outputs.length}`
                : "Remove"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <UpscaleDialog
        job={job}
        index={index}
        open={upscaling}
        onOpenChange={setUpscaling}
      />
      <ElementDialog
        picture={output?.key}
        open={keeping}
        onOpenChange={setKeeping}
      />
      <FolderNameDialog
        open={naming}
        onOpenChange={setNaming}
        onDone={(folder) => void moveJob(job, folder.id)}
      />
    </>
  )
}
