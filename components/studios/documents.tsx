"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronLeftIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { formatTimestamp } from "@/components/studio/job-meta"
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
import type { DocumentNotice, DocumentState } from "@/lib/document-store"
import { cn } from "@/lib/utils"

/**
 * What films and montages have in common on screen: a list of them, and the
 * frame around the one that is open. What is in them is up to each.
 */

/** What one kind of document is called, and where its list is. */
type Naming = {
  /** "film" */
  name: string
  /** "Films" */
  names: string
  path: string
}

// ------------------------------------------------------------ all of them

export type DocumentTile = {
  id: string
  title: string
  facts: string[]
  updatedAt: number
  /** A clip or a picture of it. */
  cover: string | null
}

function Tile({
  tile,
  path,
  icon: Icon,
}: {
  tile: DocumentTile
  path: string
  icon: LucideIcon
}) {
  const { id, title, facts, updatedAt, cover } = tile
  const coverClass =
    "pointer-events-none absolute inset-0 size-full bg-black object-cover transition-transform duration-300 group-hover:scale-[1.03]"

  return (
    <li>
      <Link
        href={`${path}/${id}`}
        className={cn(
          "group relative flex h-57.5 flex-col justify-end gap-1 overflow-clip rounded-xl border bg-card p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          cover && "on-media"
        )}
      >
        {!cover ? (
          <Icon
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 size-8 -translate-1/2 text-faint"
          />
        ) : /\.(mp4|mov)$/.test(cover) ? (
          // The first frame as a still.
          <video
            src={`${cover}#t=0.1`}
            preload="metadata"
            muted
            playsInline
            tabIndex={-1}
            aria-hidden="true"
            className={coverClass}
          />
        ) : (
          // Served through a signed redirect, which the image optimizer cannot follow.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" loading="lazy" className={coverClass} />
        )}
        <span className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-b from-transparent to-background/90" />
        <span className="relative truncate text-[13px]/4 font-semibold">
          {title}
        </span>
        <span className="relative truncate text-[11px]/3.5 text-soft">
          {[...facts, formatTimestamp(updatedAt)].join(" · ")}
        </span>
      </Link>
    </li>
  )
}

/** The organization's documents of one kind, and the way to a new one. */
export function Documents({
  name,
  names,
  path,
  icon,
  tiles,
  failed,
  retry,
  create,
  empty,
}: Naming & {
  icon: LucideIcon
  /** Undefined until they have loaded. */
  tiles: DocumentTile[] | undefined
  failed: boolean
  retry: () => Promise<void>
  /** Starts an empty one and returns its id. */
  create: () => Promise<string>
  empty: { title: string; description: string }
}) {
  const router = useRouter()
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    if (!orgId) return openSignIn()
    setCreating(true)
    setError(null)
    try {
      router.push(`${path}/${await create()}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setCreating(false)
    }
  }

  const newButton = (
    <Button
      disabled={creating}
      onClick={() => void start()}
      className="font-semibold"
    >
      {creating ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <PlusIcon data-icon="inline-start" />
      )}
      New {name}
    </Button>
  )

  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="font-heading text-[26px]/7.5 font-bold tracking-[-0.01em] uppercase">
          {names}
        </h1>
        {tiles && tiles.length > 0 && newButton}
      </div>
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}

      {failed ? (
        <Message
          title={`Your ${names.toLowerCase()} did not load`}
          description="Check your connection and try again."
        >
          <Button variant="secondary" onClick={() => void retry()}>
            Try again
          </Button>
        </Message>
      ) : (isLoaded && !orgId) || tiles?.length === 0 ? (
        <Message {...empty}>
          {!isSignedIn ? (
            <Button onClick={openSignIn}>Sign in</Button>
          ) : (
            orgId && newButton
          )}
        </Message>
      ) : !tiles ? (
        <div className="flex flex-1 items-center justify-center py-20">
          <Spinner className="size-7 text-muted-foreground" />
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
          {tiles.map((tile) => (
            <Tile key={tile.id} tile={tile} path={path} icon={icon} />
          ))}
        </ul>
      )}
    </>
  )
}

// ------------------------------------------------------------ one of them

type Ready<Document> = Extract<DocumentState<Document>, { status: "ready" }>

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

/** Shows a document once it is there, and until then what is the matter. */
export function DocumentGate<Document>({
  state,
  reload,
  name,
  names,
  path,
  children,
}: Naming & {
  state: DocumentState<Document>
  reload: () => void
  children: (state: Ready<Document>) => React.ReactNode
}) {
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()

  if (isLoaded && !orgId) {
    return (
      <Message
        title={`This ${name} belongs to an organization`}
        description="Sign in with one of its members to work on it."
      >
        {!isSignedIn && <Button onClick={openSignIn}>Sign in</Button>}
      </Message>
    )
  }
  if (state.status === "missing") {
    return (
      <Message
        title={`This ${name} is not here`}
        description="It was deleted, or belongs to another organization. What was generated for it is still in the library."
      >
        <Link
          href={path}
          className={cn(buttonVariants({ variant: "secondary" }))}
        >
          All {names.toLowerCase()}
        </Link>
      </Message>
    )
  }
  if (state.status === "failed") {
    return (
      <Message
        title={`The ${name} did not load`}
        description="Check your connection and try again."
      >
        <Button variant="secondary" onClick={reload}>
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
  return children(state)
}

export function DeleteDialog({
  title,
  description,
  remove,
  path,
  open,
  onOpenChange,
}: {
  title: string
  description: string
  remove: () => Promise<void>
  path: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await remove()
      router.push(path)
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
            Delete {title}?
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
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
            onClick={() => void confirm()}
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
export function DocumentHeader({
  name,
  names,
  path,
  title,
  shownTitle,
  titleMax,
  onTitleChange,
  save,
  deleteNote,
  remove,
}: Naming & {
  /** As the member typed it, and as it is called while that is empty. */
  title: string
  shownTitle: string
  titleMax: number
  onTitleChange: (title: string) => void
  save: Ready<unknown>["save"]
  /** What deleting it takes away, and what stays. */
  deleteNote: string
  remove: () => Promise<void>
}) {
  const [deleting, setDeleting] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      <Link
        href={path}
        className="flex items-center gap-1 self-start rounded-md text-[13px]/4.5 font-medium text-subtle outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {names}
      </Link>
      <div className="flex items-center gap-3">
        <h1 className="sr-only">{shownTitle}</h1>
        <Input
          value={title}
          onChange={({ target }) => onTitleChange(target.value)}
          maxLength={titleMax}
          placeholder={`Untitled ${name}`}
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
          aria-label={`Delete ${name}`}
          onClick={() => setDeleting(true)}
        >
          <Trash2Icon />
        </Button>
      </div>
      <DeleteDialog
        title={shownTitle}
        description={deleteNote}
        remove={remove}
        path={path}
        open={deleting}
        onOpenChange={setDeleting}
      />
    </div>
  )
}

/** What needs saying wherever the member has scrolled to. */
export function DocumentNoticeBar({
  save,
  notice,
  retry,
  dismiss,
}: {
  save: Ready<unknown>["save"]
  notice: DocumentNotice | null
  retry: () => void
  dismiss: () => void
}) {
  const failed = save === "failed"
  const action = failed
    ? { label: "Try again", run: retry }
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
              onClick={dismiss}
            >
              <XIcon />
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
