"use client"

import { useEffect, useRef, useState } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Job } from "@/lib/generation"
import { watchJobs, type JobChange } from "@/lib/jobs"
import type { Versions } from "@/lib/media"

function changed(jobs: Job[], change: JobChange) {
  if (change.type === "removed") {
    return jobs.filter((job) => job.id !== change.id)
  }
  return change.type === "patched"
    ? jobs.map((job) =>
        job.id === change.id ? { ...job, ...change.patch } : job
      )
    : jobs
}

/** Whether a file is one of these: the original, a result, or a copy of one. */
function holds({ original, versions }: Versions, file: string) {
  return (
    original === file ||
    versions.some(
      ({ outputs, settings }) =>
        outputs.some((output) => output.key === file) ||
        ("source" in settings && settings.source === file)
    )
  )
}

type Loaded = Versions & { orgId: string; file: string }

/**
 * Every version of one file, kept up to date as edits start, end or go.
 * Another version of the same file is there at once, without loading again.
 */
export function useVersions(file: string) {
  const { orgId } = useAuth()
  const [loaded, setLoaded] = useState<Loaded>()
  const [failedFile, setFailedFile] = useState<string>()
  /** Only the latest answer counts, so a slow one cannot undo a newer one. */
  const latest = useRef(0)

  useEffect(() => {
    if (!orgId) return

    async function load(orgId: string) {
      const request = ++latest.current
      try {
        const response = await fetch(
          `/api/edits?${new URLSearchParams({ file })}`
        )
        if (!response.ok) throw new Error(`Edits answered ${response.status}.`)
        const versions: Versions = await response.json()
        if (request !== latest.current) return
        setFailedFile(undefined)
        setLoaded({ ...versions, orgId, file })
      } catch (error) {
        console.error("Could not load the versions", error)
        if (request === latest.current) setFailedFile(file)
      }
    }

    void load(orgId)
    return watchJobs((change) => {
      if (change.type === "reload") return void load(orgId)
      setLoaded(
        (current) =>
          current && { ...current, versions: changed(current.versions, change) }
      )
    })
  }, [orgId, file])

  const current =
    loaded?.orgId === orgId &&
    (loaded?.file === file || (loaded && holds(loaded, file)))
      ? loaded
      : undefined
  return { ...current, failed: !current && failedFile === file }
}

/** The files the organization edited last, as the newest edit of each. */
export function useRecentEdits() {
  const { orgId } = useAuth()
  const [loaded, setLoaded] = useState<{ orgId: string; jobs: Job[] }>()

  useEffect(() => {
    if (!orgId) return
    let gone = false

    async function load(orgId: string) {
      const response = await fetch("/api/edits").catch(() => null)
      if (!response?.ok) return
      const { jobs }: { jobs: Job[] } = await response.json()
      if (!gone) setLoaded({ orgId, jobs })
    }

    void load(orgId)
    const stop = watchJobs((change) => {
      if (change.type === "reload") return void load(orgId)
      setLoaded(
        (current) =>
          current && { ...current, jobs: changed(current.jobs, change) }
      )
    })
    return () => {
      gone = true
      stop()
    }
  }, [orgId])

  return loaded?.orgId === orgId ? (loaded?.jobs ?? []) : []
}
