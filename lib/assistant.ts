import type { GenerationKind, GenerationSettings, Job } from "@/lib/generation"

/** What the assistant can put in a plan. */
export const PLAN_KINDS = [
  "image",
  "video",
  "product",
  "marketing",
  "lipsync",
  "audio",
] as const satisfies readonly GenerationKind[]

export type PlanKind = (typeof PLAN_KINDS)[number]
export type PlanSettings = Extract<GenerationSettings, { kind: PlanKind }>

/** One thing to make: a request as its own studio would send it. */
export type PlanItem = { id: string; title: string; settings: PlanSettings }

/** What the assistant proposes. Nothing of it is made until the member says so. */
export type Plan = { title: string; items: PlanItem[] }

/** A picture in a conversation. */
export type ChatFile = { key: string; name: string }

export type ChatMessage = {
  id: string
  role: "user" | "assistant"
  text: string
  files: ChatFile[]
  plan: Plan | null
  status: "pending" | "completed" | "error"
  error?: string
  credits: number
  /** While pending: the run writing the answer, and a token to follow it. */
  runId?: string
  publicAccessToken?: string
}

/** A conversation as the list shows it. */
export type ChatCard = { id: string; title: string; updatedAt: number }

/** What `/api/chats/[id]` answers with. `jobs` is what was made from its plans. */
export type Chat = {
  id: string
  title: string
  messages: ChatMessage[]
  jobs: Job[]
}

/** The part of a plan a generation is, as a request names it. */
export type PlanLink = { id: string; item: string }

export const ASSISTANT_PATH = "/assistant"
export const CHAT_TEXT_MAX = 4000
export const CHAT_FILES_MAX = 6
/** A longer one costs more with every answer, as all of it is read again. */
export const CHAT_MESSAGES_MAX = 120
export const PLAN_ITEMS_MAX = 8

/** Where in the metadata of its run an answer is while it is being written. */
export const ANSWER_KEY = "answer"
