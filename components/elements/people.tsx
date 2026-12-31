"use client"

import { useState } from "react"
import Image from "next/image"
import { CheckIcon, UsersRoundIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { CAST, castImage, type CastMember } from "@/lib/cast"
import { PEOPLE_MODEL, type VideoModel } from "@/lib/catalog"
import { callCast, useElements } from "@/lib/element-store"
import { fileUrl } from "@/lib/media"
import type { StudioElement } from "@/lib/mentions"
import { cn } from "@/lib/utils"

/** Somebody to pick: saved by the organization, ready-made, or both. */
type Person = { element?: StudioElement; member?: CastMember }

export type PickPerson = (element: StudioElement, member?: CastMember) => void

/** The organization's own characters first, then everybody ready-made. */
function usePeople(): Person[] {
  const saved = (useElements() ?? []).filter(({ type }) => type === "character")
  return [
    ...saved.filter(({ cast }) => !cast).map((element) => ({ element })),
    ...CAST.map((member) => ({
      member,
      element: saved.find(({ cast }) => cast === member.id),
    })),
  ]
}

const pictureClass = "object-cover object-top"

/**
 * Everybody there is to pick, as cards. A ready-made person becomes one of the
 * organization's characters as they are picked.
 */
export function PeopleGrid({
  value,
  onPick,
  className,
}: {
  /** Id of the character that is picked now. */
  value?: string
  onPick: PickPerson
  className?: string
}) {
  const { isSignedIn, openSignIn } = useAuth()
  const people = usePeople()
  const [adding, setAdding] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function pick({ element, member }: Person) {
    if (!isSignedIn) return openSignIn()
    setError(null)
    if (element) return onPick(element, member)
    if (!member) return

    setAdding(member.id)
    try {
      onPick(await callCast(member.id), member)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
    } finally {
      setAdding(null)
    }
  }

  return (
    <div className="flex w-full flex-col gap-2.5">
      <ul
        className={cn(
          "grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2.5",
          className
        )}
      >
        {people.map((person) => {
          const { element, member } = person
          const name = element?.name ?? member!.name
          const picked = element !== undefined && element.id === value
          return (
            <li key={member?.id ?? element!.id}>
              <button
                type="button"
                aria-pressed={picked}
                disabled={adding !== null}
                onClick={() => void pick(person)}
                className="on-media relative flex aspect-3/4 w-full flex-col justify-end overflow-clip rounded-xl border-2 border-transparent bg-black p-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary"
              >
                {element ? (
                  // Served through a signed redirect, which the image optimizer cannot follow.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fileUrl(element.images[0])}
                    alt=""
                    loading="lazy"
                    className={cn("absolute inset-0 size-full", pictureClass)}
                  />
                ) : (
                  <Image
                    src={castImage(member!.id)}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 160px, 33vw"
                    className={pictureClass}
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-background/90" />
                {picked && (
                  <span className="absolute top-2 right-2 flex size-5.5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <CheckIcon
                      aria-hidden="true"
                      className="size-3"
                      strokeWidth={3.5}
                    />
                  </span>
                )}
                {member && adding === member.id && (
                  <span className="absolute inset-0 flex items-center justify-center bg-background/50">
                    <Spinner className="size-6" />
                  </span>
                )}
                <span className="relative truncate text-[13px]/4 font-semibold">
                  {name}
                </span>
                <span className="relative truncate text-[11px]/3.5 text-soft">
                  {member?.about ?? "Yours"}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** The same people behind a button, for a form with no room for the cards. */
export function PeopleButton({
  onPick,
  className,
}: {
  onPick: PickPerson
  className?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        className={cn("h-8 rounded-[9px] text-xs font-semibold", className)}
      >
        <UsersRoundIcon data-icon="inline-start" />
        People
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-160">
          <DialogHeader>
            <DialogTitle>Pick a person</DialogTitle>
            <DialogDescription>
              Ready to use, and the same face every time. Whoever you pick is
              saved to your characters.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="-mx-1 max-h-[60dvh] px-1">
            <PeopleGrid
              onPick={(element, member) => {
                setOpen(false)
                onPick(element, member)
              }}
            />
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Says so before a model is paid to turn a picture of somebody away. */
export function PeopleNotice({
  model,
  switchTo = PEOPLE_MODEL,
  onSwitch,
}: {
  model: VideoModel
  /** The model to offer in its place. */
  switchTo?: VideoModel
  /** Given a model that takes people, when this form has one. */
  onSwitch?: (id: string) => void
}) {
  if (!model.refusesPeople) return null

  return (
    <p className="text-xs/4.5 text-muted-foreground">
      {model.name} turns away pictures of people who look real.{" "}
      {onSwitch ? (
        <button
          type="button"
          onClick={() => onSwitch(switchTo.id)}
          className="font-semibold text-primary outline-none focus-visible:underline"
        >
          Use {switchTo.name}
        </button>
      ) : (
        "Pick another model for them."
      )}
    </p>
  )
}
