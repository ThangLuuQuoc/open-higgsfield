"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Film, FilmCard, FilmLook, FilmShot } from "@/lib/film"
import type { Job } from "@/lib/generation"
import { watchJobs } from "@/lib/jobs"

const FILMS_URL = "/api/films"
/** A change is saved once the member pauses for this long. */
const SAVE_DELAY_MS = 800

// ------------------------------------------------------------- one film

/** What just happened that the member may want to know, or take back. */
export type FilmNotice = {
  text: string
  /** Puts it back as it was. */
  undo?: () => void
}

export type FilmState =
  | { status: "loading" | "missing" | "failed" }
  | {
      status: "ready"
      film: Film
      /** Everything generated for it, newest first. */
      jobs: Job[]
      save: "saved" | "saving" | "failed"
      /** Shown until the next change. */
      notice: FilmNotice | null
    }

/** The film on screen, and what is still to be saved of it. */
type OpenFilm = {
  id: string
  state: FilmState
  dirty: boolean
  saving: boolean
  timer?: ReturnType<typeof setTimeout>
  /** Only the latest load may write, so a slow one cannot undo a newer one. */
  latestLoad: number
}

const LOADING: FilmState = { status: "loading" }

/** Outside React, so that a save outlives the screen it was made on. */
let open: OpenFilm | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function update(target: OpenFilm, state: FilmState) {
  target.state = state
  listeners.forEach((listener) => listener())
}

async function load(target: OpenFilm) {
  const load = ++target.latestLoad
  const response = await fetch(`${FILMS_URL}/${target.id}`).catch(() => null)
  const loaded: { film: Film; jobs: Job[] } | null = response?.ok
    ? await response.json().catch(() => null)
    : null
  if (load !== target.latestLoad) return

  const { state } = target
  if (response?.status === 404) return update(target, { status: "missing" })
  if (state.status !== "ready") {
    return update(
      target,
      loaded
        ? { status: "ready", ...loaded, save: "saved", notice: null }
        : { status: "failed" }
    )
  }
  // Offline or interrupted; what is already shown stays as it is.
  if (!loaded) return

  // A change on its way to the server is newer than what came from there.
  const keep =
    target.dirty || target.saving || loaded.film.version <= state.film.version
  update(target, {
    ...state,
    jobs: loaded.jobs,
    film: keep ? state.film : loaded.film,
  })
}

/** Sends what has changed, one save at a time. */
async function save(target: OpenFilm, leaving = false) {
  clearTimeout(target.timer)
  if (!target.dirty || target.saving || target.state.status !== "ready") return
  target.dirty = false
  target.saving = true
  update(target, { ...target.state, save: "saving" })

  const response = await fetch(`${FILMS_URL}/${target.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(target.state.film),
    // Lets the request finish after the page is gone.
    keepalive: leaving,
  }).catch(() => null)
  const answer: { film?: Film } | null = await response
    ?.json()
    .catch(() => null)
  target.saving = false

  const { state } = target
  if (state.status !== "ready") return
  if (response?.status === 404) return update(target, { status: "missing" })
  if (response?.status === 409 && answer?.film) {
    clearTimeout(target.timer)
    target.dirty = false
    return update(target, {
      ...state,
      film: answer.film,
      save: "saved",
      notice: {
        text: "This film was changed somewhere else at the same time. This is that version; your last change was not saved.",
      },
    })
  }
  if (!response?.ok || !answer?.film) {
    // Kept, and sent again with the next change or on request.
    target.dirty = true
    return update(target, { ...state, save: "failed" })
  }

  const { version } = answer.film
  update(target, {
    ...state,
    film: { ...state.film, version },
    save: target.dirty ? "saving" : "saved",
  })
  // Whatever was changed while this one was on its way.
  void save(target)
}

/** Sends a change that was not saved once more. */
export function retrySave() {
  if (open) void save(open)
}

/**
 * One film to work on, kept up to date as what it is made of is generated.
 * Changes go through `editFilm` and save themselves.
 */
export function useFilm(id: string): FilmState {
  const { orgId } = useAuth()

  useEffect(() => {
    if (!orgId) return
    const target: OpenFilm = {
      id,
      state: LOADING,
      dirty: false,
      saving: false,
      latestLoad: 0,
    }
    open = target
    void load(target)

    const leave = () => void save(target, true)
    window.addEventListener("pagehide", leave)
    const unwatch = watchJobs((change) => {
      const { state } = target
      if (change.type === "reload") {
        void load(target)
      } else if (state.status === "ready") {
        update(target, {
          ...state,
          jobs:
            change.type === "removed"
              ? state.jobs.filter((job) => job.id !== change.id)
              : state.jobs.map((job) =>
                  job.id === change.id ? { ...job, ...change.patch } : job
                ),
        })
      }
    })

    return () => {
      unwatch()
      window.removeEventListener("pagehide", leave)
      void save(target)
      if (open === target) open = null
    }
  }, [id, orgId])

  return useSyncExternalStore(
    subscribe,
    () => (open?.id === id ? open.state : LOADING),
    () => LOADING
  )
}

/** Loads the film on screen again after it did not load. */
export function reloadFilm() {
  if (!open) return
  update(open, LOADING)
  void load(open)
}

/** Takes the notice away. */
export function dismissNotice() {
  if (open?.state.status !== "ready") return
  update(open, { ...open.state, notice: null })
}

/** Changes the film on screen and saves it soon after. */
export function editFilm(
  change: (film: Film) => Partial<Film>,
  notice: FilmNotice | null = null
) {
  if (open?.state.status !== "ready") return
  const target = open
  const { state } = open
  target.dirty = true
  update(target, {
    ...state,
    film: { ...state.film, ...change(state.film) },
    save: "saving",
    notice,
  })
  clearTimeout(target.timer)
  target.timer = setTimeout(() => void save(target), SAVE_DELAY_MS)
}

export function editLook(look: Partial<FilmLook>) {
  editFilm((film) => ({ look: { ...film.look, ...look } }))
}

export function editShot(id: string, change: Partial<FilmShot>) {
  editFilm((film) => ({
    shots: film.shots.map((shot) =>
      shot.id === id ? { ...shot, ...change } : shot
    ),
  }))
}

/** Swaps a shot with the one before it (-1) or after it (1). */
export function moveShot(id: string, by: -1 | 1) {
  editFilm(({ shots }) => {
    const from = shots.findIndex((shot) => shot.id === id)
    const moved = [...shots]
    const [shot] = moved.splice(from, 1)
    moved.splice(from + by, 0, shot)
    return { shots: moved }
  })
}

export function removeShot(id: string) {
  if (open?.state.status !== "ready") return
  const { shots } = open.state.film
  const index = shots.findIndex((shot) => shot.id === id)
  if (index < 0) return

  editFilm(() => ({ shots: shots.toSpliced(index, 1) }), {
    text: `Shot ${index + 1} was removed.`,
    undo: () =>
      editFilm((film) => ({
        shots: film.shots.toSpliced(index, 0, shots[index]),
      })),
  })
}

// ------------------------------------------------------------ all films

/** Sends a change of the list of films. Rejects with a readable message. */
async function send(path: string, method: string) {
  const response = await fetch(path, { method }).catch(() => null)
  const result = await response?.json().catch(() => null)
  if (!response?.ok) {
    throw new Error(result?.error ?? "That did not work. Try again.")
  }
  return result
}

/** Starts an empty film and returns its id. */
export async function createFilm(): Promise<string> {
  const { film } = await send(FILMS_URL, "POST")
  return film.id
}

export async function deleteFilm(id: string) {
  await send(`${FILMS_URL}/${id}`, "DELETE")
  // What is still unsaved goes with it.
  if (open?.id === id) {
    clearTimeout(open.timer)
    open.dirty = false
  }
}

/** The organization's films, loaded as the list is opened. */
export function useFilms() {
  const { orgId } = useAuth()
  const [loaded, setLoaded] = useState<{ orgId: string; films: FilmCard[] }>()
  const [failedFor, setFailedFor] = useState<string>()

  const load = useCallback(
    () =>
      fetch(FILMS_URL)
        .then(async (response) => {
          if (!response.ok) throw new Error(`Films: ${response.status}.`)
          const { films }: { films: FilmCard[] } = await response.json()
          setLoaded(orgId ? { orgId, films } : undefined)
          setFailedFor(undefined)
        })
        .catch((error) => {
          console.error("Could not load the films", error)
          setFailedFor(orgId ?? undefined)
        }),
    [orgId]
  )

  useEffect(() => {
    if (orgId) void load()
  }, [orgId, load])

  const films = loaded?.orgId === orgId ? loaded?.films : undefined
  return {
    /** Undefined until they have loaded. */
    films,
    failed: !films && orgId !== null && failedFor === orgId,
    retry: load,
  }
}
