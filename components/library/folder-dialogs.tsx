"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { createFolder, deleteFolder, renameFolder } from "@/lib/folder-store"
import { FOLDER_NAME_MAX, type Folder } from "@/lib/media"

/** Runs one change of a folder at a time and keeps why it was refused. */
function useChange() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(change: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await change()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, run }
}

function NameForm({
  folder,
  onDone,
}: {
  folder?: Folder
  onDone: (folder: Folder) => void
}) {
  const id = useId()
  const [name, setName] = useState(folder?.name ?? "")
  const { busy, error, run } = useChange()

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void run(async () => {
          if (folder) {
            await renameFolder(folder.id, name)
            onDone({ ...folder, name })
          } else {
            onDone(await createFolder(name))
          }
        })
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>Name</Label>
        <Input
          id={id}
          value={name}
          maxLength={FOLDER_NAME_MAX}
          autoFocus
          aria-invalid={error ? true : undefined}
          onChange={(event) => setName(event.target.value)}
          className="h-10 px-3"
        />
        {error && (
          <p role="alert" className="text-xs/4.5 text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" disabled={busy || !name.trim()}>
        {busy && <Spinner data-icon="inline-start" />}
        {folder ? "Rename" : "Create folder"}
      </Button>
    </form>
  )
}

/** Names a new folder, or `folder` anew. */
export function FolderNameDialog({
  folder,
  open,
  onOpenChange,
  onDone,
}: {
  folder?: Folder
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone?: (folder: Folder) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {folder ? "Rename folder" : "New folder"}
          </DialogTitle>
          <DialogDescription>
            Everyone in your organization sees the same folders.
          </DialogDescription>
        </DialogHeader>
        <NameForm
          folder={folder}
          onDone={(done) => {
            onOpenChange(false)
            onDone?.(done)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export function DeleteFolderDialog({
  folder,
  open,
  onOpenChange,
  onDone,
}: {
  folder: Folder
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const { busy, error, run } = useChange()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Delete “{folder.name}”?
          </DialogTitle>
          <DialogDescription>
            Only the folder goes, for everyone in your organization. What is in
            it stays in the library.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-xs/4.5 text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
          >
            Keep it
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await deleteFolder(folder.id)
                onOpenChange(false)
                onDone()
              })
            }
          >
            {busy && <Spinner data-icon="inline-start" />}
            Delete folder
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
