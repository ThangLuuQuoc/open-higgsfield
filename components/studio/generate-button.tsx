"use client"

import { useState } from "react"
import Link from "next/link"
import * as Sentry from "@sentry/nextjs"
import { SparkleIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { formatCredits } from "@/lib/catalog"
import { useCredits } from "@/lib/credits-store"
import type { PlanLink } from "@/lib/assistant"
import type { FilmRequest } from "@/lib/film"
import {
  creditCost,
  type GenerationSettings,
  type Job,
} from "@/lib/generation"
import { StartError, startJob } from "@/lib/jobs"
import { cn } from "@/lib/utils"

type Request = {
  settings: GenerationSettings
  film?: FilmRequest
  plan?: PlanLink
}

type GenerateButtonProps = {
  /** The request as it stands, or null while it is incomplete. */
  settings?: GenerationSettings | null
  /** The film it is for. */
  film?: FilmRequest
  /** The montage it is for. */
  montage?: { id: string }
  /**
   * Several requests to start one after the other, in place of `settings`. None
   * is started when there are not enough credits for all.
   */
  batch?: Request[]
  /** Cost to show while `settings` is still incomplete. */
  estimate?: number
  /**
   * Finishes `settings` once the button is pressed, for a file or a change
   * that is only stored then. Rejects with a `StartError` when that does not work.
   */
  prepare?: () => Promise<GenerationSettings>
  /** Given the job that started, or the last one of a batch. */
  onStarted?: (job: Job) => void
  /** What the button says, when it does something other than generate. */
  label?: string
  /** Puts the cost on its own line, for the tall button in the image bar. */
  tall?: boolean
  /** One row with no balance under it, for a button that sits in a toolbar. */
  inline?: boolean
  /** For something already made once: it should not call for attention. */
  quiet?: boolean
  className?: string
}

/**
 * Starts a generation and shows what it will cost the organization. Visitors
 * sign in first; an organization without enough credits is sent to the plans.
 */
export function GenerateButton({
  settings,
  film,
  montage,
  batch,
  estimate,
  prepare,
  onStarted,
  label = "Generate",
  tall = false,
  inline = false,
  quiet = false,
  className,
}: GenerateButtonProps) {
  const { isLoaded, isSignedIn, openSignIn } = useAuth()
  const balance = useCredits()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<StartError | null>(null)

  const requests: Request[] = batch ?? (settings ? [{ settings, film }] : [])
  const cost =
    requests.length > 0
      ? requests.reduce((sum, request) => sum + creditCost(request.settings), 0)
      : estimate
  const short = balance !== null && cost !== undefined && balance < cost

  async function generate() {
    if (requests.length === 0) return
    if (!isSignedIn) {
      openSignIn()
      return
    }

    setStarting(true)
    setError(null)
    try {
      let job: Job | undefined
      const ready: Request[] = prepare ? [{ settings: await prepare(), film }] : requests
      for (const request of ready) {
        job = await startJob(request.settings, {
          film: request.film,
          montage,
          plan: request.plan,
        })
      }
      if (job) onStarted?.(job)
    } catch (cause) {
      // A StartError is the server saying no; anything else is a bug.
      if (!(cause instanceof StartError)) {
        const { kind } = requests[0].settings
        Sentry.captureException(cause, { tags: { feature: "generate", kind } })
      }
      setError(
        cause instanceof StartError
          ? cause
          : new StartError("Could not start the generation.")
      )
    } finally {
      setStarting(false)
    }
  }

  const needsCredits = short || error?.code === "insufficient_credits"

  return (
    <div className={cn("flex shrink-0 flex-col gap-2", tall && "sm:w-37.5", className)}>
      <Button
        variant={quiet ? "secondary" : "default"}
        onClick={generate}
        // Until the account loads there is no telling whether to sign in or generate.
        disabled={
          !isLoaded ||
          starting ||
          requests.length === 0 ||
          (batch !== undefined && short)
        }
        className={cn(
          "mb-0.75 shrink-0 text-[15px] font-semibold",
          !quiet && "shadow-[0_3px_0_var(--color-primary-shadow)]",
          tall
            ? "rounded-[14px] max-sm:h-12 max-sm:gap-2.5 sm:h-auto sm:flex-1 sm:flex-col sm:gap-1"
            : cn("h-12 gap-2.5 rounded-[12px]", inline && "h-10.5 px-4.5")
        )}
      >
        {starting ? (
          <>
            <Spinner data-icon="inline-start" />
            Starting
          </>
        ) : (
          label
        )}
        {cost !== undefined && (
          <span className={cn("flex items-center gap-1", tall && "text-[13px]")}>
            <SparkleIcon className="fill-current" />
            {tall || cost === 0 ? formatCredits(cost) : cost.toLocaleString()}
          </span>
        )}
      </Button>

      {needsCredits ? (
        <p role="alert" className="text-xs/4.5 text-muted-foreground">
          Not enough credits.{" "}
          <Link href="/pricing" className="font-semibold text-primary">
            Add credits
          </Link>
        </p>
      ) : error ? (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error.message}
        </p>
      ) : (
        !tall &&
        !inline &&
        balance !== null && (
          <p className="text-center text-xs/4.5 text-muted-foreground">
            {balance.toLocaleString()} credits left
          </p>
        )
      )}
    </div>
  )
}
