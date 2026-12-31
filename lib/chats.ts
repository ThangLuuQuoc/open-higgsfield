import { auth, idempotencyKeys, runs, tasks } from "@trigger.dev/sdk"
import { and, asc, desc, eq, sql } from "drizzle-orm"

import {
  CHAT_FILES_MAX,
  CHAT_MESSAGES_MAX,
  CHAT_TEXT_MAX,
  type Chat,
  type ChatCard,
  type ChatFile,
  type ChatMessage,
  type Plan,
  type PlanLink,
} from "@/lib/assistant"
import {
  ASSISTANT_MIN_CREDITS,
  assistantUsd,
  toCredits,
  type AssistantCall,
} from "@/lib/catalog"
import { chargeUsed, getBalance } from "@/lib/credits"
import { getDb, isUuid, schema } from "@/lib/db"
import type { ChatMessageRow } from "@/lib/db/schema"
import { listJobsFor } from "@/lib/generations"
import {
  chatPrefix,
  copyChatFile,
  deleteObjects,
  listObjects,
  ownsKey,
} from "@/lib/storage"

const { chats, chatMessages } = schema

const CHATS_SHOWN = 100
const TITLE_MAX = 60
/** An answer without a run for this long was never handed over. */
const DISPATCH_GRACE_MS = 60 * 1000

type Member = { orgId: string; userId: string }

/** Why something cannot be said, in words for the member. */
export class ChatError extends Error {
  constructor(
    message: string,
    public code?: "insufficient_credits"
  ) {
    super(message)
  }
}

function mine({ orgId, userId }: Member, id: string) {
  return and(eq(chats.id, id), eq(chats.orgId, orgId), eq(chats.userId, userId))
}

/** What a member wants to say, checked; null when it is malformed. */
export function parseMessage(orgId: string, body: unknown) {
  const input = (typeof body === "object" && body ? body : {}) as Record<
    string,
    unknown
  >
  const text = typeof input.text === "string" ? input.text.trim() : ""
  const files = input.files ?? []
  if (text.length > CHAT_TEXT_MAX || !Array.isArray(files)) return null
  if (files.length > CHAT_FILES_MAX || (!text && files.length === 0))
    return null

  const read = files.map((file): ChatFile | null => {
    const { key, name } = (file ?? {}) as Partial<ChatFile>
    return typeof key === "string" &&
      /\.(jpg|png|webp)$/.test(key) &&
      ownsKey(orgId, key)
      ? { key, name: typeof name === "string" ? name.slice(0, 100) : "" }
      : null
  })
  return read.every((file) => file !== null)
    ? { text, files: read as ChatFile[], saver: input.saver === true }
    : null
}

/** The member's own conversations, the last one first. */
export async function listChats({
  orgId,
  userId,
}: Member): Promise<ChatCard[]> {
  const rows = await getDb()
    .select()
    .from(chats)
    .where(and(eq(chats.orgId, orgId), eq(chats.userId, userId)))
    .orderBy(desc(chats.updatedAt))
    .limit(CHATS_SHOWN)
  return rows.map(({ id, title, updatedAt }) => ({
    id,
    title,
    updatedAt: updatedAt.getTime(),
  }))
}

async function toMessage(row: ChatMessageRow): Promise<ChatMessage> {
  const runId = row.status === "pending" ? row.runId : null
  return {
    id: row.id,
    role: row.role,
    text: row.text,
    files: row.files,
    plan: row.plan,
    status: row.status,
    error: row.error ?? undefined,
    credits: row.credits,
    ...(runId && {
      runId,
      publicAccessToken: await auth.createPublicToken({
        scopes: { read: { runs: [runId] } },
        expirationTime: "1h",
      }),
    }),
  }
}

export function listMessages(chatId: string) {
  return getDb()
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.chatId, chatId))
    .orderBy(asc(chatMessages.position))
}

/** Marks an answer as failed. It is not charged for. */
export async function failAnswer(id: string, reason: string) {
  console.error("The assistant failed", id, reason)
  await getDb()
    .update(chatMessages)
    .set({
      status: "error",
      error: "The assistant could not answer. Try again.",
    })
    .where(and(eq(chatMessages.id, id), eq(chatMessages.status, "pending")))
}

/** Settles an answer whose run ended, or never began, without saying so. */
async function reconcile(row: ChatMessageRow) {
  if (row.status !== "pending") return false
  try {
    if (!row.runId) {
      if (Date.now() - row.createdAt.getTime() < DISPATCH_GRACE_MS) return false
      await failAnswer(row.id, "It was never handed over.")
      return true
    }
    const run = await runs.retrieve(row.runId)
    if (!run.isCompleted || run.isSuccess) return false
    await failAnswer(row.id, run.error?.message ?? run.status)
    return true
  } catch (error) {
    console.error("Failed to look at the run of an answer", row.id, error)
    return false
  }
}

/** A conversation with all that was said, and made, in it. */
export async function getChat(
  member: Member,
  id: string
): Promise<Chat | undefined> {
  const [chat] = await getDb().select().from(chats).where(mine(member, id))
  if (!chat) return undefined

  const last = (await listMessages(id)).at(-1)
  if (last) await reconcile(last)
  const [messages, jobs] = await Promise.all([
    listMessages(id),
    listJobsFor(member.orgId, member.userId, "chatId", id),
  ])
  return {
    id,
    title: chat.title,
    messages: await Promise.all(messages.map(toMessage)),
    jobs,
  }
}

/**
 * Says something to the assistant, in a conversation or, without one, in a new
 * one, and has it answered. Returns the conversation and both messages, or
 * undefined when there is no such conversation.
 */
export async function say(
  member: Member,
  chatId: string | null,
  { text, files, saver }: { text: string; files: ChatFile[]; saver: boolean }
): Promise<{ id: string; messages: ChatMessage[] } | undefined> {
  const { orgId, userId } = member
  const db = getDb()
  if (chatId) {
    const [chat] = await db.select().from(chats).where(mine(member, chatId))
    if (!chat) return undefined
  }
  if ((await getBalance(orgId)) < ASSISTANT_MIN_CREDITS) {
    throw new ChatError(
      "Add credits to talk to the assistant.",
      "insufficient_credits"
    )
  }

  const id = chatId ?? crypto.randomUUID()
  const copies = await Promise.allSettled(
    files.map(async ({ key, name }) => ({
      key: await copyChatFile(key, { id, orgId }),
      name,
    }))
  )
  const kept = copies.flatMap((copy) =>
    copy.status === "fulfilled" ? [copy.value] : []
  )
  const undo = () => deleteObjects(kept.map(({ key }) => key))
  const failed = copies.find((copy) => copy.status === "rejected")
  if (failed) {
    await undo()
    throw failed.reason
  }

  let said: ChatMessageRow[]
  try {
    said = await db.transaction(async (tx) => {
      if (!chatId) {
        const line = text.replace(/\s+/g, " ")
        const title =
          line.length > TITLE_MAX
            ? `${line.slice(0, TITLE_MAX).replace(/\s\S*$/, "")}…`
            : line
        await tx
          .insert(chats)
          .values({ id, orgId, userId, title: title || "Pictures" })
      }
      // Locked, so that messages sent at once are looked at one by one.
      const [chat] = await tx
        .update(chats)
        .set({ updatedAt: new Date() })
        .where(mine(member, id))
        .returning({ id: chats.id })
      if (!chat) throw new ChatError("This conversation was deleted.")

      const [last] = await tx
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.chatId, id))
        .orderBy(desc(chatMessages.position))
        .limit(1)
      if (last?.status === "pending") {
        throw new ChatError("The assistant is still answering.")
      }
      const position = (last?.position ?? -1) + 1
      if (position >= CHAT_MESSAGES_MAX) {
        throw new ChatError("This conversation is full. Start a new one.")
      }
      return tx
        .insert(chatMessages)
        .values([
          { chatId: id, position, role: "user", text, files: kept },
          {
            chatId: id,
            position: position + 1,
            role: "assistant",
            text: "",
            status: "pending",
          },
        ])
        .returning()
    })
  } catch (error) {
    await undo()
    throw error
  }

  const [question, answer] = said.sort((a, b) => a.position - b.position)
  try {
    const handle = await tasks.trigger(
      "assistant-answer",
      { messageId: answer.id, saver },
      {
        tags: [orgId, userId],
        ttl: "5m",
        idempotencyKey: await idempotencyKeys.create(answer.id, {
          scope: "global",
        }),
      }
    )
    answer.runId = handle.id
    await db
      .update(chatMessages)
      .set({ runId: handle.id })
      .where(eq(chatMessages.id, answer.id))
  } catch (error) {
    // What was said stays, and can be said again.
    await failAnswer(answer.id, String(error))
    answer.status = "error"
    answer.error = "The assistant could not answer. Try again."
  }
  return {
    id,
    messages: [await toMessage(question), await toMessage(answer)],
  }
}

/** What an answer is written for: itself, whose it is, and all that was said. */
export async function loadAnswer(messageId: string) {
  const [found] = await getDb()
    .select({ answer: chatMessages, chat: chats })
    .from(chatMessages)
    .innerJoin(chats, eq(chats.id, chatMessages.chatId))
    .where(eq(chatMessages.id, messageId))
  if (!found || found.answer.status !== "pending") return undefined
  const messages = await listMessages(found.chat.id)
  return {
    ...found,
    before: messages.filter(({ position }) => position < found.answer.position),
  }
}

/** Stores an answer and charges for the tokens it took, together or not at all. */
export async function completeAnswer(
  {
    answer,
    chat,
  }: Pick<
    NonNullable<Awaited<ReturnType<typeof loadAnswer>>>,
    "answer" | "chat"
  >,
  { text, files, plan }: { text: string; files: ChatFile[]; plan: Plan | null },
  calls: AssistantCall[]
) {
  const charged = await getDb().transaction(async (tx) => {
    const [settled] = await tx
      .update(chatMessages)
      .set({ text, files, plan, status: "completed" })
      .where(
        and(eq(chatMessages.id, answer.id), eq(chatMessages.status, "pending"))
      )
      .returning({ id: chatMessages.id })
    // Deleted, or given up on, in the meantime.
    if (!settled) return null

    const credits = await chargeUsed(tx, {
      orgId: chat.orgId,
      userId: chat.userId,
      credits: toCredits(assistantUsd(calls)),
      description: "Assistant",
      key: `answer:${answer.id}`,
    })
    await tx
      .update(chatMessages)
      .set({ credits })
      .where(eq(chatMessages.id, answer.id))
    return credits
  })
  // Nothing points at what it found; the conversation may be gone.
  if (charged === null) await deleteObjects(files.map(({ key }) => key))
  return charged ?? 0
}

/** Deletes a conversation. What was made from it stays in the library. */
export async function deleteChat(member: Member, id: string) {
  const [deleted] = await getDb()
    .delete(chats)
    .where(mine(member, id))
    .returning({ id: chats.id })
  if (!deleted) return
  const files = await listObjects(chatPrefix({ id, orgId: member.orgId }))
  await deleteObjects(files.map(({ key }) => key))
}

/**
 * Reads which part of which plan a request is for. Undefined when it is for
 * none, null when the member has no such plan.
 */
export async function readPlanLink(member: Member, value: unknown) {
  if (value === undefined) return undefined
  const { id, item } = (value ?? {}) as Partial<Record<keyof PlanLink, unknown>>
  if (typeof id !== "string" || typeof item !== "string") return null
  if (!isUuid(id) || !isUuid(item)) return null

  const [found] = await getDb()
    .select({ id: chats.id })
    .from(chats)
    .innerJoin(chatMessages, eq(chatMessages.chatId, chats.id))
    .where(
      and(
        mine(member, id),
        sql`${chatMessages.plan} @> ${JSON.stringify({ items: [{ id: item }] })}::jsonb`
      )
    )
    .limit(1)
  return found ? { chatId: found.id, planItemId: item } : null
}
