"use client"

import { GenerateButton } from "@/components/studio/generate-button"
import { RunStatus } from "@/components/studio/run-status"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { useElements } from "@/lib/element-store"
import {
  callElements,
  creditCost,
  type AdIdeasSettings,
  type Job,
  type MarketingSettings,
} from "@/lib/generation"
import { useJobs } from "@/lib/jobs"
import { readMentions } from "@/lib/mentions"
import type { AdIdea } from "@/lib/product"
import { AD_IDEAS, getAdFormat } from "@/lib/studios"

/**
 * Scripts for the product in the form, written on request. Choosing one fills
 * in the brief and the format, where they can still be changed. Or an ad is
 * made of each, to compare them.
 */
export function AdIdeas({
  settings,
  ad,
  ready,
  job,
  chosen,
  onStarted,
  onChoose,
  onAllStarted,
}: {
  settings: AdIdeasSettings
  /** The ad in the form; each script is made with its photos and its look. */
  ad: MarketingSettings
  /** Whether there is a product to write about yet. */
  ready: boolean
  /** The last request for scripts made from this form. */
  job: Job | undefined
  /** The brief in the form. */
  chosen: string
  onStarted: (job: Job) => void
  onChoose: (idea: AdIdea) => void
  onAllStarted: () => void
}) {
  const pending = job?.status === "pending"
  const ideas = (job?.settings.kind === "ad-ideas" && job.settings.ideas) || []

  const elements = useElements() ?? []
  const made = new Set(
    useJobs("marketing").flatMap(({ status, settings }) =>
      status !== "error" && settings.kind === "marketing"
        ? [settings.prompt]
        : []
    )
  )
  // When one of them did not start, only the rest is asked for again.
  const ads = ideas
    .filter((idea) => !made.has(idea.brief))
    .map(({ format, brief }) =>
      callElements(
        { ...ad, format, prompt: brief },
        readMentions(brief, elements).called
      )
    )
  const possible = ready && ads.every(({ problem }) => !problem)

  return (
    <section
      aria-label="Scripts"
      className="relative mx-auto flex w-full max-w-230 flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[13px]/4.75 text-muted-foreground">
          {pending ? (
            <RunStatus job={job}>
              {({ step, lost }) => (
                <span role="status" className="flex items-center gap-2">
                  {!lost && <Spinner className="text-primary" />}
                  {lost
                    ? "Lost the connection. Reload to check on it again."
                    : (step ?? "Starting")}
                </span>
              )}
            </RunStatus>
          ) : ideas.length > 0 ? (
            "Choose a script, then change what you like."
          ) : (
            `Not sure what to say? Get ${AD_IDEAS} scripts to choose from.`
          )}
        </p>
        <GenerateButton
          inline
          quiet
          label={ideas.length > 0 ? "Write others" : "Write scripts"}
          settings={ready && !pending ? settings : null}
          estimate={creditCost(settings)}
          onStarted={onStarted}
          className="items-end"
        />
      </div>

      {job?.status === "error" && (
        <p role="alert" className="text-[13px]/4.75 text-destructive">
          {job.error} Your credits were refunded.
        </p>
      )}
      {ideas.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {ideas.map((idea) => (
            <li key={idea.brief} className="flex">
              <button
                type="button"
                aria-pressed={idea.brief === chosen}
                onClick={() => onChoose(idea)}
                className="flex w-full flex-col items-start gap-2 rounded-xl border bg-card p-3.5 text-left transition-colors outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary"
              >
                <Badge variant="secondary" className="rounded-sm">
                  {getAdFormat(idea.format)?.name}
                </Badge>
                <span className="text-[13px]/4.5 font-semibold">
                  {idea.title}
                </span>
                <span className="text-xs/4.75 text-muted-foreground">
                  {idea.brief}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ideas.length > 1 && ads.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-[13px]/4.75 text-muted-foreground">
            Or make an ad of each and compare them.
          </p>
          <GenerateButton
            inline
            quiet
            label={
              ads.length === ideas.length
                ? `Make all ${ads.length} ads`
                : "Make the rest"
            }
            batch={possible ? ads : []}
            estimate={ads.reduce(
              (sum, { settings }) => sum + creditCost(settings),
              0
            )}
            onStarted={onAllStarted}
            className="items-end"
          />
        </div>
      )}
    </section>
  )
}
