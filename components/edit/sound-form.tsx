"use client"

import { useEffect, useRef, useState } from "react"
import { PlusIcon, RepeatIcon, XIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Measured } from "@/components/edit/retouch-form"
import { LibraryPicker } from "@/components/library/library-picker"
import { GenerateButton } from "@/components/studio/generate-button"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Toggle } from "@/components/ui/toggle"
import { useDraft, type DraftSettings } from "@/lib/draft"
import { creditCost, type Job, type SoundtrackSettings } from "@/lib/generation"
import { fileUrl } from "@/lib/media"
import { SOUND_MAX_TRACKS, type SoundTrack } from "@/lib/retouch"
import { previewSound, trackOf, type PreviewTrack } from "@/lib/soundtrack"

type SoundFormProps = {
  file: string
  picture: Measured | undefined
  /** The video on screen, which the sounds play along with. */
  video: HTMLVideoElement | null
  onStarted: (job: Job) => void
}

function LabelledSlider({
  label,
  value,
  shown,
  ...props
}: {
  label: string
  value: number
  shown: string
  max: number
  step: number
  onValueChange: (value: number) => void
}) {
  const { onValueChange, ...slider } = props
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
      <Slider
        value={[value]}
        aria-label={label}
        onValueChange={(next) =>
          onValueChange(Array.isArray(next) ? next[0] : next)
        }
        {...slider}
      />
      <span className="w-9 shrink-0 text-right tabular-nums">{shown}</span>
    </div>
  )
}

export function SoundForm(props: SoundFormProps) {
  const draft = useDraft("soundtrack")
  return <Form key={draft.id} draft={draft.settings} {...props} />
}

/** Only for the preview; the server is sent the plain track. */
function toSend({ file, name, volume, start, loop }: PreviewTrack): SoundTrack {
  return { file, name, volume, start, loop }
}

function Form({
  file,
  picture,
  video,
  onStarted,
  draft,
}: SoundFormProps & { draft: DraftSettings<"soundtrack"> }) {
  const { isSignedIn, openSignIn } = useAuth()
  const [volume, setVolume] = useState(draft.volume ?? 100)
  const [tracks, setTracks] = useState<PreviewTrack[]>(() =>
    (draft.tracks ?? []).map((track, id) => ({
      ...track,
      id,
      url: fileUrl(track.file),
    }))
  )
  const [picking, setPicking] = useState(false)
  const length = picture?.duration ?? 0

  const preview = useRef<ReturnType<typeof previewSound> | null>(null)
  useEffect(() => {
    if (!video) return
    const player = previewSound(video)
    preview.current = player
    return () => {
      player.stop()
      preview.current = null
    }
  }, [video])
  useEffect(() => {
    preview.current?.update(volume, tracks)
  }, [video, volume, tracks])

  function add(track: SoundTrack) {
    setTracks((current) => [
      ...current,
      {
        ...track,
        id: Math.max(-1, ...current.map(({ id }) => id)) + 1,
        url: fileUrl(track.file),
      },
    ])
  }

  const change = (id: number, patch: Partial<SoundTrack>) =>
    setTracks((current) =>
      current.map((track) => (track.id === id ? { ...track, ...patch } : track))
    )

  const settings: SoundtrackSettings = {
    kind: "soundtrack",
    prompt: "",
    source: file,
    volume,
    tracks: tracks.map(toSend),
  }
  const late =
    tracks.length > 0 && tracks.every((track) => track.start >= length)

  return (
    <>
      <section className="flex shrink-0 flex-col gap-2.5 rounded-xl border bg-card p-3">
        <h2 className="text-xs/4 font-semibold">The video’s own sound</h2>
        <LabelledSlider
          label="Volume"
          value={volume}
          shown={`${volume}%`}
          max={100}
          step={1}
          onValueChange={setVolume}
        />
      </section>

      {tracks.length > 0 && (
        <ul aria-label="Sounds" className="flex shrink-0 flex-col gap-2.5">
          {tracks.map((track) => (
            <li
              key={track.id}
              className="flex flex-col gap-2.5 rounded-xl border bg-card p-3"
            >
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-xs/4 font-semibold">
                  {track.name}
                </p>
                <Toggle
                  size="sm"
                  pressed={track.loop}
                  onPressedChange={(loop) => change(track.id, { loop })}
                  aria-label={`Repeat ${track.name}`}
                  className="h-6 min-w-6 px-1.5 text-muted-foreground aria-pressed:text-primary"
                >
                  <RepeatIcon />
                </Toggle>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${track.name}`}
                  onClick={() =>
                    setTracks(tracks.filter((candidate) => candidate !== track))
                  }
                >
                  <XIcon />
                </Button>
              </div>
              <LabelledSlider
                label="Volume"
                value={track.volume}
                shown={`${track.volume}%`}
                max={100}
                step={1}
                onValueChange={(volume) => change(track.id, { volume })}
              />
              <LabelledSlider
                label="Starts at"
                value={Math.min(track.start, length)}
                shown={`${track.start.toFixed(1)}s`}
                max={Math.max(0.1, Math.floor(length * 10) / 10)}
                step={0.1}
                onValueChange={(start) => change(track.id, { start })}
              />
            </li>
          ))}
        </ul>
      )}

      {tracks.length < SOUND_MAX_TRACKS && (
        <Button
          variant="secondary"
          onClick={() => (isSignedIn ? setPicking(true) : openSignIn())}
          className="h-11 shrink-0 rounded-[12px] font-semibold"
        >
          <PlusIcon data-icon="inline-start" />
          Add music, an effect or a voice
        </Button>
      )}
      <p className="shrink-0 text-xs/4.5 text-muted-foreground">
        {tracks.length > 0
          ? "Play the video to hear them together."
          : "They come from your library. Make new ones under Audio."}
      </p>
      <LibraryPicker
        media={["audio"]}
        open={picking}
        onOpenChange={setPicking}
        onPick={(job) => add(trackOf(job))}
      />

      {late && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          Every sound begins after the video ends.
        </p>
      )}
      <GenerateButton
        settings={picture && tracks.length > 0 && !late ? settings : null}
        estimate={creditCost(settings)}
        label="Add the sound"
        onStarted={(job) => {
          // The new version has all of this in it, and would get it twice.
          setTracks([])
          setVolume(100)
          onStarted(job)
        }}
      />
    </>
  )
}
