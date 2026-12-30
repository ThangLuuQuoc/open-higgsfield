"use client"

import { useEffect, useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import { handleOf, type StudioElement } from "@/lib/mentions"

/** Null until the organization's elements have loaded. */
let elements: StudioElement[] | null = null
const listeners = new Set<() => void>()
/** Only the latest load may write, so a slow one cannot undo a newer one. */
let latestLoad = 0
/** Whose elements these are. Every prompt reads them; only the first one asks. */
let loadedFor: string | null = null

function setElements(next: StudioElement[] | null) {
  elements = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function refreshElements() {
  const load = ++latestLoad
  try {
    const response = await fetch("/api/elements")
    if (!response.ok) return
    const result: { elements: StudioElement[] } = await response.json()
    if (load === latestLoad) setElements(result.elements)
  } catch {
    // Offline or interrupted; what is already shown stays as it is.
  }
}

/** The active organization's characters, places and products, by name. */
export function useElements() {
  const { orgId } = useAuth()

  useEffect(() => {
    if (orgId === loadedFor) return
    loadedFor = orgId
    latestLoad++
    setElements(null)
    if (orgId) void refreshElements()
  }, [orgId])

  return useSyncExternalStore(
    subscribe,
    () => elements,
    () => null
  )
}

/** Sends a change of an element. Rejects with a readable message. */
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
  return result
}

/** Shows a change at once; the next load brings what others changed. */
function put(changed: StudioElement[], id: string) {
  latestLoad++
  setElements(
    [
      ...(elements ?? []).filter((element) => element.id !== id),
      ...changed,
    ].sort((one, other) =>
      handleOf(one.name).localeCompare(handleOf(other.name))
    )
  )
}

/** Saves a new element, or `id` anew. */
export async function saveElement(
  input: Omit<StudioElement, "id">,
  id?: string
): Promise<StudioElement> {
  const { element } = await (id
    ? send(`/api/elements/${id}`, "PUT", input)
    : send("/api/elements", "POST", input))
  put([element], element.id)
  return element
}

/** The organization's copy of a ready-made person, saved if it has none yet. */
export async function callCast(id: string): Promise<StudioElement> {
  const { element } = await send("/api/cast", "POST", { id })
  put([element], element.id)
  return element
}

export async function deleteElement(id: string) {
  await send(`/api/elements/${id}`, "DELETE")
  put([], id)
}
