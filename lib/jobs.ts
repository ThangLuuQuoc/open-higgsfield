"use client"

import { useEffect, useSyncExternalStore } from "react"
import * as Sentry from "@sentry/nextjs"

import { useAuth } from "@/components/auth/auth-provider"
import { refreshCredits } from "@/lib/credits-store"
import { finishDraft } from "@/lib/draft"
import { refreshElements } from "@/lib/element-store"
import type { PlanLink } from "@/lib/assistant"
import type { FilmRequest } from "@/lib/film"
import type { GenerationKind, GenerationSettings, Job } from "@/lib/generation"

export type { Job }

const EMPTY: Job[] = []

const jobs = new Map<GenerationKind, Job[]>()
const listeners = new Set<() => void>()

/** What happened to a job, for screens that keep a list of their own. */
export type JobChange =
  /** One started or ended: what the server has is newer. */
  | { type: "reload" }
  | { type: "removed"; id: string }
  | { type: "patched"; id: string; patch: Partial<Job> }

const watchers = new Set<(change: JobChange) => void>()

/** Follows every job of every kind. Returns how to stop. */
export function watchJobs(watcher: (change: JobChange) => void) {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

function announce(change: JobChange) {
  watchers.forEach((watcher) => watcher(change))
}

/** Only the latest load of a kind may write, so a slow one cannot undo a newer one. */
const latestLoad = new Map<GenerationKind, number>()

function setJobs(kind: GenerationKind, next: Job[]) {
  jobs.set(kind, next)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function bump(kind: GenerationKind) {
  const load = (latestLoad.get(kind) ?? 0) + 1
  latestLoad.set(kind, load)
  return load
}

/** Reloads the organization's generations of one kind from the server. */
export async function refreshJobs(kind: GenerationKind) {
  const load = bump(kind)
  try {
    const response = await fetch(`/api/generations?kind=${kind}`)
    if (!response.ok) return
    const result: { jobs: Job[] } = await response.json()
    if (load === latestLoad.get(kind)) setJobs(kind, result.jobs)
  } catch {
    // Offline or interrupted; the jobs already shown stay as they are.
  }
}

/** Called when a run ends: its result, and any refund, are now on the server. */
export function settleJobs(kind: GenerationKind) {
  void refreshJobs(kind)
  void refreshCredits()
  announce({ type: "reload" })
}

/** Changes a job wherever it is shown, without asking the server again. */
export function patchJob(job: Job, patch: Partial<Job>) {
  const kind = job.settings.kind
  const shown = jobs.get(kind)
  if (shown) {
    setJobs(
      kind,
      shown.map((candidate) =>
        candidate.id === job.id ? { ...candidate, ...patch } : candidate
      )
    )
  }
  announce({ type: "patched", id: job.id, patch })
}

/** Marks one of a job's results as a favorite, or takes the mark off. */
export async function toggleFavorite(job: Job, index: number) {
  const marked = job.favorites.includes(index)
  patchJob(job, {
    favorites: marked
      ? job.favorites.filter((candidate) => candidate !== index)
      : [...job.favorites, index],
  })

  const response = await fetch(`/api/generations/${job.id}/favorite?i=${index}`, {
    method: marked ? "DELETE" : "PUT",
  }).catch(() => null)
  if (!response?.ok) patchJob(job, { favorites: job.favorites })
}

/** The active organization's generations of one kind, newest first. */
export function useJobs(kind: GenerationKind) {
  const { orgId } = useAuth()

  useEffect(() => {
    if (orgId) {
      void refreshJobs(kind)
    } else {
      bump(kind)
      setJobs(kind, EMPTY)
    }
  }, [orgId, kind])

  return useSyncExternalStore(
    subscribe,
    () => jobs.get(kind) ?? EMPTY,
    () => EMPTY
  )
}

export class StartError extends Error {
  constructor(
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

/** Typing this as the prompt logs a demo warning to Sentry. */
const DEMO_PROMPT = "sentry demo"

/**
 * Starts a generation, for a film, a montage or a plan if given, and returns its job.
 * Rejects with a readable message if it cannot start.
 */
export async function startJob(
  settings: GenerationSettings,
  {
    film,
    montage,
    plan,
  }: { film?: FilmRequest; montage?: { id: string }; plan?: PlanLink } = {}
) {
  if ("prompt" in settings && settings.prompt.trim().toLowerCase() === DEMO_PROMPT) {
    Sentry.logger.warn("Demo prompt submitted from the Generate button", {
      kind: settings.kind,
    })
  }

  const response = await fetch("/api/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...settings, film, montage, plan }),
  })
  const result: { job?: Job; error?: string; code?: string } = await response
    .json()
    .catch(() => ({}))

  if (!response.ok || !result.job) {
    // Something the prompt calls has changed; show the prompt what is there now.
    if (result.code === "elements") void refreshElements()
    throw new StartError(
      result.error ?? "Could not start the generation.",
      result.code
    )
  }

  bump(settings.kind)
  setJobs(settings.kind, [result.job, ...(jobs.get(settings.kind) ?? EMPTY)])
  void refreshCredits()
  // A film and a plan have forms of their own; what waits in the studio's stays.
  if (!film && !plan) finishDraft(settings.kind)
  announce({ type: "reload" })
  return result.job
}

/**
 * Deletes a generation and its files. A pending one is hidden instead: a run
 * that has started still finishes, and one that has not is refunded.
 */
export async function removeJob(kind: GenerationKind, id: string) {
  bump(kind)
  setJobs(
    kind,
    (jobs.get(kind) ?? EMPTY).filter((job) => job.id !== id)
  )
  announce({ type: "removed", id })

  const response = await fetch(`/api/generations/${id}`, {
    method: "DELETE",
  }).catch(() => null)
  // Put it back if the server still has it.
  if (!response?.ok) {
    void refreshJobs(kind)
    announce({ type: "reload" })
  }
}
