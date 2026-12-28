"use client"

import { FolderPlusIcon } from "lucide-react"

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { moveJob, useFolders } from "@/lib/folder-store"
import type { Job } from "@/lib/generation"

/** The value of "No folder", which cannot be null in a radio group. */
const NONE = "none"

/** The folders a job can be put in, as the inside of a menu. */
export function FolderMenuItems({
  job,
  onNew,
}: {
  job: Job
  /** Asks for a new folder; its dialog has to live outside the menu. */
  onNew: () => void
}) {
  const folders = useFolders()

  return (
    <>
      <DropdownMenuRadioGroup
        value={job.folderId ?? NONE}
        onValueChange={(next) => void moveJob(job, next === NONE ? null : next)}
      >
        <DropdownMenuRadioItem value={NONE} closeOnClick>
          No folder
        </DropdownMenuRadioItem>
        {folders.map((folder) => (
          <DropdownMenuRadioItem key={folder.id} value={folder.id} closeOnClick>
            <span className="truncate">{folder.name}</span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onNew}>
          <FolderPlusIcon />
          New folder
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  )
}
