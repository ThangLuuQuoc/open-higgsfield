"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Job } from "@/lib/generation"
import { watchJobs } from "@/lib/jobs"
import type { LibraryPage, Media } from "@/lib/media"

export type LibraryView = {
  media: Media | null
  query: string
  folderId: string | null
  favorites: boolean
}

async function fetchPage(view: LibraryView, cursor?: string | null) {
  const params = new URLSearchParams()
  if (view.media) params.set("media", view.media)
  if (view.query) params.set("q", view.query)
  if (view.folderId) params.set("folder", view.folderId)
  if (view.favorites) params.set("favorites", "")
  if (cursor) params.set("cursor", cursor)

  const response = await fetch(`/api/library?${params}`)
  if (!response.ok) throw new Error(`The library answered ${response.status}.`)
  return (await response.json()) as LibraryPage
}

/** A newer first page put over what is loaded, which may go further back. */
function refreshed(current: LibraryPage, first: LibraryPage): LibraryPage {
  const oldest = first.jobs.at(-1)
  // The first page is everything there is.
  if (!first.nextCursor || !oldest) return first

  const fresh = new Set(first.jobs.map((job) => job.id))
  const older = current.jobs.filter(
    (job) => !fresh.has(job.id) && job.createdAt <= oldest.createdAt
  )
  return older.length > 0
    ? { jobs: [...first.jobs, ...older], nextCursor: current.nextCursor }
    : first
}

/**
 * The library as one view of it shows it: loaded a page at a time, and kept
 * up to date as generations start, end, change or go.
 */
export function useLibrary(view: LibraryView) {
  const { orgId } = useAuth()
  const { media, query, folderId, favorites } = view
  const key = JSON.stringify([orgId, media, query, folderId, favorites])
  const [loaded, setLoaded] = useState<LibraryPage & { key: string }>()
  const [failedKey, setFailedKey] = useState<string>()
  const [loadingMore, setLoadingMore] = useState(false)
  /** The view on screen; an answer for an earlier one is dropped. */
  const shown = useRef(key)

  const load = useCallback(
    () =>
      fetchPage({ media, query, folderId, favorites })
        .then((page) => {
          if (shown.current !== key) return
          setFailedKey(undefined)
          setLoaded((current) => ({
            key,
            ...(current?.key === key ? refreshed(current, page) : page),
          }))
        })
        .catch((error) => {
          console.error("Could not load the library", error)
          if (shown.current === key) setFailedKey(key)
        }),
    [key, media, query, folderId, favorites]
  )

  useEffect(() => {
    shown.current = key
    if (!orgId) return
    void load()

    return watchJobs((change) => {
      if (change.type === "reload") {
        void load()
        return
      }
      setLoaded(
        (current) =>
          current && {
            ...current,
            jobs:
              change.type === "removed"
                ? current.jobs.filter((job) => job.id !== change.id)
                : current.jobs.map((job) =>
                    job.id === change.id ? { ...job, ...change.patch } : job
                  ),
          }
      )
    })
  }, [key, orgId, load])

  const current = loaded?.key === key ? loaded : undefined

  async function loadMore() {
    if (!current?.nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await fetchPage(view, current.nextCursor)
      setLoaded((latest) => {
        if (latest?.key !== key) return latest
        const known = new Set(latest.jobs.map((job) => job.id))
        return {
          key,
          jobs: [
            ...latest.jobs,
            ...page.jobs.filter((job) => !known.has(job.id)),
          ],
          nextCursor: page.nextCursor,
        }
      })
    } catch (error) {
      // The button stays, to try again.
      console.error("Could not load more of the library", error)
    } finally {
      setLoadingMore(false)
    }
  }

  return {
    /** Undefined until the first answer for this view arrives. */
    jobs: current?.jobs as Job[] | undefined,
    failed: !current && failedKey === key,
    retry: load,
    hasMore: Boolean(current?.nextCursor),
    loadingMore,
    loadMore,
  }
}
