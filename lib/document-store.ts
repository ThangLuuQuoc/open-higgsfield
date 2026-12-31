"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Job } from "@/lib/generation"
import { watchJobs } from "@/lib/jobs"

/** A change is saved once the member pauses for this long. */
const SAVE_DELAY_MS = 800

/** What just happened that the member may want to know, or take back. */
export type DocumentNotice = {
  text: string
  /** Puts it back as it was. */
  undo?: () => void
  /** Somebody else's version took the place of the member's. */
  replaced?: true
}

export type DocumentState<Document> =
  | { status: "loading" | "missing" | "failed" }
  | {
      status: "ready"
      document: Document
      /** Everything generated for it, newest first. */
      jobs: Job[]
      save: "saved" | "saving" | "failed"
      /** Shown until the next change. */
      notice: DocumentNotice | null
    }

/** The document on screen, and what is still to be saved of it. */
type Open<Document> = {
  id: string
  state: DocumentState<Document>
  dirty: boolean
  saving: boolean
  timer?: ReturnType<typeof setTimeout>
  /** Only the latest load may write, so a slow one cannot undo a newer one. */
  latestLoad: number
}

/** Sends a change of the list. Rejects with a readable message. */
async function send(path: string, method: string, body?: object) {
  const response = await fetch(path, {
    method,
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => null)
  const result = await response?.json().catch(() => null)
  if (!response?.ok) {
    throw new Error(result?.error ?? "That did not work. Try again.")
  }
  return result
}

/**
 * Something an organization works on together, such as a film: one that is
 * open on screen, which saves itself as it is changed, and the list of all.
 * `name` is what its API calls one of them, and `url` is where that is.
 */
export function createDocumentStore<
  Document extends { id: string; version: number },
  Tile,
>({ name, url }: { name: string; url: string }) {
  type State = DocumentState<Document>
  const LOADING: State = { status: "loading" }

  /** Outside React, so that a save outlives the screen it was made on. */
  let open: Open<Document> | null = null
  const listeners = new Set<() => void>()

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function update(target: Open<Document>, state: State) {
    target.state = state
    listeners.forEach((listener) => listener())
  }

  async function load(target: Open<Document>) {
    const load = ++target.latestLoad
    const response = await fetch(`${url}/${target.id}`).catch(() => null)
    const answer = response?.ok ? await response.json().catch(() => null) : null
    const document: Document | undefined = answer?.[name]
    if (load !== target.latestLoad) return

    const { state } = target
    if (response?.status === 404) return update(target, { status: "missing" })
    if (state.status !== "ready") {
      return update(
        target,
        document
          ? {
              status: "ready",
              document,
              jobs: answer.jobs,
              save: "saved",
              notice: null,
            }
          : { status: "failed" }
      )
    }
    // Offline or interrupted; what is already shown stays as it is.
    if (!document) return

    // A change on its way to the server is newer than what came from there.
    const keep =
      target.dirty ||
      target.saving ||
      document.version <= state.document.version
    update(target, {
      ...state,
      jobs: answer.jobs,
      document: keep ? state.document : document,
    })
  }

  /** Sends what has changed, one save at a time. */
  async function save(target: Open<Document>, leaving = false) {
    clearTimeout(target.timer)
    if (!target.dirty || target.saving || target.state.status !== "ready")
      return
    target.dirty = false
    target.saving = true
    update(target, { ...target.state, save: "saving" })

    const response = await fetch(`${url}/${target.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target.state.document),
      // Lets the request finish after the page is gone.
      keepalive: leaving,
    }).catch(() => null)
    const answer = await response?.json().catch(() => null)
    const document: Document | undefined = answer?.[name]
    target.saving = false

    const { state } = target
    if (state.status !== "ready") return
    if (response?.status === 404) return update(target, { status: "missing" })
    if (response?.status === 409 && document) {
      clearTimeout(target.timer)
      target.dirty = false
      return update(target, {
        ...state,
        document,
        save: "saved",
        notice: {
          text: `This ${name} was changed somewhere else at the same time. This is that version; your last change was not saved.`,
          replaced: true,
        },
      })
    }
    if (!response?.ok || !document) {
      // Kept, and sent again with the next change or on request.
      target.dirty = true
      return update(target, { ...state, save: "failed" })
    }

    const { version } = document
    update(target, {
      ...state,
      document: { ...state.document, version },
      save: target.dirty ? "saving" : "saved",
    })
    // Whatever was changed while this one was on its way.
    void save(target)
  }

  /** Sends a change that was not saved once more. */
  function retrySave() {
    if (open) void save(open)
  }

  /**
   * Saves what is on screen right away, for something that is made from what
   * the server has. False when that is not what the member was looking at.
   */
  function flush() {
    const target = open
    if (target?.state.status !== "ready") return Promise.resolve(false)
    const { notice } = target.state
    return new Promise<boolean>((resolve) => {
      const done = (saved: boolean) => {
        listeners.delete(check)
        resolve(saved)
      }
      const check = () => {
        const { state } = target
        if (state.status !== "ready" || state.save === "failed") done(false)
        else if (!target.dirty && !target.saving) {
          done(state.notice === notice || !state.notice?.replaced)
        }
      }
      listeners.add(check)
      void save(target)
      check()
    })
  }

  /**
   * One of them to work on, kept up to date as things are generated for it.
   * Changes go through `edit` and save themselves.
   */
  function useDocument(id: string): State {
    const { orgId } = useAuth()

    useEffect(() => {
      if (!orgId) return
      const target: Open<Document> = {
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

  /** Loads the one on screen again after it did not load. */
  function reload() {
    if (!open) return
    update(open, LOADING)
    void load(open)
  }

  /** Takes the notice away. */
  function dismissNotice() {
    if (open?.state.status !== "ready") return
    update(open, { ...open.state, notice: null })
  }

  /** What is on screen now, if it has loaded. */
  function current() {
    return open?.state.status === "ready" ? open.state.document : undefined
  }

  /** Changes what is on screen and saves it soon after. */
  function edit(
    change: (document: Document) => Partial<Document>,
    notice: DocumentNotice | null = null
  ) {
    if (open?.state.status !== "ready") return
    const target = open
    const { state } = open
    target.dirty = true
    update(target, {
      ...state,
      document: { ...state.document, ...change(state.document) },
      save: "saving",
      notice,
    })
    clearTimeout(target.timer)
    target.timer = setTimeout(() => void save(target), SAVE_DELAY_MS)
  }

  /** Starts an empty one and returns its id. */
  /** Starts a new one, empty or with what its API lets it start from. */
  async function create(start?: object): Promise<string> {
    return (await send(url, "POST", start))[name].id
  }

  async function remove(id: string) {
    await send(`${url}/${id}`, "DELETE")
    // What is still unsaved goes with it.
    if (open?.id === id) {
      clearTimeout(open.timer)
      open.dirty = false
    }
  }

  /** All of the organization's, loaded as the list is opened. */
  function useDocuments() {
    const { orgId } = useAuth()
    const [loaded, setLoaded] = useState<{ orgId: string; tiles: Tile[] }>()
    const [failedFor, setFailedFor] = useState<string>()

    const load = useCallback(
      () =>
        fetch(url)
          .then(async (response) => {
            if (!response.ok) throw new Error(`${name}s: ${response.status}.`)
            const tiles: Tile[] = (await response.json())[`${name}s`]
            setLoaded(orgId ? { orgId, tiles } : undefined)
            setFailedFor(undefined)
          })
          .catch((error) => {
            console.error(`Could not load the ${name}s`, error)
            setFailedFor(orgId ?? undefined)
          }),
      [orgId]
    )

    useEffect(() => {
      if (orgId) void load()
    }, [orgId, load])

    const tiles = loaded?.orgId === orgId ? loaded?.tiles : undefined
    return {
      /** Undefined until they have loaded. */
      tiles,
      failed: !tiles && orgId !== null && failedFor === orgId,
      retry: load,
    }
  }

  return {
    useDocument,
    useDocuments,
    current,
    edit,
    flush,
    retrySave,
    reload,
    dismissNotice,
    create,
    remove,
  }
}
