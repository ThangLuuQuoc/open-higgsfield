"use client"

import { useEffect, useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Job } from "@/lib/generation"
import { patchJob } from "@/lib/jobs"
import type { Folder } from "@/lib/media"

const EMPTY: Folder[] = []

let folders = EMPTY
const listeners = new Set<() => void>()
/** Only the latest load may write, so a slow one cannot undo a newer one. */
let latestLoad = 0
/** Whose folders these are. Many menus read them; only the first one asks. */
let loadedFor: string | null = null

function setFolders(next: Folder[]) {
  folders = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function refreshFolders() {
  const load = ++latestLoad
  try {
    const response = await fetch("/api/folders")
    if (!response.ok) return
    const result: { folders: Folder[] } = await response.json()
    if (load === latestLoad) setFolders(result.folders)
  } catch {
    // Offline or interrupted; the folders already shown stay as they are.
  }
}

/** The folders of the active organization's library, by name. */
export function useFolders() {
  const { orgId } = useAuth()

  useEffect(() => {
    if (orgId === loadedFor) return
    loadedFor = orgId
    latestLoad++
    setFolders(EMPTY)
    if (orgId) void refreshFolders()
  }, [orgId])

  return useSyncExternalStore(
    subscribe,
    () => folders,
    () => EMPTY
  )
}

/** Sends a change of a folder. Rejects with a readable message. */
async function send(path: string, method: string, body?: object) {
  const response = await fetch(path, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  }).catch(() => null)
  const result = await response?.json().catch(() => null)
  if (!response?.ok) {
    throw new Error(result?.error ?? "That did not work. Try again.")
  }
  void refreshFolders()
  return result
}

export async function createFolder(name: string): Promise<Folder> {
  const { folder } = await send("/api/folders", "POST", { name })
  return folder
}

export async function renameFolder(id: string, name: string) {
  await send(`/api/folders/${id}`, "PATCH", { name })
}

export async function deleteFolder(id: string) {
  await send(`/api/folders/${id}`, "DELETE")
}

/** Puts a job in a folder, or takes it out with null. */
export async function moveJob(job: Job, folderId: string | null) {
  if (folderId === job.folderId) return
  patchJob(job, { folderId })
  try {
    await send(`/api/generations/${job.id}`, "PATCH", { folderId })
  } catch {
    patchJob(job, { folderId: job.folderId })
  }
}
