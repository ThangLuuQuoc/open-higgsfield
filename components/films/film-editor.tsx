"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronLeftIcon,
  PlusIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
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
import { GenrePicker, RigPicker } from "@/components/studios/rig-pickers"
import { GenerationCard } from "@/components/studios/studio-generations"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { CINEMA_MODEL } from "@/lib/catalog"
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
  newShot,
  shotSettings,
  takesOf,
  type Film,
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
  type StoryboardSettings,
} from "@/lib/generation"
import { readMentions } from "@/lib/mentions"
import { CINEMA_CAMERAS, CINEMA_LENSES } from "@/lib/studios"
import { cn } from "@/lib/utils"

type OpenFilm = Extract<FilmState, { status: "ready" }>

const headingClass = "font-heading text-lg/5.5 font-bold uppercase"

function plural(count: number, one: string) {
  return `${count} ${count === 1 ? one : `${one}s`}`
}

function DeleteFilmDialog({
  film,
  open,
  onOpenChange,
}: {
  film: Film
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await deleteFilm(film.id)
      router.push(FILMS_PATH)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Delete {filmTitle(film)}?
          </DialogTitle>
          <DialogDescription>
            The script and the list of shots go for everyone in your
            organization. What was generated for it stays in the library.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-xs/4.5 text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
          >
            Keep it
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy && <Spinner data-icon="inline-start" />}
            Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** The way back, the title, and whether the last change is safe. */
function Header({ film, save }: { film: Film; save: OpenFilm["save"] }) {
  const [deleting, setDeleting] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      <Link
        href={FILMS_PATH}
        className="flex items-center gap-1 self-start rounded-md text-[13px]/4.5 font-medium text-subtle outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        Films
      </Link>
      <div className="flex items-center gap-3">
        <h1 className="sr-only">{filmTitle(film)}</h1>
        <Input
          value={film.title}
          onChange={({ target }) => editFilm(() => ({ title: target.value }))}
          maxLength={FILM_TITLE_MAX}
          placeholder="Untitled film"
          aria-label="Title"
          className="h-11 flex-1 border-transparent bg-transparent px-0 font-heading text-[26px] font-bold tracking-[-0.01em] uppercase focus-visible:px-2.5 md:text-[26px] dark:bg-transparent"
        />
        <p role="status" className="shrink-0 text-xs/4.5 text-faint">
          {save === "failed"
            ? "Not saved"
            : save === "saving"
              ? "Saving"
              : "Saved"}
        </p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Delete film"
          onClick={() => setDeleting(true)}
        >
          <Trash2Icon />
        </Button>
      </div>
      <DeleteFilmDialog
        film={film}
        open={deleting}
        onOpenChange={setDeleting}
      />
    </div>
  )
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
function Look({ look }: { look: Film["look"] }) {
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
          label="Aspect ratio"
          value={look.aspectRatio}
          onValueChange={(aspectRatio) => editLook({ aspectRatio })}
          options={CINEMA_MODEL.aspectRatios.map((value) => ({
            value,
            label: value,
          }))}
          className={pillSelectClass}
        />
        <OptionSelect
          label="Resolution"
          value={look.resolution}
          onValueChange={(resolution) => editLook({ resolution })}
          options={CINEMA_MODEL.resolutions.map((value) => ({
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
    </section>
  )
}

/** The shots, in order, and one button for all that are still to be made. */
function Shots({ film, jobs }: { film: Film; jobs: Job[] }) {
  const elements = useElements()
  const { id, look, shots } = film

  const listed = shots.map((shot) => ({ shot, takes: takesOf(shot, jobs) }))
  const remaining = listed.flatMap(({ shot, takes: { take, pending } }) => {
    if (take || pending || !shot.prompt.trim()) return []
    const { settings, problem } = callElements(
      shotSettings(look, shot),
      readMentions(shot.prompt, elements ?? []).called
    )
    return problem ? [] : [{ settings, film: { id, shotId: shot.id } }]
  })

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-11.25 flex-wrap items-center gap-x-2.5 gap-y-2">
        <h2 className={headingClass}>Shots</h2>
        {shots.length > 0 && (
          <p className="text-[13px]/4 text-faint">
            {plural(shots.length, "shot")} · {filmSeconds(shots)}s
          </p>
        )}
        {remaining.length > 1 && (
          <GenerateButton
            inline
            label={`Shoot all ${remaining.length}`}
            batch={remaining}
            className="ml-auto items-end"
          />
        )}
      </div>
      {shots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input px-4 py-10 text-center text-[13px]/4.75 text-muted-foreground">
          Split the script above, or write the shots yourself.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {listed.map(({ shot, takes }, index) => (
            <ShotCard
              key={shot.id}
              filmId={id}
              look={look}
              shot={shot}
              index={index}
              count={shots.length}
              takes={takes}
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
function Joined({ film, jobs }: { film: Film; jobs: Job[] }) {
  const takes = film.shots.map((shot) => takesOf(shot, jobs).take)
  const ready = takes.filter((take) => take !== undefined)
  const missing = takes.length - ready.length
  const joined = jobs.filter((job) => job.settings.kind === "film")

  const settings =
    ready.length >= 2 && missing === 0
      ? joinSettings(
          film,
          ready.map((take) => ({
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

/** What needs saying wherever the member has scrolled to. */
function Notice({ save, notice }: Pick<OpenFilm, "save" | "notice">) {
  const failed = save === "failed"
  const action = failed
    ? { label: "Try again", run: retrySave }
    : notice?.undo && { label: "Undo", run: notice.undo }

  return (
    // Always there, so that a screen reader hears what is put into it.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-20 z-40 flex justify-center md:bottom-6"
    >
      {(failed || notice) && (
        <div className="pointer-events-auto flex max-w-lg items-center gap-2 rounded-xl border bg-popover py-2 pr-2 pl-3.5 text-[13px]/4.75 shadow-lg">
          <p className="mr-1">
            {failed ? "Your last changes are not saved yet." : notice?.text}
          </p>
          {action && (
            <Button
              variant="secondary"
              size="sm"
              onClick={action.run}
              className="font-semibold"
            >
              {action.label}
            </Button>
          )}
          {!failed && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss"
              onClick={dismissNotice}
            >
              <XIcon />
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function Editor({ film, jobs, save, notice }: OpenFilm) {
  const [hidden, setHidden] = useState<string | null>(null)
  // Newest first: only the last one still says something.
  const storyboard = jobs.find((job) => job.settings.kind === "storyboard")
  const splitting = storyboard?.status === "pending"

  return (
    <>
      {/* The split replaces the shots, so nothing is changed until it ends. */}
      <fieldset
        disabled={splitting}
        className="flex min-w-0 flex-col gap-7 disabled:pointer-events-none disabled:opacity-60"
      >
        <Header film={film} save={save} />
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
        <Look look={film.look} />
        <Shots film={film} jobs={jobs} />
        <Joined film={film} jobs={jobs} />
      </fieldset>
      <Notice save={save} notice={notice} />
    </>
  )
}

function Message({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle className="font-heading font-bold uppercase">
          {title}
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {children}
    </Empty>
  )
}

/** One film: its script, its shots, and what they are joined into. */
export function FilmEditor({ id }: { id: string }) {
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()
  const state = useFilm(id)

  if (isLoaded && !orgId) {
    return (
      <Message
        title="This film belongs to an organization"
        description="Sign in with one of its members to work on it."
      >
        {!isSignedIn && <Button onClick={openSignIn}>Sign in</Button>}
      </Message>
    )
  }
  if (state.status === "missing") {
    return (
      <Message
        title="This film is not here"
        description="It was deleted, or belongs to another organization. Its takes are still in the library."
      >
        <Link
          href={FILMS_PATH}
          className={cn(buttonVariants({ variant: "secondary" }))}
        >
          All films
        </Link>
      </Message>
    )
  }
  if (state.status === "failed") {
    return (
      <Message
        title="The film did not load"
        description="Check your connection and try again."
      >
        <Button variant="secondary" onClick={reloadFilm}>
          Try again
        </Button>
      </Message>
    )
  }
  if (state.status !== "ready") {
    return (
      <div className="flex flex-1 items-center justify-center py-20">
        <Spinner className="size-7 text-muted-foreground" />
      </div>
    )
  }
  return <Editor {...state} />
}
