"use client"

import { useId, useState } from "react"
import { AtSignIcon, PlusIcon } from "lucide-react"
import { flushSync } from "react-dom"

import { useAuth } from "@/components/auth/auth-provider"
import { ElementDialog } from "@/components/elements/element-dialogs"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent } from "@/components/ui/popover"
import { refreshElements, useElements } from "@/lib/element-store"
import { fileUrl } from "@/lib/media"
import {
  getElementType,
  handleOf,
  readMentions,
  typedMention,
  type StudioElement,
} from "@/lib/mentions"
import { cn } from "@/lib/utils"

/** The picture an element is recognised by. */
function Portrait({
  element,
  className,
}: {
  element: StudioElement
  className?: string
}) {
  return (
    // Served through a signed redirect, which the image optimizer cannot follow.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fileUrl(element.images[0])}
      alt=""
      className={cn("shrink-0 rounded-md object-cover", className)}
    />
  )
}

/** Names that start with what was typed, then names that contain it. */
function matching(elements: StudioElement[], typed: string) {
  const handle = handleOf(typed)
  const at = (element: StudioElement) => handleOf(element.name).indexOf(handle)
  return elements
    .filter((element) => at(element) >= 0)
    .sort((one, other) => Math.min(at(one), 1) - Math.min(at(other), 1))
}

/**
 * Lets a prompt call the organization's characters, places and products: a
 * list opens as soon as an @ is typed. Spread `field` on the textarea and
 * render `list` anywhere; `start` types the @ for whoever has not found it.
 */
export function useMentions(
  value: string,
  onValueChange: (value: string) => void
) {
  const id = useId()
  const { isSignedIn, openSignIn } = useAuth()
  const loaded = useElements()
  const elements = loaded ?? []
  const [field, setField] = useState<HTMLTextAreaElement | null>(null)
  /** What follows the @ being typed, or null while none is. */
  const [typed, setTyped] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState(0)
  /** Where a new element's name goes once it is saved. */
  const [creating, setCreating] = useState<{ from: number; to: number } | null>(
    null
  )

  const options = typed === null ? [] : matching(elements, typed)
  // With nothing to offer it stays out of the way of a plain "@".
  const open =
    loaded !== null && typed !== null && (options.length > 0 || typed === "")
  const at = Math.min(highlighted, options.length - 1)

  function follow(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, value } = textarea
    const next =
      selectionStart === selectionEnd
        ? typedMention(value.slice(0, selectionStart))
        : null
    if (next === typed) return
    // Others may have added some since the page was opened.
    if (typed === null) void refreshElements()
    setTyped(next)
    setHighlighted(0)
  }

  /** Puts text in place of a stretch of the prompt, with the caret after it. */
  function write(from: number, to: number, text: string) {
    flushSync(() =>
      onValueChange(value.slice(0, from) + text + value.slice(to))
    )
    field?.focus()
    field?.setSelectionRange(from + text.length, from + text.length)
  }

  function call(name: string, from: number, to: number) {
    const spaced = /^\s/.test(value.slice(to))
    write(from, to, spaced ? `@${name}` : `@${name} `)
    setTyped(null)
  }

  /** The stretch of the prompt that is being typed as a mention. */
  function typedRange() {
    const to = field?.selectionStart ?? value.length
    return { from: to - (typed?.length ?? 0) - 1, to }
  }

  function pick(element: StudioElement) {
    const { from, to } = typedRange()
    call(element.name, from, to)
  }

  function start() {
    if (!isSignedIn) return openSignIn()
    if (!field) return
    const caret = field.selectionStart
    const apart = caret === 0 || /\s/.test(value[caret - 1])
    write(caret, field.selectionEnd, apart ? "@" : " @")
    void refreshElements()
    setTyped("")
    setHighlighted(0)
  }

  const { called, unknown } = readMentions(value, elements)

  return {
    called,
    /** Names that call nothing, but for the one still being typed. */
    unknown: loaded ? unknown.filter((name) => name !== typed) : [],
    start,
    field: {
      ref: setField,
      value,
      onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => {
        onValueChange(event.target.value)
        follow(event.target)
      },
      onSelect: (event: React.SyntheticEvent<HTMLTextAreaElement>) =>
        follow(event.currentTarget),
      onBlur: () => setTyped(null),
      onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (!open || event.nativeEvent.isComposing) return
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
        if (step && options.length > 0) {
          setHighlighted((at + step + options.length) % options.length)
        } else if (
          (event.key === "Enter" || event.key === "Tab") &&
          options.length > 0
        ) {
          pick(options[at])
        } else if (event.key === "Escape") {
          setTyped(null)
        } else {
          return
        }
        event.preventDefault()
      },
      "aria-autocomplete": "list" as const,
      "aria-controls": open ? id : undefined,
      "aria-activedescendant":
        open && options.length > 0 ? `${id}-${at}` : undefined,
    },
    list: (
      <>
        <Popover open={open}>
          <PopoverContent
            anchor={field}
            side="top"
            align="start"
            // The caret stays in the prompt while the list is open.
            initialFocus={false}
            finalFocus={false}
            onPointerDown={(event) => event.preventDefault()}
            className="w-64 gap-0 p-1"
          >
            <div
              id={id}
              role="listbox"
              aria-label="Characters, places and products"
              className="flex max-h-60 flex-col overflow-y-auto"
            >
              {options.map((element, index) => (
                <button
                  key={element.id}
                  id={`${id}-${index}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === at}
                  ref={
                    index === at
                      ? (node) => node?.scrollIntoView({ block: "nearest" })
                      : undefined
                  }
                  onPointerMove={() => setHighlighted(index)}
                  onClick={() => pick(element)}
                  className="flex shrink-0 items-center gap-2.5 rounded-md p-1.5 text-left outline-none aria-selected:bg-accent"
                >
                  <Portrait element={element} className="size-8" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                    {element.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {getElementType(element.type)?.name}
                  </span>
                </button>
              ))}
            </div>
            {elements.length === 0 && (
              <p className="px-2 pt-1.5 pb-2 text-xs/4.5 text-muted-foreground">
                Save a character, place or product once, and call it here by
                name.
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              tabIndex={-1}
              onClick={() => setCreating(typedRange())}
              className="justify-start text-xs font-semibold text-muted-foreground"
            >
              <PlusIcon data-icon="inline-start" />
              New element
            </Button>
          </PopoverContent>
        </Popover>
        <ElementDialog
          open={creating !== null}
          onOpenChange={(next) => !next && setCreating(null)}
          onSaved={(element) =>
            creating && call(element.name, creating.from, creating.to)
          }
        />
      </>
    ),
  }
}

type Mentions = ReturnType<typeof useMentions>

/** Types the @, for whoever does not know about it or has no keyboard. */
export function MentionButton({
  onStart,
  className,
  children,
}: {
  onStart: Mentions["start"]
  className?: string
  children?: React.ReactNode
}) {
  return (
    <Button
      variant="secondary"
      size={children ? "sm" : "icon-sm"}
      aria-label={
        children ? undefined : "Bring in a character, place or product"
      }
      onClick={onStart}
      className={className}
    >
      <AtSignIcon data-icon={children ? "inline-start" : undefined} />
      {children}
    </Button>
  )
}

/** Who and what a prompt calls, and what is in the way of generating it. */
export function CalledElements({
  mentions: { called, unknown },
  problem,
}: {
  mentions: Pick<Mentions, "called" | "unknown">
  problem: string | null
}) {
  if (called.length === 0 && unknown.length === 0 && !problem) return null

  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      {called.length > 0 && (
        <ul aria-label="In this prompt" className="flex flex-wrap gap-1.5">
          {called.map((element) => (
            <li
              key={element.id}
              className="flex h-7 max-w-full items-center gap-1.5 rounded-lg bg-secondary pr-2.5 pl-1 text-xs font-semibold"
            >
              <Portrait element={element} className="size-5" />
              <span className="truncate">{element.name}</span>
            </li>
          ))}
        </ul>
      )}
      {unknown.length > 0 && (
        <p className="text-xs/4.5 text-muted-foreground">
          {unknown.map((name) => `@${name}`).join(", ")} is not saved here, so
          the model reads it as plain text.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {problem}
        </p>
      )}
    </div>
  )
}
