"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { Chat, ChatCard, ChatFile, ChatMessage } from "@/lib/assistant"
import { isSaving } from "@/lib/saver"
import { refreshCredits } from "@/lib/credits-store"
import { refreshElements } from "@/lib/element-store"
import { watchJobs } from "@/lib/jobs"

// ------------------------------------------------------------ all of them

/** Null until they have loaded, or while nobody is signed in. */
let cards: ChatCard[] | null = null
const listeners = new Set<() => void>()
/** Only the latest load may write, so a slow one cannot undo a newer one. */
let latestLoad = 0

function setCards(next: ChatCard[] | null) {
  cards = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function refreshChats() {
  const load = ++latestLoad
  const response = await fetch("/api/chats").catch(() => null)
  const answer: { chats: ChatCard[] } | null = response?.ok
    ? await response.json().catch(() => null)
    : null
  // Offline or interrupted; what is already shown stays as it is.
  if (answer && load === latestLoad) setCards(answer.chats)
}

/** The member's conversations, the last one first. */
export function useChats() {
  const { orgId } = useAuth()

  useEffect(() => {
    latestLoad++
    setCards(null)
    if (orgId) void refreshChats()
  }, [orgId])

  return useSyncExternalStore(
    subscribe,
    () => cards,
    () => null
  )
}

/** Deletes a conversation. Rejects with a readable message. */
export async function deleteChat(id: string) {
  const response = await fetch(`/api/chats/${id}`, { method: "DELETE" }).catch(
    () => null
  )
  if (!response?.ok) throw new Error("That did not work. Try again.")
  latestLoad++
  setCards((cards ?? []).filter((card) => card.id !== id))
}

export class SayError extends Error {
  constructor(
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

/** Says something, in a conversation or a new one. Rejects with a `SayError`. */
export async function say(
  chatId: string | null,
  message: { text: string; files: ChatFile[] }
) {
  const response = await fetch(chatId ? `/api/chats/${chatId}` : "/api/chats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...message, saver: isSaving() }),
  }).catch(() => null)
  const result: Partial<{
    id: string
    messages: ChatMessage[]
    error: string
    code: string
  }> | null = await response?.json().catch(() => null)
  if (!response?.ok || !result?.id || !result.messages) {
    throw new SayError(
      result?.error ?? "That was not sent. Try again.",
      result?.code
    )
  }
  void refreshChats()
  return { id: result.id, messages: result.messages }
}

// ------------------------------------------------------------ one of them

type Loaded = {
  key: string
  chat?: Chat
  status: "ready" | "missing" | "failed"
}

/** A conversation on screen, kept up to date with what is made from it. */
export function useChat(id: string) {
  const { orgId } = useAuth()
  const key = `${orgId}/${id}`
  const [loaded, setLoaded] = useState<Loaded>()
  /** The conversation on screen, and the latest load of it. */
  const shown = useRef({ key, load: 0 })

  const load = useCallback(async () => {
    if (shown.current.key !== key) shown.current = { key, load: 0 }
    const number = ++shown.current.load
    const response = await fetch(`/api/chats/${id}`).catch(() => null)
    const chat: Chat | null = response?.ok
      ? await response.json().catch(() => null)
      : null
    if (shown.current.key !== key || shown.current.load !== number) return
    setLoaded((current) => {
      if (chat) return { key, chat, status: "ready" }
      if (response?.status === 404) return { key, status: "missing" }
      // Offline or interrupted; what is already shown stays as it is.
      return current?.key === key && current.chat
        ? current
        : { key, status: "failed" }
    })
  }, [key, id])

  useEffect(() => {
    if (!orgId) return
    void load()
    return watchJobs((change) => {
      if (change.type === "reload") return void load()
      setLoaded(
        (current) =>
          current?.chat && {
            ...current,
            chat: {
              ...current.chat,
              jobs:
                change.type === "removed"
                  ? current.chat.jobs.filter((job) => job.id !== change.id)
                  : current.chat.jobs.map((job) =>
                      job.id === change.id ? { ...job, ...change.patch } : job
                    ),
            },
          }
      )
    })
  }, [orgId, load])

  /** Puts what was just said, and the answer to come, under the rest. */
  const add = useCallback(
    (messages: ChatMessage[]) => {
      // A load that is still out does not have them yet.
      shown.current.load++
      setLoaded((current) =>
        current?.key === key && current.chat
          ? {
              ...current,
              chat: {
                ...current.chat,
                messages: [...current.chat.messages, ...messages],
              },
            }
          : current
      )
    },
    [key]
  )

  /** Called when an answer is there: it was paid for, and may have added people. */
  const settle = useCallback(() => {
    void load()
    void refreshCredits()
    void refreshElements()
  }, [load])

  const current = loaded?.key === key ? loaded : undefined
  return {
    status: current?.status ?? ("loading" as const),
    chat: current?.chat,
    reload: load,
    add,
    settle,
  }
}
