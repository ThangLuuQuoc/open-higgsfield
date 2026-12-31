"use client"

import { useEffect, useRef, useState } from "react"
import { useRealtimeRun } from "@trigger.dev/react-hooks"
import { SparkleIcon, Trash2Icon } from "lucide-react"

import { MessageBox } from "@/components/assistant/message-box"
import { PlanCard } from "@/components/assistant/plan-card"
import { DeleteDialog, DocumentGate } from "@/components/studios/documents"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  ANSWER_KEY,
  ASSISTANT_PATH,
  type Chat,
  type ChatFile,
  type ChatMessage,
} from "@/lib/assistant"
import { formatCredits } from "@/lib/catalog"
import { deleteChat, say, useChat } from "@/lib/chat-store"
import { fileUrl } from "@/lib/media"

/** How often to look for an answer whose run is over, or cannot be followed. */
const LOOK_AGAIN_MS = { finished: 3000, lost: 10_000 }
/** This close to the end, new text keeps the end in view. */
const NEAR_END = 160

function Pictures({ files }: { files: ChatFile[] }) {
  return (
    <ul aria-label="Pictures" className="flex flex-wrap gap-2">
      {files.map(({ key, name }) => (
        <li key={key}>
          {/* Served through a signed redirect, which the image optimizer cannot follow. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fileUrl(key)}
            alt={name}
            className="size-24 rounded-lg object-cover"
          />
        </li>
      ))}
    </ul>
  )
}

const textClass = "text-sm/5.5 wrap-anywhere whitespace-pre-wrap"

/** An answer while it is being written. */
function Answering({
  message: { runId, publicAccessToken },
  onSettled,
  onText,
}: {
  message: ChatMessage
  onSettled: () => void
  onText: () => void
}) {
  const followed = Boolean(runId && publicAccessToken)
  const { run, error } = useRealtimeRun(runId, {
    accessToken: publicAccessToken,
    enabled: followed,
    skipColumns: ["payload"],
  })
  const written = run?.metadata?.[ANSWER_KEY]
  const text = typeof written === "string" ? written : ""
  const finished = Boolean(run?.finishedAt)
  const lost = Boolean(error) || !followed

  // The server records the answer; what is shown here is only a first look.
  useEffect(() => {
    if (!finished && !lost) return
    if (finished) onSettled()
    const timer = setInterval(
      onSettled,
      finished ? LOOK_AGAIN_MS.finished : LOOK_AGAIN_MS.lost
    )
    return () => clearInterval(timer)
  }, [finished, lost, onSettled])

  useEffect(onText, [text, onText])

  const step = run?.metadata?.step
  return (
    <div className="flex flex-col gap-2.5">
      {text && <p className={textClass}>{text}</p>}
      <p
        role="status"
        className="flex items-center gap-2 text-[13px]/4.75 text-muted-foreground"
      >
        <Spinner className="text-primary" />
        {typeof step === "string" ? step : "Thinking"}
      </p>
    </div>
  )
}

function Message({
  message,
  children,
}: {
  message: ChatMessage
  children?: React.ReactNode
}) {
  const { role, text, files, credits } = message
  if (role === "user") {
    return (
      <li className="flex max-w-[85%] flex-col gap-2.5 self-end rounded-2xl bg-secondary px-4 py-3">
        {files.length > 0 && <Pictures files={files} />}
        {text && <p className={textClass}>{text}</p>}
      </li>
    )
  }
  return (
    <li className="flex flex-col gap-3">
      {text && <p className={textClass}>{text}</p>}
      {files.length > 0 && <Pictures files={files} />}
      {children}
      {credits > 0 && (
        <p className="flex items-center gap-1 text-[11px]/3.5 text-faint">
          <SparkleIcon aria-hidden="true" className="size-2.5 fill-current" />
          {formatCredits(credits)} for this answer
        </p>
      )}
    </li>
  )
}

/** An answer that did not come, and the way to ask for it again. */
function Failed({
  error,
  onAgain,
}: {
  error?: string
  onAgain?: () => Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function again() {
    setAsking(true)
    setProblem(null)
    try {
      await onAgain?.()
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Try again.")
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <p role="alert" className="text-[13px]/4.75 text-destructive">
        {problem ?? error}
      </p>
      {onAgain && (
        <Button
          variant="secondary"
          size="sm"
          disabled={asking}
          onClick={() => void again()}
        >
          {asking && <Spinner data-icon="inline-start" />}
          Ask again
        </Button>
      )}
    </div>
  )
}

function Open({
  chat: { id, title, messages, jobs },
  add,
  settle,
}: {
  chat: Chat
  add: (messages: ChatMessage[]) => void
  settle: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const last = messages.at(-1)
  const lastPlan = messages.findLast(({ plan }) => plan)

  const toEnd = () => {
    const box = scroller.current
    if (box) box.scrollTop = box.scrollHeight
  }
  // A new message is always shown, wherever one had scrolled to.
  useEffect(toEnd, [messages.length, last?.status])
  const [followText] = useState(() => () => {
    const box = scroller.current
    if (!box) return
    const below = box.scrollHeight - box.scrollTop - box.clientHeight
    if (below < NEAR_END) box.scrollTop = box.scrollHeight
  })

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-4 py-2.5">
        <h1 className="min-w-0 flex-1 truncate text-sm/5 font-semibold">
          {title}
        </h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Delete this conversation"
          onClick={() => setDeleting(true)}
        >
          <Trash2Icon />
        </Button>
      </header>
      <DeleteDialog
        title="this conversation"
        description="What was made from it stays in the library."
        remove={() => deleteChat(id)}
        path={ASSISTANT_PATH}
        open={deleting}
        onOpenChange={setDeleting}
      />
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]"
      >
        <ol className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5">
          {messages.map((message, index) => {
            const asked = messages[index - 1]
            return (
              <Message key={message.id} message={message}>
                {message.status === "pending" && (
                  <Answering
                    message={message}
                    onSettled={settle}
                    onText={followText}
                  />
                )}
                {message.status === "error" && (
                  <Failed
                    error={message.error}
                    onAgain={
                      message === last && asked
                        ? async () => {
                            const { text, files } = asked
                            add((await say(id, { text, files })).messages)
                          }
                        : undefined
                    }
                  />
                )}
                {message.plan && (
                  <PlanCard
                    chatId={id}
                    plan={message.plan}
                    jobs={jobs}
                    replaced={message !== lastPlan}
                  />
                )}
              </Message>
            )
          })}
        </ol>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pt-1 pb-4">
        <MessageBox
          chatId={id}
          onSaid={(said) => add(said.messages)}
          waiting={last?.status === "pending"}
          placeholder="Change the plan, or ask for something else"
        />
      </div>
    </div>
  )
}

/** One conversation with the assistant. */
export function Conversation({ id }: { id: string }) {
  const { status, chat, reload, add, settle } = useChat(id)
  return (
    <DocumentGate
      name="conversation"
      names="Conversations"
      path={ASSISTANT_PATH}
      state={
        chat
          ? {
              status: "ready",
              document: chat,
              jobs: chat.jobs,
              save: "saved",
              notice: null,
            }
          : { status: status === "ready" ? "loading" : status }
      }
      reload={() => void reload()}
    >
      {({ document }) => <Open chat={document} add={add} settle={settle} />}
    </DocumentGate>
  )
}
