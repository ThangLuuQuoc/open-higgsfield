"use client"

import { useState } from "react"
import {
  ApertureIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LinkIcon,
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
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { FILM_MODEL, getStudioModel } from "@/lib/catalog"
import {
  isOutdated,
  shotSettings,
  stillSettings,
  type FilmLook,
  type FilmShot,
  type ListedShot,
  type Made,
} from "@/lib/film"
import { editShot, moveShot, removeShot } from "@/lib/film-store"
import { callElements, creditCost, voiceOf, type Job } from "@/lib/generation"
import type { StudioElement } from "@/lib/mentions"
import {
  CINEMA_APERTURES,
  CINEMA_FOCALS,
  CINEMA_LIGHTING,
  CINEMA_MOVEMENTS,
  LIPSYNC_LINE_MAX,
  lipsyncMaxChars,
} from "@/lib/studios"

/** Steps through the stills or takes of a shot; the film uses the one shown. */
function VersionPicker({
  name,
  made: { all },
  used,
  onUse,
}: {
  name: "Still" | "Take"
  made: Made
  used: Job
  /** Given nothing for the newest, which a shot uses unless told otherwise. */
  onUse: (id: string | undefined) => void
}) {
  // Newest first, but counted from the first one made.
  const at = all.indexOf(used)
  const use = (index: number) => onUse(index === 0 ? undefined : all[index].id)

  return (
    <div className="absolute bottom-2 left-2 flex h-7 items-center rounded-md bg-background/70 text-xs font-semibold tabular-nums">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Earlier ${name.toLowerCase()}`}
        disabled={at === all.length - 1}
        onClick={() => use(at + 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <span aria-live="polite">
        {name} {all.length - at} of {all.length}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Later ${name.toLowerCase()}`}
        disabled={at === 0}
        onClick={() => use(at - 1)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

/** A still or a take, with what can be done with it. */
function Result({
  name,
  number,
  made,
  used,
  outdated,
  onUse,
}: {
  name: "Still" | "Take"
  number: number
  made: Made
  used: Job
  outdated: boolean
  onUse: (id: string | undefined) => void
}) {
  const [viewing, setViewing] = useState<number | null>(null)
  const still = name === "Still"

  return (
    <>
      <button
        type="button"
        aria-label={
          still ? `Open the still of shot ${number}` : `Play shot ${number}`
        }
        onClick={() => setViewing(0)}
        className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {still ? (
          // Served through a signed redirect, which the image optimizer cannot follow.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={used.id}
            src={used.outputs[0].url}
            alt=""
            className="size-full object-contain"
          />
        ) : (
          <>
            {/* The first frame as a still; the viewer does the playing. */}
            <video
              key={used.id}
              src={`${used.outputs[0].url}#t=0.1`}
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
          </>
        )}
      </button>
      {outdated && (
        <Badge
          variant="secondary"
          className="pointer-events-none absolute top-2 left-2 bg-background/70"
        >
          Edited since
        </Badge>
      )}
      {made.all.length > 1 && (
        <VersionPicker name={name} made={made} used={used} onUse={onUse} />
      )}
      <TileButtons job={used} />
      <MediaViewer job={used} index={viewing} onIndexChange={setViewing} />
    </>
  )
}

/** What there is of a shot: its still or its take, a run, or room for one. */
function Screen({
  shot,
  look,
  number,
  stills,
  takes,
  follows,
  waiting,
  opening,
}: ListedShot & { look: FilmLook; number: number }) {
  /** Which of the two the member asked to see; else it is the newer one. */
  const [picked, setPicked] = useState<{ still: boolean; of: number }>()
  // Something new is shown, whatever was picked before it.
  const made = stills.all.length + takes.all.length
  const pending = takes.pending ?? stills.pending
  const still = follows ? undefined : stills.used
  const take = takes.used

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
              {lost
                ? "Reload to check on it again."
                : takes.pending
                  ? "Takes a few minutes."
                  : "Takes about a minute."}
            </p>
          </>
        )}
      </RunStatus>
    )
  }

  const newer = still && take ? still.createdAt > take.createdAt : !take
  const showStill =
    still && (picked?.of === made ? picked.still || !take : newer)

  if (showStill || take) {
    return (
      <>
        {showStill ? (
          <Result
            name="Still"
            number={number}
            made={stills}
            used={still}
            outdated={isOutdated(still, stillSettings(look, shot))}
            onUse={(id) => editShot(shot.id, { still: id })}
          />
        ) : (
          <Result
            name="Take"
            number={number}
            made={takes}
            used={take!}
            outdated={isOutdated(take!, shotSettings(look, shot, opening))}
            onUse={(id) => editShot(shot.id, { take: id })}
          />
        )}
        {still && take && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPicked({ still: !showStill, of: made })}
            className="absolute right-2 bottom-2 h-7 bg-background/70 text-xs font-semibold"
          >
            {showStill ? "Show take" : "Show still"}
          </Button>
        )}
      </>
    )
  }

  const failed = takes.failed ?? stills.failed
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
    <p className="text-xs/4.5 text-faint">
      {waiting
        ? `Opens on the last frame of shot ${number - 1}. Shoot that one first.`
        : follows
          ? `Opens on the last frame of shot ${number - 1}`
          : "Not shot yet"}
    </p>
  )
}

/** Nobody says anything in the shot. */
const NOBODY = "nobody"

/** Who speaks in a shot, out of the characters its scene calls, and the words. */
function Line({
  shot,
  look,
  number,
  called,
}: {
  shot: FilmShot
  look: FilmLook
  number: number
  called: StudioElement[]
}) {
  const characters = called.filter(({ type }) => type === "character")
  const speaker = characters.find(({ id }) => id === shot.speaker)
  if (characters.length === 0 && !shot.line) return null

  const { name, takesVoice } = getStudioModel(look.model)
  const change = (values: Partial<FilmShot>) => editShot(shot.id, values)

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <OptionSelect
          label={`Who speaks in shot ${number}`}
          value={speaker?.id ?? NOBODY}
          onValueChange={(id) =>
            change(
              id === NOBODY ? { speaker: undefined, line: "" } : { speaker: id }
            )
          }
          options={[
            { value: NOBODY, label: shot.line ? "Who says it?" : "No line" },
            ...characters.map((one) => ({
              value: one.id,
              label: `${one.name} says`,
            })),
          ]}
          className={pillSelectClass}
        />
        {(speaker || shot.line) && (
          <Input
            value={shot.line}
            maxLength={Math.min(
              LIPSYNC_LINE_MAX,
              lipsyncMaxChars(shot.duration)
            )}
            placeholder="The words, as they are said"
            aria-label={`Line of shot ${number}`}
            onChange={(event) => change({ line: event.target.value })}
            className="h-8 min-w-48 flex-1 rounded-[9px] text-[13px] md:text-[13px]"
          />
        )}
      </div>
      {speaker && look.audio && !(speaker.voice && takesVoice) && (
        <p className="text-xs/4.5 text-muted-foreground">
          {speaker.voice
            ? `${name} makes up a voice for every shot. ${FILM_MODEL.name} keeps ${speaker.name}’s.`
            : `Give ${speaker.name} a voice in Elements, and it is the same in every shot.`}
        </p>
      )}
    </div>
  )
}

/** One shot of a film: what there is of it, and what it should show. */
export function ShotCard({
  filmId,
  look,
  index,
  count,
  ...listed
}: ListedShot & {
  filmId: string
  look: FilmLook
  index: number
  /** How many shots the film has. */
  count: number
}) {
  const { shot, stills, takes, follows, opening, waiting, like } = listed
  const number = index + 1
  const change = (values: Partial<FilmShot>) => editShot(shot.id, values)
  const mentions = useMentions(shot.prompt, (prompt) => change({ prompt }))
  const { settings, problem } = callElements(
    shotSettings(look, shot, opening),
    mentions.called
  )
  const still = callElements(stillSettings(look, shot, like), mentions.called)
  // One at a time: the take opens on the still.
  const free = shot.prompt.trim() && !takes.pending && !stills.pending
  const film = { id: filmId, shotId: shot.id }

  return (
    <li className="flex gap-3.5 rounded-xl border bg-card p-3 max-md:flex-col">
      <div className="group on-media relative flex aspect-video shrink-0 flex-col items-center justify-center gap-2 self-start overflow-clip rounded-lg border bg-black px-5 text-center max-md:w-full md:w-70 xl:w-80">
        <Screen {...listed} look={look} number={number} />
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
        <Line
          shot={shot}
          look={look}
          number={number}
          called={mentions.called}
        />
        {follows && voiceOf(settings, mentions.called) && (
          <p className="text-xs/4.5 text-muted-foreground">
            With a voice to follow, this may open a little nearer. Joining the
            film evens that out.
          </p>
        )}
        {takes.used && takes.failed && (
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
            options={getStudioModel(look.model).durations.map((value) => ({
              value,
              label: `${value}s`,
            }))}
            className={pillSelectClass}
          />
          {index > 0 && (
            <Toggle
              size="sm"
              pressed={shot.follows}
              onPressedChange={(follows) => change({ follows })}
              className="h-8 rounded-[9px] bg-secondary px-2.5 text-xs font-semibold text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-primary"
            >
              <LinkIcon />
              Carry on from shot {index}
            </Toggle>
          )}
          <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
            {!follows && (
              <GenerateButton
                inline
                quiet
                label={stills.used ? "New preview" : "Preview"}
                settings={free && !still.problem ? still.settings : null}
                film={film}
                estimate={creditCost(still.settings)}
                onStarted={() => shot.still && change({ still: undefined })}
                className="items-end"
              />
            )}
            <GenerateButton
              inline
              quiet={takes.used !== undefined}
              label={takes.used ? "Reshoot" : "Shoot"}
              settings={free && !problem && !waiting ? settings : null}
              film={film}
              estimate={creditCost(settings)}
              // The new take is the one to use, once it is there.
              onStarted={() => shot.take && change({ take: undefined })}
              className="items-end"
            />
          </div>
        </div>
      </div>
    </li>
  )
}
