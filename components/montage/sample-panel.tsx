"use client"

import { useId, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ClapperboardIcon, FilmIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { FILMS_PATH } from "@/lib/film"
import { createFilm } from "@/lib/film-store"
import { fileUrl } from "@/lib/media"
import type { Montage } from "@/lib/montage"
import { addSample, removeSample } from "@/lib/montage-store"
import {
  SAMPLE_SECONDS,
  filmScript,
  getSamplePart,
  isWatched,
  sampleProblem,
  type Sample,
} from "@/lib/sample"
import { uploadFile } from "@/lib/upload"

/** Starts a film from the sample, for those without footage of their own. */
function FilmButton({ montage, sample }: { montage: Montage; sample: Sample }) {
  const router = useRouter()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { product, card } = montage

  async function start() {
    setStarting(true)
    setError(null)
    try {
      const script = filmScript(sample, {
        name: product?.name || card.name,
        about: product?.about ?? "",
      })
      router.push(`${FILMS_PATH}/${await createFilm({ script })}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setStarting(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3">
      <p
        role={error ? "alert" : undefined}
        className="min-w-0 flex-1 basis-52 text-xs/4.5 text-muted-foreground"
      >
        {error ??
          "No footage of your own? Start a film with these scenes, and call your products and people there with @."}
      </p>
      <Button
        variant="secondary"
        disabled={starting}
        onClick={() => void start()}
        className="font-semibold"
      >
        {starting ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ClapperboardIcon data-icon="inline-start" />
        )}
        Make it a film
      </Button>
    </div>
  )
}

/** Beat by beat, what the sample does and how it is filmed. */
function Beats({ sample }: { sample: Sample }) {
  return (
    <ol className="flex flex-col">
      {sample.beats.map(({ part, seconds, does, shot }, index) => (
        <li
          key={index}
          className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2 border-t py-2.5"
        >
          <span className="text-xs/5 text-faint tabular-nums">
            {seconds.toFixed(1)}s
          </span>
          <div className="flex flex-col items-start gap-1">
            <Badge variant="secondary" className="rounded-sm">
              {getSamplePart(part)!.name}
            </Badge>
            <p className="text-[13px]/4.75">{does}</p>
            <p className="text-xs/4.5 text-muted-foreground">{shot}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** An ad the member likes, whose rhythm the script is to follow. */
export function SamplePanel({
  montage,
  watch,
}: {
  montage: Montage
  /** The button that has it watched. */
  watch: ReactNode
}) {
  const id = useId()
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { sample } = montage

  async function add(file: File | undefined) {
    if (!file) return
    setAdding(true)
    setError(null)
    try {
      const { key, duration, previewUrl } = await uploadFile(
        file,
        sampleProblem
      )
      URL.revokeObjectURL(previewUrl)
      await addSample(key, duration!)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2.5">
        <h2 className="font-heading text-lg/5.5 font-bold uppercase">
          Sample ad
        </h2>
        <p className="text-[13px]/4 text-faint">Optional</p>
      </div>
      {!sample ? (
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-input p-3 transition-colors hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            id={id}
            type="file"
            accept="video/mp4,video/quicktime"
            disabled={adding}
            className="sr-only"
            onChange={({ target }) => {
              void add(target.files?.[0])
              target.value = ""
            }}
          />
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[9px] bg-raised text-soft">
            {adding ? (
              <Spinner />
            ) : (
              <FilmIcon aria-hidden="true" className="size-4.5" />
            )}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[13px]/4.75 font-semibold">
              {adding ? "Adding the video" : "Add an ad you like"}
            </span>
            <span className="text-xs/4.5 text-muted-foreground">
              Your script follows its rhythm. {SAMPLE_SECONDS.min} to{" "}
              {SAMPLE_SECONDS.max} seconds, MP4 or MOV.
            </span>
          </span>
        </label>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <div className="flex items-start gap-3">
            <video
              src={`${fileUrl(sample.file)}#t=0.1`}
              controls
              playsInline
              preload="metadata"
              aria-label="The sample ad"
              className="h-44 w-28 shrink-0 rounded-lg bg-black object-contain"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-[13px]/4.75 font-medium">
                {isWatched(sample)
                  ? sample.idea
                  : "Next, have it watched: how it opens, shows, convinces and closes."}
              </p>
              <p className="text-xs/4.5 text-muted-foreground">
                {Math.round(sample.seconds)}s. Only its rhythm is used, never
                its pictures, words, music or people.
              </p>
              {!isWatched(sample) && <div className="self-start">{watch}</div>}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remove the sample"
              onClick={removeSample}
            >
              <XIcon />
            </Button>
          </div>
          {isWatched(sample) && (
            <>
              <Beats sample={sample} />
              <FilmButton montage={montage} sample={sample} />
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
