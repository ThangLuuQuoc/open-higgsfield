"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FilmIcon, PlusIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { formatTimestamp } from "@/components/studio/job-meta"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { FILMS_PATH, filmTitle, type FilmCard } from "@/lib/film"
import { createFilm, useFilms } from "@/lib/film-store"

function FilmTile({ film }: { film: FilmCard }) {
  const facts =
    film.shots === 0
      ? ["No shots yet"]
      : [
          `${film.shots} ${film.shots === 1 ? "shot" : "shots"}`,
          `${film.seconds}s`,
        ]

  return (
    <li>
      <Link
        href={`${FILMS_PATH}/${film.id}`}
        className="group relative flex h-57.5 flex-col justify-end gap-1 overflow-clip rounded-xl border bg-card p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {film.cover ? (
          // The first frame as a still.
          <video
            src={`${film.cover}#t=0.1`}
            preload="metadata"
            muted
            playsInline
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full bg-black object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <FilmIcon
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 size-8 -translate-1/2 text-faint"
          />
        )}
        <span className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-b from-transparent to-background/90" />
        <span className="relative truncate text-[13px]/4 font-semibold">
          {filmTitle(film)}
        </span>
        <span className="relative truncate text-[11px]/3.5 text-soft">
          {[...facts, formatTimestamp(film.updatedAt)].join(" · ")}
        </span>
      </Link>
    </li>
  )
}

/** The organization's films of several shots, and the way to a new one. */
export function Films() {
  const router = useRouter()
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()
  const { films, failed, retry } = useFilms()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    if (!orgId) return openSignIn()
    setCreating(true)
    setError(null)
    try {
      router.push(`${FILMS_PATH}/${await createFilm()}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setCreating(false)
    }
  }

  const newFilm = (
    <Button
      disabled={creating}
      onClick={() => void create()}
      className="font-semibold"
    >
      {creating ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <PlusIcon data-icon="inline-start" />
      )}
      New film
    </Button>
  )

  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="font-heading text-[26px]/7.5 font-bold tracking-[-0.01em] uppercase">
          Films
        </h1>
        {films && films.length > 0 && newFilm}
      </div>
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}

      {failed ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyTitle className="font-heading font-bold uppercase">
              Your films did not load
            </EmptyTitle>
            <EmptyDescription>
              Check your connection and try again.
            </EmptyDescription>
          </EmptyHeader>
          <Button variant="secondary" onClick={() => void retry()}>
            Try again
          </Button>
        </Empty>
      ) : (isLoaded && !orgId) || films?.length === 0 ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyTitle className="font-heading font-bold uppercase">
              From a script to a film
            </EmptyTitle>
            <EmptyDescription>
              Write the story, split it into shots, film each one with the same
              cast and camera, and join them into one video.
            </EmptyDescription>
          </EmptyHeader>
          {!isSignedIn ? (
            <Button onClick={openSignIn}>Sign in</Button>
          ) : (
            orgId && newFilm
          )}
        </Empty>
      ) : !films ? (
        <div className="flex flex-1 items-center justify-center py-20">
          <Spinner className="size-7 text-muted-foreground" />
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
          {films.map((film) => (
            <FilmTile key={film.id} film={film} />
          ))}
        </ul>
      )}
    </>
  )
}
