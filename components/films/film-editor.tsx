"use client"

import { useState } from "react"
import { PlusIcon, VideoIcon, XIcon } from "lucide-react"

import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { PeopleNotice } from "@/components/elements/people"
import { ShotCard } from "@/components/films/shot-card"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { RunStatus } from "@/components/studio/run-status"
import {
  AudioToggle,
  Composer,
  ComposerPrompt,
  pillSelectClass,
} from "@/components/studios/composer"
import {
  DocumentGate,
  DocumentHeader,
  DocumentNoticeBar,
} from "@/components/studios/documents"
import { GenrePicker, RigPicker } from "@/components/studios/rig-pickers"
import { GenerationCard } from "@/components/studios/studio-generations"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { FILM_MODEL, STUDIO_MODELS, getStudioModel } from "@/lib/catalog"
import { useElements } from "@/lib/element-store"
import {
  FILMS_PATH,
  FILM_LENGTHS,
  FILM_MAX_SHOTS,
  FILM_SCRIPT_MAX,
  FILM_TITLE_MAX,
  filmSeconds,
  filmTitle,
  joinSettings,
  listShots,
  newShot,
  onModel,
  shotSettings,
  stillSettings,
  type Film,
  type FilmShot,
  type ListedShot,
} from "@/lib/film"
import {
  deleteFilm,
  dismissNotice,
  editFilm,
  editLook,
  reloadFilm,
  retrySave,
  useFilm,
  type FilmState,
} from "@/lib/film-store"
import {
  callElements,
  creditCost,
  type CinemaSettings,
  type Job,
  type StillSettings,
  type StoryboardSettings,
} from "@/lib/generation"
import { readMentions } from "@/lib/mentions"
import { CINEMA_CAMERAS, CINEMA_LENSES } from "@/lib/studios"

type OpenFilm = Extract<FilmState, { status: "ready" }>

const NAMING = { name: "film", names: "Films", path: FILMS_PATH }

const headingClass = "font-heading text-lg/5.5 font-bold uppercase"

function plural(count: number, one: string) {
  return `${count} ${count === 1 ? one : `${one}s`}`
}

/** The script, and the button that turns it into shots. */
function Script({ film }: { film: Film }) {
  const [seconds, setSeconds] = useState<number>(30)
  const [replacing, setReplacing] = useState(false)
  const mentions = useMentions(film.script, (script) =>
    editFilm(() => ({ script }))
  )
  const settings: StoryboardSettings = {
    kind: "storyboard",
    prompt: film.script,
    genre: film.look.genre,
    seconds,
  }
  const split = {
    settings: film.script.trim() ? settings : null,
    film: { id: film.id },
    estimate: creditCost(settings),
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Script</h2>
      <Composer className="mx-0 max-w-none shadow-none">
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <ComposerPrompt
            {...mentions.field}
            maxLength={FILM_SCRIPT_MAX}
            placeholder="Tell the story, or paste a script. Type @ to cast a character. It is split into shots you can change before anything is filmed."
            aria-label="Script"
            className="max-h-72 min-h-24"
          />
          {mentions.list}
          <CalledElements mentions={mentions} problem={null} />
          <div className="flex flex-wrap items-center gap-1.5">
            <MentionButton
              onStart={mentions.start}
              className="h-8 rounded-[9px] text-xs font-semibold"
            >
              Elements
            </MentionButton>
            <OptionSelect
              label="Length of the film"
              value={seconds}
              onValueChange={setSeconds}
              options={FILM_LENGTHS.map((value) => ({
                value: value as number,
                label: `About ${value}s`,
              }))}
              className={pillSelectClass}
            />
          </div>
        </div>
        {film.shots.length === 0 ? (
          <GenerateButton tall label="Split into shots" {...split} />
        ) : (
          <Button
            variant="secondary"
            disabled={!split.settings}
            onClick={() => setReplacing(true)}
            className="h-auto rounded-[14px] font-semibold max-sm:h-12 sm:w-37.5"
          >
            Split again
          </Button>
        )}
      </Composer>

      <Dialog open={replacing} onOpenChange={setReplacing}>
        <DialogContent className="gap-5 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              Split the script again?
            </DialogTitle>
            <DialogDescription>
              New shots take the place of the {film.shots.length} in this film.
              Takes you already have stay in the library, but not in the film.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setReplacing(false)}
              className="h-10.5 rounded-[12px] px-4 font-semibold"
            >
              Keep these
            </Button>
            <GenerateButton
              inline
              label="Split again"
              {...split}
              onStarted={() => setReplacing(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/** What every shot of the film has in common. */
function Look({ film: { look, shots } }: { film: Film }) {
  const elements = useElements()
  const model = getStudioModel(look.model)
  const hasPeople = shots.some(({ prompt }) =>
    readMentions(prompt, elements ?? []).called.some(
      ({ type }) => type === "character"
    )
  )
  const change = (id: string) => editFilm((film) => onModel(film, id))

  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Look</h2>
      <div className="flex flex-wrap items-center gap-1.5">
        <GenrePicker
          value={look.genre}
          onValueChange={(genre) => editLook({ genre })}
        />
        <RigPicker
          label="Camera"
          title="Camera settings"
          description="The camera and lens the whole film is made on."
          icon={VideoIcon}
          columns={[
            {
              label: "Camera",
              choices: CINEMA_CAMERAS,
              value: look.camera,
              onValueChange: (camera) => editLook({ camera }),
            },
            {
              label: "Lens",
              choices: CINEMA_LENSES,
              value: look.lens,
              onValueChange: (lens) => editLook({ lens }),
            },
          ]}
        />
        <OptionSelect
          label="Model"
          value={model.id}
          onValueChange={change}
          options={STUDIO_MODELS.map(({ id, name, description }) => ({
            value: id,
            label: name,
            description,
          }))}
          className={pillSelectClass}
        />
        <OptionSelect
          label="Aspect ratio"
          value={look.aspectRatio}
          onValueChange={(aspectRatio) => editLook({ aspectRatio })}
          options={model.aspectRatios.map((value) => ({
            value,
            label: value,
          }))}
          className={pillSelectClass}
        />
        <OptionSelect
          label="Resolution"
          value={look.resolution}
          onValueChange={(resolution) => editLook({ resolution })}
          options={model.resolutions.map((value) => ({
            value,
            label: value,
          }))}
          className={pillSelectClass}
        />
        <AudioToggle
          value={look.audio}
          onValueChange={(audio) => editLook({ audio })}
        />
      </div>
      {hasPeople && (
        <PeopleNotice model={model} switchTo={FILM_MODEL} onSwitch={change} />
      )}
    </section>
  )
}

/** The shots, in order, and one button for all that are still to be made. */
function Shots({ film, listed }: { film: Film; listed: ListedShot[] }) {
  const elements = useElements()
  const { id, look, shots } = film

  /** The request for one of a shot's pictures or clips, if it can be made. */
  function request(shot: FilmShot, wanted: CinemaSettings | StillSettings) {
    if (!shot.prompt.trim()) return []
    const { settings, problem } = callElements(
      wanted,
      readMentions(shot.prompt, elements ?? []).called
    )
    return problem ? [] : [{ settings, film: { id, shotId: shot.id } }]
  }

  // One is drawn by itself first, or the others have nothing to look alike to.
  const undrawn = listed.flatMap(({ shot, stills, takes, follows, like }) =>
    !like ||
    follows ||
    stills.used ||
    stills.pending ||
    takes.used ||
    takes.pending
      ? []
      : request(shot, stillSettings(look, shot, like))
  )
  const remaining = listed.flatMap(
    ({ shot, stills, takes, opening, waiting }) =>
      // A still on its way is what the take will open on.
      takes.used || takes.pending || stills.pending || waiting
        ? []
        : request(shot, shotSettings(look, shot, opening))
  )
  const waiting = listed.filter(
    ({ waiting, takes }) => waiting && !takes.used
  ).length

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-11.25 flex-wrap items-center gap-x-2.5 gap-y-2">
        <h2 className={headingClass}>Shots</h2>
        {shots.length > 0 && (
          <p className="text-[13px]/4 text-faint">
            {plural(shots.length, "shot")} · {filmSeconds(shots)}s
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
          {undrawn.length > 1 && (
            <GenerateButton
              inline
              quiet
              label={`Preview all ${undrawn.length}`}
              batch={undrawn}
              className="items-end"
            />
          )}
          {remaining.length > 1 && (
            <GenerateButton
              inline
              label={`Shoot all ${remaining.length}`}
              batch={remaining}
              className="items-end"
            />
          )}
        </div>
      </div>
      {remaining.length > 1 && !listed.some(({ stills }) => stills.used) && (
        <p className="-mt-1 text-xs/4.5 text-muted-foreground">
          Preview one shot first: the other previews are drawn to match it.
        </p>
      )}
      {waiting > 0 && remaining.length > 1 && (
        <p className="-mt-1 text-xs/4.5 text-muted-foreground">
          {waiting === 1
            ? "1 shot carries on from another one and is shot after it."
            : `${waiting} shots carry on from another one and are shot after it.`}
        </p>
      )}
      {shots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input px-4 py-10 text-center text-[13px]/4.75 text-muted-foreground">
          Split the script above, or write the shots yourself.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {listed.map((entry, index) => (
            <ShotCard
              key={entry.shot.id}
              filmId={id}
              look={look}
              index={index}
              count={shots.length}
              {...entry}
            />
          ))}
        </ol>
      )}
      <Button
        variant="secondary"
        size="lg"
        disabled={shots.length >= FILM_MAX_SHOTS}
        onClick={() =>
          editFilm((film) => ({ shots: [...film.shots, newShot()] }))
        }
        className="self-start font-semibold"
      >
        <PlusIcon data-icon="inline-start" />
        {shots.length >= FILM_MAX_SHOTS
          ? `${FILM_MAX_SHOTS} shots at most`
          : "Add a shot"}
      </Button>
    </section>
  )
}

/** The takes cut together: the button for it, and every film made so far. */
function Joined({
  film,
  listed,
  jobs,
}: {
  film: Film
  listed: ListedShot[]
  jobs: Job[]
}) {
  const takes = listed.map((entry) => entry.takes.used)
  const ready = takes.filter((take) => take !== undefined)
  const missing = takes.length - ready.length
  const joined = jobs.filter((job) => job.settings.kind === "film")

  const settings =
    ready.length >= 2 && missing === 0
      ? joinSettings(
          film,
          ready.map((take) => ({
            id: take.id,
            clip: take.outputs[0].key,
            made: take.settings as CinemaSettings,
          }))
        )
      : null

  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Film</h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card p-3.5">
        <p className="min-w-0 flex-1 basis-60 text-[13px]/4.75 text-muted-foreground">
          {settings
            ? `Cuts ${plural(ready.length, "shot")} together, in order, into one video of ${settings.duration} seconds.`
            : takes.length < 2
              ? "A film needs at least two shots."
              : `${plural(missing, "shot")} still to be shot before they can be joined.`}
        </p>
        <GenerateButton
          inline
          label="Join the film"
          settings={settings}
          film={{ id: film.id, takes: ready.map((take) => take.id) }}
          className="items-end"
        />
      </div>
      {joined.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
          {joined.map((job) => (
            <GenerationCard key={job.id} job={job} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Editor({ document: film, jobs, save, notice }: OpenFilm) {
  const [hidden, setHidden] = useState<string | null>(null)
  // Newest first: only the last one still says something.
  const storyboard = jobs.find((job) => job.settings.kind === "storyboard")
  const splitting = storyboard?.status === "pending"
  const listed = listShots(film.shots, jobs)

  return (
    <>
      {/* The split replaces the shots, so nothing is changed until it ends. */}
      <fieldset
        disabled={splitting}
        className="flex min-w-0 flex-col gap-7 disabled:pointer-events-none disabled:opacity-60"
      >
        <DocumentHeader
          {...NAMING}
          title={film.title}
          shownTitle={filmTitle(film)}
          titleMax={FILM_TITLE_MAX}
          onTitleChange={(title) => editFilm(() => ({ title }))}
          save={save}
          deleteNote="The script and the list of shots go for everyone in your organization. What was generated for it stays in the library."
          remove={() => deleteFilm(film.id)}
        />
        <Script film={film} />
      </fieldset>

      {storyboard?.status === "error" && hidden !== storyboard.id && (
        <p
          role="alert"
          className="-mt-4 flex items-start gap-2 text-[13px]/4.75 text-destructive"
        >
          {storyboard.error} Your credits were refunded.
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setHidden(storyboard.id)}
            className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </button>
        </p>
      )}
      {splitting && (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <RunStatus job={storyboard}>
            {({ step, lost }) => (
              <>
                {!lost && <Spinner className="size-6 text-primary" />}
                <p className="text-[13px]/4.75">
                  <span className="font-semibold">
                    {lost ? "Lost the connection" : (step ?? "Starting")}
                  </span>
                  <span className="text-muted-foreground">
                    {lost
                      ? ". Reload to check on it again."
                      : ". This takes under a minute."}
                  </span>
                </p>
              </>
            )}
          </RunStatus>
        </div>
      )}

      <fieldset
        disabled={splitting}
        className="flex min-w-0 flex-col gap-7 disabled:pointer-events-none disabled:opacity-60"
      >
        <Look film={film} />
        <Shots film={film} listed={listed} />
        <Joined film={film} listed={listed} jobs={jobs} />
      </fieldset>
      <DocumentNoticeBar
        save={save}
        notice={notice}
        retry={retrySave}
        dismiss={dismissNotice}
      />
    </>
  )
}

/** One film: its script, its shots, and what they are joined into. */
export function FilmEditor({ id }: { id: string }) {
  return (
    <DocumentGate {...NAMING} state={useFilm(id)} reload={reloadFilm}>
      {(state) => <Editor {...state} />}
    </DocumentGate>
  )
}
