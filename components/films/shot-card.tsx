"use client"

import { useState } from "react"
import {
  ApertureIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  SunIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react"

import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { GenerateButton } from "@/components/studio/generate-button"
import { MediaViewer } from "@/components/studio/media-viewer"
import { OptionSelect } from "@/components/studio/option-select"
import { RunStatus } from "@/components/studio/run-status"
import { TileButtons } from "@/components/studio/tile-buttons"
import { ComposerPrompt, pillSelectClass } from "@/components/studios/composer"
import { RigPicker } from "@/components/studios/rig-pickers"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { CINEMA_MODEL } from "@/lib/catalog"
import {
  isOutdated,
  shotSettings,
  type FilmLook,
  type FilmShot,
  type takesOf,
} from "@/lib/film"
import { editShot, moveShot, removeShot } from "@/lib/film-store"
import { callElements, creditCost, type Job } from "@/lib/generation"
import {
  CINEMA_APERTURES,
  CINEMA_FOCALS,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
} from "@/lib/studios"

type Takes = ReturnType<typeof takesOf>

/** Steps through the takes of a shot; the one shown is the one the film uses. */
function TakePicker({
  shot,
  takes,
  take,
}: {
  shot: FilmShot
  takes: Job[]
  take: Job
}) {
  // Newest first, but counted from the first one made.
  const at = takes.indexOf(take)
  const use = (index: number) =>
    // The newest is what a shot uses unless told otherwise.
    editShot(shot.id, { take: index === 0 ? undefined : takes[index].id })

  return (
    <div className="absolute bottom-2 left-2 flex h-7 items-center rounded-md bg-background/70 text-xs font-semibold tabular-nums">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Earlier take"
        disabled={at === takes.length - 1}
        onClick={() => use(at + 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <span aria-live="polite">
        Take {takes.length - at} of {takes.length}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Later take"
        disabled={at === 0}
        onClick={() => use(at - 1)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

/** What there is of a shot: its take, its run, or room for one. */
function Screen({
  shot,
  look,
  number,
  takes: { takes, take, pending, failed },
}: {
  shot: FilmShot
  look: FilmLook
  number: number
  takes: Takes
}) {
  const [viewing, setViewing] = useState<number | null>(null)

  if (pending) {
    return (
      <RunStatus job={pending}>
        {({ step, lost }) => (
          <>
            {!lost && <Spinner className="size-8 text-primary" />}
            <p className="font-heading text-sm/4.5 font-bold uppercase">
              {lost ? "Lost the connection" : (step ?? "Starting")}
            </p>
            <p className="text-xs/4 text-muted-foreground">
              {lost ? "Reload to check on it again." : "Takes a few minutes."}
            </p>
          </>
        )}
      </RunStatus>
    )
  }

  if (!take) {
    return failed ? (
      <>
        <TriangleAlertIcon
          aria-hidden="true"
          className="size-6 text-destructive"
        />
        <p className="line-clamp-4 text-xs/4.5 text-muted-foreground">
          {failed.error} Your credits were refunded.
        </p>
      </>
    ) : (
      <p className="text-xs/4.5 text-faint">Not shot yet</p>
    )
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Play shot ${number}`}
        onClick={() => setViewing(0)}
        className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {/* The first frame as a still; the viewer does the playing. */}
        <video
          key={take.id}
          src={`${take.outputs[0].url}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none size-full object-contain"
        />
        <span className="absolute top-1/2 left-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-full bg-background/55 backdrop-blur-sm">
          <PlayIcon className="size-4 translate-x-0.5 fill-current" />
        </span>
      </button>
      {isOutdated(take, look, shot) && (
        <Badge
          variant="secondary"
          className="pointer-events-none absolute top-2 left-2 bg-background/70"
        >
          Edited since
        </Badge>
      )}
      {takes.length > 1 && <TakePicker shot={shot} takes={takes} take={take} />}
      <TileButtons job={take} />
      <MediaViewer job={take} index={viewing} onIndexChange={setViewing} />
    </>
  )
}

/** One shot of a film: what there is of it, and what it should show. */
export function ShotCard({
  filmId,
  look,
  shot,
  index,
  count,
  takes,
}: {
  filmId: string
  look: FilmLook
  shot: FilmShot
  index: number
  /** How many shots the film has. */
  count: number
  takes: Takes
}) {
  const number = index + 1
  const change = (values: Partial<FilmShot>) => editShot(shot.id, values)
  const mentions = useMentions(shot.prompt, (prompt) => change({ prompt }))
  const { settings, problem } = callElements(
    shotSettings(look, shot),
    mentions.called
  )
  const ready = shot.prompt.trim() && !problem && !takes.pending

  return (
    <li className="flex gap-3.5 rounded-xl border bg-card p-3 max-md:flex-col">
      <div className="group relative flex aspect-video shrink-0 flex-col items-center justify-center gap-2 self-start overflow-clip rounded-lg border bg-black px-5 text-center max-md:w-full md:w-70 xl:w-80">
        <Screen shot={shot} look={look} number={number} takes={takes} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="flex items-center gap-1">
          <h3 className="mr-auto text-[13px]/4 font-semibold">Shot {number}</h3>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move shot ${number} up`}
            disabled={index === 0}
            onClick={() => moveShot(shot.id, -1)}
          >
            <ArrowUpIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move shot ${number} down`}
            disabled={number === count}
            onClick={() => moveShot(shot.id, 1)}
          >
            <ArrowDownIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove shot ${number}`}
            onClick={() => removeShot(shot.id)}
          >
            <Trash2Icon />
          </Button>
        </div>

        <ComposerPrompt
          {...mentions.field}
          // The server refuses a longer scene.
          maxLength={4000}
          placeholder="What the camera sees and what happens."
          aria-label={`Scene of shot ${number}`}
        />
        {mentions.list}
        <CalledElements mentions={mentions} problem={problem} />
        {takes.take && takes.failed && (
          <p className="text-xs/4.5 text-muted-foreground">
            The last try failed: {takes.failed.error} Your credits were
            refunded.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <MentionButton
            onStart={mentions.start}
            className="h-8 rounded-[9px] text-xs font-semibold"
          >
            Elements
          </MentionButton>
          <RigPicker
            label="Style"
            title="Style settings"
            description="How the camera moves and how the scene is lit."
            icon={SunIcon}
            columns={[
              {
                label: "Movement",
                choices: CINEMA_MOVEMENTS,
                value: shot.movement,
                onValueChange: (movement) => change({ movement }),
              },
              {
                label: "Lighting",
                choices: CINEMA_LIGHTING,
                value: shot.lighting,
                onValueChange: (lighting) => change({ lighting }),
              },
            ]}
          />
          <RigPicker
            label="Focus"
            title="Focus settings"
            description="How close the shot is and how much of it is sharp."
            icon={ApertureIcon}
            columns={[
              {
                label: "Focal length",
                choices: CINEMA_FOCALS,
                value: shot.focal,
                onValueChange: (focal) => change({ focal }),
              },
              {
                label: "Aperture",
                choices: CINEMA_APERTURES,
                value: shot.aperture,
                onValueChange: (aperture) => change({ aperture }),
              },
            ]}
          />
          <OptionSelect
            label={`Duration of shot ${number}`}
            value={shot.duration}
            onValueChange={(duration) => change({ duration })}
            options={CINEMA_MODEL.durations.map((value) => ({
              value,
              label: `${value}s`,
            }))}
            className={pillSelectClass}
          />
          <GenerateButton
            inline
            quiet={takes.take !== undefined}
            label={takes.take ? "Reshoot" : "Shoot"}
            settings={ready ? settings : null}
            film={{ id: filmId, shotId: shot.id }}
            estimate={creditCost(settings)}
            // The new take is the one to use, once it is there.
            onStarted={() => shot.take && change({ take: undefined })}
            className="ml-auto items-end"
          />
        </div>
      </div>
    </li>
  )
}
