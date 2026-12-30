import {
  experimental_getVideoStatus as getVideoStatus,
  experimental_startVideo as startVideo,
} from "ai"
import { createWriteStream } from "node:fs"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream } from "node:stream/web"
import { AbortTaskRunError, metadata, wait } from "@trigger.dev/sdk"
import { log } from "./log"
import { and, eq, isNull } from "drizzle-orm"
import sharp from "sharp"

import { getDb, schema } from "@/lib/db"
import type { GenerationRow, StoredOutput } from "@/lib/db/schema"
import type { GenerationSettings } from "@/lib/generation"
import { deleteFiles, failGeneration } from "@/lib/generations"
import { readClipInfo } from "@/lib/mp4"
import { deleteObject, outputKey, putObject, signUrl } from "@/lib/storage"
import {
  generateVideoWithAutoVeo,
  isAutoVeoEnabled,
} from "@/src/trigger/autoveo"

/** Every generation task is triggered with just the row to work on. */
export type GenerationPayload = { generationId: string }

/** Long enough that the run is suspended (and unbilled) between checks. */
const POLL_INTERVAL_SECONDS = 10
/** Wall-clock limit on one video, waits included. */
const VIDEO_TIMEOUT_MS = 30 * 60 * 1000
/** Provider links to our references must outlive the longest generation. */
const REFERENCE_LINK_TTL = 2 * 60 * 60

export async function loadGeneration(id: string) {
  const [row] = await getDb()
    .select()
    .from(schema.generations)
    .where(eq(schema.generations.id, id))

  // The member removed it before the run started. Stopping here fails the
  // run, which refunds a row that was kept and does nothing for one that was not.
  if (!row || row.removedAt) {
    throw new AbortTaskRunError("The generation was removed.")
  }
  return row
}

/** Tells the browser, through run metadata, which step the run is on. */
export function reportStep(step: string) {
  metadata.set("step", step)
}

/** A link a model provider can fetch one of our stored references from. */
export function referenceUrl(key: string) {
  return signUrl(key, { expiresIn: REFERENCE_LINK_TTL })
}

/** Whether files are kept on this machine, where no provider can fetch them. */
function storedHere() {
  const endpoint = process.env.AWS_ENDPOINT_URL
  return (
    !!endpoint &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(endpoint).hostname)
  )
}

/**
 * One of our stored references for a provider: a link, or else the file. AI
 * Gateway takes 300 KB of files with a video request, so an image goes small.
 * A clip cannot go that way at all: the models only take a link to one.
 */
export async function referenceFile(key: string): Promise<string | Uint8Array> {
  if (!storedHere()) return referenceUrl(key)
  if (/\.(mp4|mov)$/.test(key)) {
    throw new AbortTaskRunError(
      "Working from a clip needs file storage on the Internet, and this one is only on this machine. Point AWS_ENDPOINT_URL at one the models can reach."
    )
  }
  return sharp(await readReference(key))
    .rotate()
    .resize(640, 640, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 80 })
    .toBuffer()
}

/** The same for a language model, which takes a link as a `URL`. */
export function toSee(file: string | Uint8Array) {
  return typeof file === "string" ? new URL(file) : file
}

/** Reference images as the video models take them, saying what they are. */
export function referenceImages(keys: string[]) {
  return Promise.all(
    keys.map(async (key) => ({
      data: await referenceFile(key),
      mediaType: storedHere()
        ? "image/jpeg"
        : `image/${key.slice(key.lastIndexOf(".") + 1).replace("jpg", "jpeg")}`,
    }))
  )
}

/**
 * The duration to ask Seedance for when it works on a clip: it takes no other,
 * and makes the new clip about as long as the one it is made from.
 */
export const AS_LONG_AS_THE_CLIP = -1

/** One of our stored references, read into memory. */
export async function readReference(key: string) {
  const response = await fetch(await referenceUrl(key))
  if (!response.ok) {
    throw new AbortTaskRunError("A file this works from could not be read.")
  }
  return new Uint8Array(await response.arrayBuffer())
}

/** Saves one of our stored files on this machine; false when it is gone. */
export async function saveReference(key: string, path: string) {
  const response = await fetch(await referenceUrl(key))
  if (!response.ok || !response.body) return false
  await pipeline(
    Readable.fromWeb(response.body as ReadableStream),
    createWriteStream(path)
  )
  return true
}

/** Shared `onFailure`: record the error and give the credits back. */
export async function settleFailure({
  payload,
  error,
}: {
  payload: GenerationPayload
  error: unknown
}) {
  await failGeneration(
    payload.generationId,
    error instanceof Error ? error.message : "The generation failed."
  )
}

export type GeneratedFile = { body: Uint8Array; contentType: string }

function sizeOf({ body, contentType }: GeneratedFile) {
  const clip = contentType.startsWith("video/") ? readClipInfo(body) : null
  return clip ? { width: clip.width, height: clip.height } : undefined
}

/**
 * Copies the results into the bucket and marks the generation completed. The
 * generation is already paid for by now, so each upload tries a few times.
 * What is no file, such as a text, is kept in its `settings`.
 */
export async function completeGeneration(
  row: GenerationRow,
  files: GeneratedFile[],
  settings: GenerationSettings = row.settings
) {
  const outputs: StoredOutput[] = files.map((file, index) => ({
    key: outputKey(row.orgId, row.id, index, file.contentType),
    contentType: file.contentType,
    // Making a clip larger is priced by what it measures.
    size: sizeOf(file),
  }))
  // Nothing points at the files until the row does, so they are removed here
  // whenever the row will not: a failed batch, or a removed generation.
  const discard = () =>
    Promise.all(
      outputs.map((output) =>
        deleteObject(output.key).catch((error) =>
          log.error("Failed to delete a stored result", { key: output.key, error })
        )
      )
    )

  try {
    for (const [index, file] of files.entries()) {
      for (let attempt = 1; ; attempt++) {
        try {
          await putObject(outputs[index].key, file.body, file.contentType)
          break
        } catch (error) {
          if (attempt === 3) throw error
          log.warn("Storing a result failed, retrying", { error, attempt })
          await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
        }
      }
    }
  } catch (error) {
    await discard()
    throw error
  }

  const db = getDb()
  const updated = await db
    .update(schema.generations)
    .set({ status: "completed", outputs, settings, completedAt: new Date() })
    .where(
      and(eq(schema.generations.id, row.id), isNull(schema.generations.removedAt))
    )
    .returning({ id: schema.generations.id })

  // The member removed the generation while it was running: drop the result
  // and the row that was kept for the run.
  if (updated.length === 0) {
    await deleteFiles({ ...row, outputs })
    await db.delete(schema.generations).where(eq(schema.generations.id, row.id))
  }

  return { generationId: row.id, outputs: outputs.length }
}

type ProviderVideo =
  | { type: "url"; url: string }
  | { type: "base64"; data: string; mediaType: string }

/** Reads the finished video into memory, whichever way the provider sent it. */
async function readVideo(video: ProviderVideo): Promise<GeneratedFile> {
  if (video.type === "base64") {
    return {
      body: Buffer.from(video.data, "base64") as Uint8Array,
      contentType: video.mediaType,
    }
  }

  const response = await fetch(video.url)
  if (!response.ok) {
    throw new Error(`Downloading the video failed with ${response.status}.`)
  }
  // Some hosts serve any file as plain bytes. The type decides the stored
  // file's extension, and with it whether the clip can be worked on again.
  const contentType = response.headers.get("content-type")
  return {
    body: new Uint8Array(await response.arrayBuffer()),
    contentType: contentType?.startsWith("video/") ? contentType : "video/mp4",
  }
}

/**
 * Generates one video on AI Gateway (or via the local AutoVeo / Google Flow
 * ACP bridge when `VIDEO_PROVIDER=autoveo`): starts the job, then checks on it
 * until the provider reports a result. The run is suspended between checks.
 */
export async function generateVideo(
  request: Parameters<typeof startVideo>[0] & { model: string },
  timeoutMs = VIDEO_TIMEOUT_MS
): Promise<GeneratedFile> {
  if (isAutoVeoEnabled()) {
    if (request.model.startsWith("topaz/")) {
      if (!process.env.AI_GATEWAY_API_KEY?.trim()) {
        throw new AbortTaskRunError(
          "Topaz video upscale requires AI_GATEWAY_API_KEY (AutoVeo Flow only generates videos from prompts)."
        )
      }
    } else {
      return generateVideoWithAutoVeo(request, timeoutMs)
    }
  }

  const { operation, warnings } = await startVideo(request)
  log.info("Video generation started", { operation })
  // A setting the provider ignores can change what it makes, and what it bills.
  if (warnings.length > 0) {
    log.warn("The provider ignored a setting", { model: request.model, warnings })
  }

  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    await wait.for({ seconds: POLL_INTERVAL_SECONDS })

    let result: Awaited<ReturnType<typeof getVideoStatus>>
    try {
      result = await getVideoStatus(request.model, { operation })
    } catch (error) {
      // A failed check is retried on the next tick rather than failing the run.
      log.warn("Video status check failed", { error })
      continue
    }

    if (result.status === "pending") continue
    if (result.status === "error") throw new AbortTaskRunError(result.error)

    const video = result.videos[0]
    if (video?.type !== "url" && video?.type !== "base64") {
      throw new AbortTaskRunError(
        "The generation finished without a playable video."
      )
    }

    // The provider-hosted link expires, so the bytes are read right away.
    for (let attempt = 1; ; attempt++) {
      try {
        return await readVideo(video)
      } catch (error) {
        if (attempt === 3) throw error
        log.warn("Reading the video failed, retrying", { error, attempt })
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
      }
    }
  }

  throw new AbortTaskRunError("The generation timed out.")
}
