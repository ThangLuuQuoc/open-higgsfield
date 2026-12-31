import {
  isStepCount,
  jsonSchema,
  streamText,
  tool,
  type LanguageModel,
  type ModelMessage,
} from "ai"
import { AbortTaskRunError, metadata, task } from "@trigger.dev/sdk"
import { log } from "./log"

import { ANSWER_KEY, type ChatFile, type Plan } from "@/lib/assistant"
import { CAST, getCastMember } from "@/lib/cast"
import { ASSISTANT_MODEL } from "@/lib/catalog"
import { completeAnswer, failAnswer, loadAnswer } from "@/lib/chats"
import { getBalance } from "@/lib/credits"
import { ElementError, castElement, listElements } from "@/lib/elements"
import { creditCost, filesOf, type Job } from "@/lib/generation"
import { listJobsFor, listLibrary } from "@/lib/generations"
import { mediaOf } from "@/lib/media"
import { quoteProduct, readLink } from "@/lib/product"
import { ProductError, importProduct } from "@/lib/server/product-import"
import { chatPrefix, putObject } from "@/lib/storage"
import { INSTRUCTIONS, describeState } from "@/src/trigger/assistant-brief"
import {
  PROPOSAL,
  planCredits,
  toPlan,
  type Pictures,
} from "@/src/trigger/assistant-plan"
import { referenceFile, reportStep, toSee } from "@/src/trigger/shared"

type AnswerPayload = {
  messageId: string
  /** Whether the member wants the cheapest of everything. */
  saver?: boolean
}

/** What reading a product's page gives: its photos by name, or why not. */
type PageRead = { product: string; photos: string[] } | { problem: string }

/** How often it may use a tool, or think again, for one answer. */
const STEPS_MAX = 8
/** How many of the last pictures it is shown; it knows the others by name. */
const PICTURES_SHOWN = 6
/** How many pictures a search of the library brings up. */
const FOUND_MAX = 12

const WORDS_MAX = 200

/** What a result is called: short, and the same in every answer. */
function nameOf(job: Pick<Job, "id">, output: number) {
  return `made-${job.id.slice(0, 8)}-${output + 1}`
}

/** The same name, from the key of the result. */
function nameOfKey(key: string) {
  const [, id, output] =
    /^generations\/[^/]+\/([^/]+)\/(\d+)\.\w+$/.exec(key) ?? []
  return id && nameOf({ id }, Number(output))
}

/** Every address in what the member wrote. */
function linksIn(texts: string[]) {
  return texts
    .flatMap((text) => text.match(/\S+\.\S+/g) ?? [])
    .flatMap((word) => readLink(word.replace(/[),.;!?"'”’]+$/, ""))?.href ?? [])
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadAnswer>>>

/**
 * Writes one answer. Nothing it can do costs the member anything but the
 * answer itself: what it wants made is only written down, as a plan.
 */
export async function writeAnswer(
  { chat, before }: Pick<Loaded, "chat" | "before">,
  {
    model,
    saver = false,
    onStep,
    onText,
  }: {
    model: LanguageModel
    saver?: boolean
    onStep: (step: string) => void
    /** Given all there is of the answer so far, each time there is more. */
    onText: (text: string) => void
  }
) {
  const { orgId, userId } = chat
  const [saved, jobs, balance] = await Promise.all([
    listElements(orgId),
    listJobsFor(orgId, userId, "chatId", chat.id),
    getBalance(orgId),
  ])

  let elements = saved
  const pictures: Pictures = new Map()
  const callable = () =>
    elements.forEach(({ name, images }) => pictures.set(`@${name}`, images[0]))
  callable()
  const files = before.flatMap((message) => message.files)
  files.forEach(({ key }, index) => pictures.set(`file-${index + 1}`, key))
  const offer = (job: Job) => {
    if (job.status !== "completed" || mediaOf(job.settings.kind) !== "image") {
      return []
    }
    return job.outputs.map(({ key }, output) => {
      pictures.set(nameOf(job, output), key)
      return nameOf(job, output)
    })
  }
  jobs.forEach(offer)
  // What it found in the library for an earlier plan, to go on with.
  for (const { plan } of before) {
    for (const key of plan?.items.flatMap((item) => filesOf(item.settings)) ??
      []) {
      const name = nameOfKey(key)
      if (name) pictures.set(name, key)
    }
  }
  const names = new Map([...pictures].map(([name, key]) => [key, name]))

  /** What the answer comes with, besides its words. */
  const found: ChatFile[] = []
  let plan: Plan | null = null

  const asked = before.filter(({ role }) => role === "user")
  const links = linksIn(asked.map(({ text }) => text))

  /**
   * Runs a tool. What goes wrong on our side is for the log: the assistant
   * would pass it on.
   */
  const attempt =
    <Input, Output>(
      step: string,
      run: (input: Input, stopped?: AbortSignal) => Promise<Output>
    ) =>
    async (input: Input, { abortSignal }: { abortSignal?: AbortSignal }) => {
      onStep(step)
      try {
        return await run(input, abortSignal)
      } catch (error) {
        if (error instanceof ProductError || error instanceof ElementError) {
          return { problem: error.message }
        }
        log.error("A tool of the assistant failed", { step, error })
        return { problem: "That does not work right now." }
      }
    }

  const tools = {
    read_product_page: tool({
      description:
        "Reads a product from a link the member gave: its name, what it is, and photos of it.",
      inputSchema: jsonSchema<{ url: string }>({
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"],
      }),
      execute: attempt<{ url: string }, PageRead>(
        "Reading the page",
        async ({ url }, stopped) => {
          const link = readLink(url)
          // A page or a list could name an address too, to have it called.
          if (!link || !links.includes(link.href)) {
            return { problem: "Only a link the member wrote can be read." }
          }
          const { product, photos } = await importProduct(
            link,
            stopped ?? new AbortController().signal
          )
          const names: string[] = []
          for (const photo of photos) {
            const key = `${chatPrefix(chat)}${crypto.randomUUID()}.jpg`
            await putObject(key, photo, "image/jpeg")
            found.push({ key, name: product.name.slice(0, 100) })
            const name = `file-${files.length + found.length}`
            pictures.set(name, key)
            names.push(name)
          }
          return { product: quoteProduct(product), photos: names }
        }
      ),
      // Shops put logos and banners among the photos, so it has to look.
      toModelOutput: async ({ output }: { output: PageRead }) => {
        if (!("photos" in output)) {
          return { type: "json" as const, value: output }
        }
        const shown = await Promise.all(
          output.photos.map(async (name) => {
            const file = toSee(await referenceFile(pictures.get(name)!))
            return [
              { type: "text" as const, text: `${name}:` },
              {
                type: "file" as const,
                mediaType: "image/jpeg",
                data:
                  file instanceof URL
                    ? { type: "url" as const, url: file }
                    : { type: "data" as const, data: file },
              },
            ]
          })
        )
        return {
          type: "content" as const,
          value: [
            { type: "text" as const, text: output.product },
            ...shown.flat(),
          ],
        }
      },
    }),
    find_pictures: tool({
      description:
        "Searches the library of the organization for pictures by the words of their prompt. An empty search gives the latest.",
      inputSchema: jsonSchema<{ words: string }>({
        type: "object",
        properties: { words: { type: "string" } },
        required: ["words"],
      }),
      execute: attempt("Looking in your library", async ({ words }) => {
        const { jobs } = await listLibrary(orgId, userId, {
          media: "image",
          query: words.trim().slice(0, WORDS_MAX),
        })
        return jobs
          .filter(({ status }) => status === "completed")
          .slice(0, FOUND_MAX)
          .map((job) => ({
            pictures: offer(job),
            prompt: job.settings.prompt.slice(0, 200),
          }))
      }),
    }),
    add_person: tool({
      description:
        "Saves one of the ready-made people as a character, so that a prompt can call them with @. Free.",
      inputSchema: jsonSchema<{ id: string }>({
        type: "object",
        properties: {
          id: { type: "string", enum: CAST.map(({ id }) => id) },
        },
        required: ["id"],
      }),
      execute: attempt("Adding a character", async ({ id }) => {
        const person = getCastMember(id)
        if (!person) return { problem: "There is no such person." }
        const { name } = await castElement(orgId, userId, person)
        elements = await listElements(orgId)
        callable()
        return { saved: `@${name}` }
      }),
    }),
    propose_plan: tool({
      description:
        "Shows the member a plan of what to make, with the price of each part. It starts nothing. Only the last plan of an answer is shown.",
      inputSchema: PROPOSAL,
      execute: attempt("Putting the plan together", async (proposal) => {
        const proposed = await toPlan(
          orgId,
          proposal,
          pictures,
          elements,
          saver
        )
        if (!proposed.plan) {
          return { shown: false, problems: proposed.problems }
        }
        plan = proposed.plan
        return {
          shown: true,
          credits: proposed.plan.items.map(({ settings }) =>
            creditCost(settings)
          ),
          total: planCredits(proposed.plan),
          balance,
        }
      }),
    }),
  }

  let failure: unknown
  const result = streamText({
    model,
    instructions: `${INSTRUCTIONS}\n\n${describeState({
      elements,
      files: files.map(({ name }, index) => ({
        name: `file-${index + 1}`,
        label: name,
      })),
      messages: before,
      jobs,
      nameOf,
      pictureName: (key) => names.get(key),
      balance,
      saver,
    })}`,
    messages: await toMessages(before),
    tools,
    stopWhen: isStepCount(STEPS_MAX),
    reasoning: "low",
    maxOutputTokens: 8000,
    onError: ({ error }) => {
      failure = error
    },
  })

  let written = ""
  for await (const part of result.textStream) {
    written += part
    onText(written)
  }
  let steps
  try {
    steps = await result.steps
  } catch (error) {
    throw failure ?? error
  }
  if (failure) throw failure

  const text = steps
    .map((step) => step.text.trim())
    .filter(Boolean)
    .join("\n\n")
  if (!text && !plan) throw new Error("The answer was empty.")
  return {
    // Assigned in a tool, which TypeScript does not follow.
    answer: { text, files: found, plan: plan as Plan | null },
    calls: steps.map(({ usage }) => ({
      read: usage.inputTokens ?? 0,
      readAgain: usage.inputTokenDetails?.cacheReadTokens ?? 0,
      written: usage.outputTokens ?? 0,
    })),
  }
}

/** The conversation as the model reads it, with the last pictures to look at. */
async function toMessages(before: Loaded["before"]): Promise<ModelMessage[]> {
  const total = before.reduce((sum, { files }) => sum + files.length, 0)
  let number = 0
  const messages: ModelMessage[] = []

  for (const { role, text, files, plan } of before) {
    const named = files.map(({ key }) => ({ key, name: `file-${++number}` }))
    if (role === "assistant") {
      // One that failed said nothing.
      const said = text || (plan && `I proposed "${plan.title}".`)
      if (said) messages.push({ role, content: said })
      continue
    }
    const shown = await Promise.all(
      named
        .filter(({ name }) => Number(name.slice(5)) > total - PICTURES_SHOWN)
        .map(async ({ key, name }) => [
          { type: "text" as const, text: `${name}:` },
          { type: "image" as const, image: toSee(await referenceFile(key)) },
        ])
    )
    messages.push({
      role,
      content: [
        { type: "text", text: text || "I added these pictures." },
        ...shown.flat(),
      ],
    })
  }
  return messages
}

/** The assistant: writes one answer of a conversation. */
export const assistantAnswerTask = task({
  id: "assistant-answer",
  // Another try would be paid for again; the member can ask again.
  retry: { maxAttempts: 1 },
  maxDuration: 300,
  onFailure: async ({
    payload,
    error,
  }: {
    payload: AnswerPayload
    error: unknown
  }) => {
    await failAnswer(
      payload.messageId,
      error instanceof Error ? error.message : String(error)
    )
  },
  run: async ({ messageId, saver }: AnswerPayload) => {
    const loaded = await loadAnswer(messageId)
    if (!loaded) throw new AbortTaskRunError("There is nothing to answer.")

    reportStep("Thinking")
    const { answer, calls } = await writeAnswer(loaded, {
      model: ASSISTANT_MODEL.id,
      saver,
      onStep: reportStep,
      // Not a stream of its own: one that loses its connection ends the run.
      onText: (text) => metadata.set(ANSWER_KEY, text),
    })
    const credits = await completeAnswer(loaded, answer, calls)
    log.info("Answered", {
      calls,
      credits,
      planned: answer.plan?.items.length,
    })
    return { messageId, credits }
  },
})
