"use client"

import { useState } from "react"
import { PlusIcon, XIcon } from "lucide-react"

import { LineCard } from "@/components/montage/line-card"
import { CardPanel, LookPanel } from "@/components/montage/look-panel"
import { MediaPanel } from "@/components/montage/media-panel"
import { SamplePanel } from "@/components/montage/sample-panel"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { RunStatus } from "@/components/studio/run-status"
import {
  Composer,
  ComposerPrompt,
  pillSelectClass,
} from "@/components/studios/composer"
import {
  DocumentGate,
  DocumentHeader,
  DocumentNoticeBar,
} from "@/components/studios/documents"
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
import type { DocumentState } from "@/lib/document-store"
import {
  creditCost,
  type GenerationSettings,
  type Job,
  type MontageScriptSettings,
} from "@/lib/generation"
import { StartError } from "@/lib/jobs"
import { isWatched } from "@/lib/sample"
import {
  MONTAGE_BRIEF_MAX,
  MONTAGE_LENGTHS,
  MONTAGE_MAX_LINES,
  MONTAGE_MAX_OPENINGS,
  MONTAGE_PATH,
  MONTAGE_TITLE_MAX,
  buildSettings,
  montageSeconds,
  montageTitle,
  newLine,
  scriptProblem,
  type Montage,
} from "@/lib/montage"
import {
  deleteMontage,
  dismissNotice,
  editMontage,
  flushMontage,
  reloadMontage,
  retrySave,
  useMontage,
} from "@/lib/montage-store"

const NAMING = { name: "montage", names: "Montages", path: MONTAGE_PATH }

const headingClass = "font-heading text-lg/5.5 font-bold uppercase"

/** Letters of the other openings; the one in the script is A. */
const LETTERS = ["B", "C"]

/** Has the sample watched, from what the server has. */
const WATCH: MontageScriptSettings = {
  kind: "montage-script",
  prompt: "",
  part: "sample",
  // Only a whole script has a length.
  seconds: MONTAGE_LENGTHS[0],
}

/** Generates from what the server has, so the last change goes there first. */
function savedFirst(settings: GenerationSettings) {
  return async () => {
    if (await flushMontage()) return settings
    throw new StartError("Your last changes could not be saved. Try again.")
  }
}

/** What the ad should be about, and the button that writes its script. */
function Brief({ montage }: { montage: Montage }) {
  const [seconds, setSeconds] = useState<number>(25)
  const [replacing, setReplacing] = useState(false)
  const { brief, lines, openings, media, sample } = montage
  const settings: MontageScriptSettings = {
    kind: "montage-script",
    prompt: brief,
    part: "all",
    seconds,
  }
  const write = {
    settings: scriptProblem(montage, "all") ? null : settings,
    prepare: savedFirst(settings),
    montage: { id: montage.id },
    estimate: creditCost(settings),
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Script</h2>
      <Composer className="mx-0 max-w-none shadow-none">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <ComposerPrompt
            value={brief}
            onChange={({ target }) =>
              editMontage(() => ({ brief: target.value }))
            }
            maxLength={MONTAGE_BRIEF_MAX}
            placeholder="What are you selling, to whom, and what should they know? Prices and offers are only mentioned if you write them here."
            aria-label="What the ad should say"
            className="min-h-18"
          />
          <div className="flex flex-wrap items-center gap-2">
            {isWatched(sample) ? (
              <p className="text-xs/4.5 text-muted-foreground">
                Follows the sample: {sample.beats.length} lines in about{" "}
                {Math.round(sample.seconds)}s.
              </p>
            ) : (
              <OptionSelect
                label="Length of the ad"
                value={seconds}
                onValueChange={setSeconds}
                options={MONTAGE_LENGTHS.map((value) => ({
                  value: value as number,
                  label: `About ${value}s`,
                }))}
                className={pillSelectClass}
              />
            )}
            {media.length === 0 && (
              <p className="text-xs/4.5 text-muted-foreground">
                Add clips or photos first: the script is written for them.
              </p>
            )}
          </div>
        </div>
        {lines.length === 0 ? (
          <GenerateButton tall label="Write the script" {...write} />
        ) : (
          <Button
            variant="secondary"
            disabled={!write.settings}
            onClick={() => setReplacing(true)}
            className="h-auto rounded-[14px] font-semibold max-sm:h-12 sm:w-37.5"
          >
            Write it again
          </Button>
        )}
      </Composer>

      <Dialog open={replacing} onOpenChange={setReplacing}>
        <DialogContent className="gap-5 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              Write the script again?
            </DialogTitle>
            <DialogDescription>
              New lines take the place of the {lines.length} here
              {openings.length > 0 && ", and of the other openings"}. Videos you
              already built stay.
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
              label="Write it again"
              {...write}
              onStarted={() => setReplacing(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/** Other first lines to try against the first one, below it. */
function Openings({ montage }: { montage: Montage }) {
  const { openings, media, brief } = montage
  const settings: MontageScriptSettings = {
    kind: "montage-script",
    prompt: brief,
    part: "openings",
    // Only a whole script has a length.
    seconds: MONTAGE_LENGTHS[0],
  }
  const problem = scriptProblem(montage, "openings")

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-dashed border-input p-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 basis-52 text-xs/4.5 text-muted-foreground">
          {problem
            ? `To have other openings written: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`
            : openings.length === 0
              ? "Which opening stops people scrolling? Try others: each makes one more video, with the rest the same."
              : `You get ${openings.length + 1} videos per shape: the same ad with each opening.`}
        </p>
        <div className="flex items-start gap-1.5">
          {openings.length < MONTAGE_MAX_OPENINGS && (
            <Button
              variant="ghost"
              onClick={() =>
                editMontage(({ openings, lines }) => ({
                  openings: [
                    ...openings,
                    newLine({ mediaId: lines[0].mediaId }),
                  ],
                }))
              }
              className="h-10.5 font-semibold"
            >
              <PlusIcon data-icon="inline-start" />
              Add your own
            </Button>
          )}
          <GenerateButton
            inline
            quiet
            label={openings.length === 0 ? "Write 2 more" : "Write 2 new ones"}
            settings={problem ? null : settings}
            estimate={creditCost(settings)}
            prepare={savedFirst(settings)}
            montage={{ id: montage.id }}
            className="items-end"
          />
        </div>
      </div>
      {openings.length > 0 && (
        <ol className="flex flex-col gap-2">
          {openings.map((line, index) => (
            <LineCard
              key={line.id}
              line={line}
              media={media}
              label={`opening ${LETTERS[index]}`}
              fixed
            />
          ))}
        </ol>
      )}
    </li>
  )
}

/** The script line by line, each with what is seen meanwhile. */
function Lines({ montage }: { montage: Montage }) {
  const { lines, openings, media } = montage

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2.5">
        <h2 className={headingClass}>Lines</h2>
        {lines.length > 0 && (
          <p className="text-[13px]/4 text-faint">
            About {montageSeconds(montage)}s
          </p>
        )}
      </div>
      {lines.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input px-4 py-10 text-center text-[13px]/4.75 text-muted-foreground">
          Have the script written above, or write the lines yourself.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {lines
            .map((line, index) => (
              <LineCard
                key={line.id}
                line={line}
                media={media}
                label={
                  index > 0
                    ? `line ${index + 1}`
                    : openings.length > 0
                      ? "opening A"
                      : "opening"
                }
                first={index === 0}
                last={index === lines.length - 1}
              />
            ))
            .toSpliced(1, 0, <Openings key="openings" montage={montage} />)}
        </ol>
      )}
      <Button
        variant="secondary"
        size="lg"
        disabled={lines.length >= MONTAGE_MAX_LINES}
        onClick={() =>
          editMontage(({ lines }) => ({ lines: [...lines, newLine()] }))
        }
        className="self-start font-semibold"
      >
        <PlusIcon data-icon="inline-start" />
        {lines.length >= MONTAGE_MAX_LINES
          ? `${MONTAGE_MAX_LINES} lines at most`
          : "Add a line"}
      </Button>
    </section>
  )
}

/** The button that cuts it all, and every video made so far. */
function Build({ montage, jobs }: { montage: Montage; jobs: Job[] }) {
  const { settings, problem } = buildSettings(montage)
  const built = jobs.filter((job) => job.settings.kind === "montage")
  const count = settings
    ? settings.openings.length * settings.aspectRatios.length
    : 0

  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Videos</h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card p-3.5">
        <p className="min-w-0 flex-1 basis-60 text-[13px]/4.75 text-muted-foreground">
          {problem ??
            `Records the voice and cuts ${count === 1 ? "one video" : `${count} videos`} of ${settings!.openings.length > 1 ? "up to" : "about"} ${settings!.duration} seconds.`}
        </p>
        <GenerateButton
          inline
          label={count > 1 ? `Build ${count} videos` : "Build the video"}
          settings={settings}
          prepare={settings ? savedFirst(settings) : undefined}
          montage={{ id: montage.id }}
          className="items-end"
        />
      </div>
      {built.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
          {built.map((job) => (
            <GenerationCard key={job.id} job={job} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Editor({
  document: montage,
  jobs,
  save,
  notice,
}: Extract<DocumentState<Montage>, { status: "ready" }>) {
  const [hidden, setHidden] = useState<string | null>(null)
  // Newest first: only the last one still says something.
  const script = jobs.find((job) => job.settings.kind === "montage-script")
  const writing = script?.status === "pending"
  const lockedClass =
    "flex min-w-0 flex-col gap-7 disabled:pointer-events-none disabled:opacity-60"

  return (
    <>
      <DocumentHeader
        {...NAMING}
        title={montage.title}
        shownTitle={montageTitle(montage)}
        titleMax={MONTAGE_TITLE_MAX}
        onTitleChange={(title) => editMontage(() => ({ title }))}
        save={save}
        deleteNote="The script goes for everyone in your organization, and so do the copies of clips and photos kept with it. Videos you built stay in the library."
        remove={() => deleteMontage(montage.id)}
      />
      <div className="grid gap-7 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* What is written replaces lines, so nothing changes until it ends. */}
        <fieldset disabled={writing} className={lockedClass}>
          <MediaPanel montage={montage} />
        </fieldset>

        <div className="flex min-w-0 flex-col gap-7">
          <fieldset disabled={writing} className={lockedClass}>
            <SamplePanel
              montage={montage}
              watch={
                <GenerateButton
                  inline
                  label="Find its rhythm"
                  settings={WATCH}
                  prepare={savedFirst(WATCH)}
                  montage={{ id: montage.id }}
                  className="items-end"
                />
              }
            />
            <Brief montage={montage} />
          </fieldset>
          {script?.status === "error" && hidden !== script.id && (
            <p
              role="alert"
              className="-mt-4 flex items-start gap-2 text-[13px]/4.75 text-destructive"
            >
              {script.error} Your credits were refunded.
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setHidden(script.id)}
                className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <XIcon aria-hidden="true" className="size-4" />
              </button>
            </p>
          )}
          {writing && (
            <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
              <RunStatus job={script}>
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
          <fieldset disabled={writing} className={lockedClass}>
            <Lines montage={montage} />
            <CardPanel montage={montage} />
            <LookPanel look={montage.look} />
            <Build montage={montage} jobs={jobs} />
          </fieldset>
        </div>
      </div>
      <DocumentNoticeBar
        save={save}
        notice={notice}
        retry={retrySave}
        dismiss={dismissNotice}
      />
    </>
  )
}

/** One montage: its clips and photos, its script, and what is built of them. */
export function MontageEditor({ id }: { id: string }) {
  return (
    <DocumentGate {...NAMING} state={useMontage(id)} reload={reloadMontage}>
      {(state) => <Editor {...state} />}
    </DocumentGate>
  )
}
