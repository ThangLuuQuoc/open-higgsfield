"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { ArrowUpIcon, ImagePlusIcon, LibraryIcon, XIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { LibraryPicker } from "@/components/library/library-picker"
import { SaverSwitch } from "@/components/studio/saver-switch"
import { ComposerPrompt } from "@/components/studios/composer"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  CHAT_FILES_MAX,
  CHAT_TEXT_MAX,
  type ChatMessage,
} from "@/lib/assistant"
import { SayError, say } from "@/lib/chat-store"
import { storedFile, uploadFile, type Upload } from "@/lib/upload"
import { cn } from "@/lib/utils"

/**
 * Where a member writes to the assistant, in a conversation or, without one,
 * to begin one. What was typed stays until it has been sent.
 */
export function MessageBox({
  chatId,
  onSaid,
  waiting = false,
  placeholder = "Tell the assistant what you want to make",
  examples = [],
  autoFocus = false,
  className,
}: {
  chatId: string | null
  onSaid: (said: { id: string; messages: ChatMessage[] }) => void
  /** Whether an answer is still being written. */
  waiting?: boolean
  placeholder?: string
  /** What one could say, to begin with. */
  examples?: string[]
  autoFocus?: boolean
  className?: string
}) {
  const id = useId()
  const { isLoaded, isSignedIn, openSignIn } = useAuth()
  const [text, setText] = useState("")
  const [files, setFiles] = useState<Upload[]>([])
  const [uploading, setUploading] = useState(0)
  const [picking, setPicking] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<SayError | null>(null)
  const mentions = useMentions(text, setText)

  const ready =
    isLoaded &&
    !waiting &&
    !sending &&
    uploading === 0 &&
    (text.trim() !== "" || files.length > 0)

  async function attach(picked: File[]) {
    if (!isSignedIn) return openSignIn()
    const pictures = picked.filter(({ type }) => type.startsWith("image/"))
    if (pictures.length === 0) return
    const room = CHAT_FILES_MAX - files.length - uploading
    setError(
      pictures.length > room
        ? new SayError(`Up to ${CHAT_FILES_MAX} pictures fit in one message.`)
        : null
    )
    const taken = pictures.slice(0, Math.max(0, room))
    setUploading((count) => count + taken.length)
    await Promise.all(
      taken.map(async (file) => {
        try {
          const upload = await uploadFile(file)
          setFiles((current) => [...current, upload])
        } catch (cause) {
          setError(
            new SayError(
              cause instanceof Error ? cause.message : "The upload failed."
            )
          )
        } finally {
          setUploading((count) => count - 1)
        }
      })
    )
  }

  async function send() {
    if (!isSignedIn) return openSignIn()
    if (!ready) return
    setSending(true)
    setError(null)
    try {
      const said = await say(chatId, {
        text: text.trim(),
        files: files.map(({ key, name }) => ({ key, name })),
      })
      setText("")
      setFiles([])
      onSaid(said)
    } catch (cause) {
      setError(
        cause instanceof SayError
          ? cause
          : new SayError("That was not sent. Try again.")
      )
    } finally {
      setSending(false)
    }
  }

  const full = files.length + uploading >= CHAT_FILES_MAX

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        void attach([...event.dataTransfer.files])
      }}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[20px] border border-foreground/10 bg-card p-3 shadow-[0_20px_60px_rgb(0_0_0/40%)] light:shadow-[0_12px_40px_rgb(0_0_0/10%)]",
        className
      )}
    >
      {(files.length > 0 || uploading > 0) && (
        <ul aria-label="Pictures to send" className="flex flex-wrap gap-2">
          {files.map((file) => (
            <li key={file.key} className="on-media relative">
              {/* A local preview of the member's own file; nothing to optimize. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={file.previewUrl}
                alt={file.name}
                className="size-16 rounded-lg object-cover"
              />
              <Button
                variant="secondary"
                size="icon-xs"
                aria-label={`Remove ${file.name}`}
                onClick={() =>
                  setFiles((current) =>
                    current.filter(({ key }) => key !== file.key)
                  )
                }
                className="absolute top-1 right-1 bg-background/70"
              >
                <XIcon />
              </Button>
            </li>
          ))}
          {uploading > 0 && (
            <li className="flex size-16 items-center justify-center rounded-lg bg-muted">
              <Spinner />
            </li>
          )}
        </ul>
      )}
      <ComposerPrompt
        {...mentions.field}
        onKeyDown={(event) => {
          mentions.field.onKeyDown(event)
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault()
            void send()
          }
        }}
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files]
          if (pasted.length === 0) return
          event.preventDefault()
          void attach(pasted)
        }}
        maxLength={CHAT_TEXT_MAX}
        placeholder={placeholder}
        aria-label="Message to the assistant"
        autoFocus={autoFocus}
        className="max-h-48 min-h-11"
      />
      {mentions.list}
      <CalledElements mentions={mentions} problem={null} />
      <div className="flex items-center gap-2">
        <label
          htmlFor={id}
          // Uploads belong to an organization, so visitors sign in first.
          onClick={(event) => {
            if (isSignedIn) return
            event.preventDefault()
            openSignIn()
          }}
          className={cn(
            buttonVariants({ variant: "secondary", size: "sm" }),
            "cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          )}
        >
          <input
            id={id}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              void attach([...(event.target.files ?? [])])
              event.target.value = ""
            }}
          />
          <ImagePlusIcon data-icon="inline-start" />
          Add pictures
        </label>
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Add a picture from the library"
          disabled={full}
          onClick={() => (isSignedIn ? setPicking(true) : openSignIn())}
        >
          <LibraryIcon />
        </Button>
        <LibraryPicker
          media={["image"]}
          open={picking}
          onOpenChange={setPicking}
          onPick={(job, index) => {
            const file = storedFile(job.outputs[index].key)
            setFiles((current) =>
              current.some(({ key }) => key === file.key)
                ? current
                : [...current, file]
            )
          }}
        />
        <MentionButton onStart={mentions.start} />
        <SaverSwitch />
        <Button
          type="submit"
          size="icon"
          aria-label="Send"
          disabled={!ready}
          className="ml-auto rounded-full"
        >
          {sending ? <Spinner /> : <ArrowUpIcon />}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error.message}{" "}
          {error.code === "insufficient_credits" && (
            <Link href="/pricing" className="font-semibold text-primary">
              See plans
            </Link>
          )}
        </p>
      )}
      {examples.length > 0 && !text && files.length === 0 && (
        <ul aria-label="Examples" className="flex flex-wrap gap-1.5">
          {examples.map((example) => (
            <li key={example}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setText(example)}
                className="h-auto min-h-8 py-1.5 text-left text-xs/4 whitespace-normal text-soft"
              >
                {example}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
