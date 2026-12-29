import type { experimental_startVideo as startVideo } from "ai"
import { AbortTaskRunError, wait } from "@trigger.dev/sdk"
import { log } from "./log"

import { reportStep, type GeneratedFile } from "@/src/trigger/shared"

type VideoRequest = Parameters<typeof startVideo>[0] & { model: string }

type AutoVeoJobCreated = {
  jobId?: string
  error?: string
  settings?: { model?: string; aspect?: string; outputs?: number }
}

type AutoVeoJobState = {
  jobId: string
  status: "dispatched" | "generating" | "done" | "error" | "blocked" | "cancelled"
  progress: number
  phase?: string
  error?: string
  media: {
    name: string
    mediaType: "video" | "image"
    url: string
    bytes?: number
  }[]
}

const POLL_SECONDS = 5
const DEFAULT_AUTOVEO_URL = "http://127.0.0.1:5174"
const DEFAULT_AUTOVEO_MODEL = "Veo 3.1 - Lite"

/** True when video tasks should route through the local AutoVeo / Google Flow ACP bridge. */
export function isAutoVeoEnabled() {
  return process.env.VIDEO_PROVIDER?.trim().toLowerCase() === "autoveo"
}

function autoVeoConfig() {
  const baseUrl = (process.env.AUTOVEO_URL?.trim() || DEFAULT_AUTOVEO_URL).replace(
    /\/+$/,
    ""
  )
  const token = process.env.AUTOVEO_AGENT_TOKEN?.trim()
  if (!token) {
    throw new AbortTaskRunError(
      "AUTOVEO_AGENT_TOKEN is missing in .env.local. Copy the token from AutoVeo/.data/agent-token.txt."
    )
  }
  const userId = process.env.AUTOVEO_USER_ID?.trim() || "default"
  const model = process.env.AUTOVEO_MODEL?.trim() || DEFAULT_AUTOVEO_MODEL
  return { baseUrl, token, userId, model }
}

/** Flow supports 16:9 and 9:16; portrait shapes map to 9:16, everything else to 16:9. */
function flowAspect(aspectRatio?: string): "16:9" | "9:16" {
  return aspectRatio === "9:16" || aspectRatio === "3:4" ? "9:16" : "16:9"
}

function promptTextOf(prompt: VideoRequest["prompt"]): string {
  if (typeof prompt === "string") return prompt.trim()
  return (prompt?.text ?? "").trim()
}

async function cancelAutoVeoJob(baseUrl: string, token: string, jobId: string) {
  try {
    await fetch(`${baseUrl}/api/agent/jobs/${encodeURIComponent(jobId)}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch (error) {
    log.warn("Cancelling timed-out AutoVeo job failed", { jobId, error })
  }
}

/**
 * Generates one text-to-video clip through the local AutoVeo ACP server + Chrome Extension
 * on Google Flow (1 tab, 1 account, outputs=1, default model `Veo 3.1 - Lite`).
 * Rejects requests that include input images, frames, or reference clips so credits are
 * refunded immediately instead of producing an unrelated clip.
 */
export async function generateVideoWithAutoVeo(
  request: VideoRequest,
  timeoutMs: number
): Promise<GeneratedFile> {
  const hasVisualAttachments =
    typeof request.prompt !== "string" ||
    Boolean(request.frameImages?.length) ||
    Boolean(request.inputReferences?.length)

  if (hasVisualAttachments) {
    throw new AbortTaskRunError(
      "AutoVeo Flow bridge currently supports text-to-video only. Requests with input images, start/end frames, @elements references, Lipsync portraits, or video edits are rejected so your credits are refunded."
    )
  }

  const { baseUrl, token, userId, model } = autoVeoConfig()
  const prompt = promptTextOf(request.prompt)
  if (!prompt) {
    throw new AbortTaskRunError(
      "AutoVeo requires a text prompt to generate a video on Google Flow."
    )
  }

  const aspect = flowAspect(request.aspectRatio)
  const authHeaders = { Authorization: `Bearer ${token}` }

  let createRes: Response
  try {
    createRes = await fetch(`${baseUrl}/api/agent/jobs`, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
        "X-User-Id": userId,
      },
      body: JSON.stringify({
        prompt,
        settings: { model, aspect, outputs: 1 },
        timeoutMs,
      }),
    })
  } catch (error) {
    throw new AbortTaskRunError(
      `Cannot connect to AutoVeo ACP server at ${baseUrl}. Run "npm run dev:server" in AutoVeo and connect the Chrome Extension. (${error instanceof Error ? error.message : String(error)})`
    )
  }

  const created = (await createRes
    .json()
    .catch(() => ({}))) as AutoVeoJobCreated

  if (!createRes.ok || !created.jobId) {
    throw new AbortTaskRunError(
      created.error ||
        `AutoVeo rejected the job with HTTP ${createRes.status}. Check AUTOVEO_AGENT_TOKEN, make sure the Chrome Extension is connected, and open a signed-in Google Flow tab.`
    )
  }

  const { jobId } = created
  log.info("AutoVeo Flow job dispatched", {
    jobId,
    flowModel: model,
    aspect,
    requestedModel: request.model,
  })
  reportStep("Queued on Google Flow")

  const deadline = Date.now() + timeoutMs
  let lastProgress = -1

  while (Date.now() < deadline) {
    await wait.for({ seconds: POLL_SECONDS })

    let state: AutoVeoJobState
    try {
      const pollRes = await fetch(
        `${baseUrl}/api/agent/jobs/${encodeURIComponent(jobId)}`,
        { headers: authHeaders }
      )
      if (!pollRes.ok) {
        log.warn("AutoVeo status check returned non-200", {
          jobId,
          status: pollRes.status,
        })
        continue
      }
      state = (await pollRes.json()) as AutoVeoJobState
    } catch (error) {
      log.warn("AutoVeo status check failed, retrying", { jobId, error })
      continue
    }

    if (state.status === "dispatched" || state.status === "generating") {
      if (state.progress > 0 && state.progress !== lastProgress) {
        lastProgress = state.progress
        reportStep(`Generating on Google Flow (${state.progress}%)`)
      }
      continue
    }

    if (
      state.status === "blocked" ||
      state.status === "error" ||
      state.status === "cancelled"
    ) {
      throw new AbortTaskRunError(
        state.error || "Google Flow blocked, cancelled, or failed this generation."
      )
    }

    if (state.status === "done") {
      const first = state.media[0]
      if (!first) {
        throw new AbortTaskRunError(
          "Google Flow finished without returning any media."
        )
      }
      if (first.mediaType === "image") {
        throw new AbortTaskRunError(
          "Google Flow generated an image instead of a video. Describe clear motion in the prompt and try again."
        )
      }

      for (let attempt = 1; ; attempt++) {
        try {
          const fileRes = await fetch(
            `${baseUrl}/api/agent/jobs/${encodeURIComponent(jobId)}/file`,
            { headers: authHeaders }
          )
          if (!fileRes.ok) {
            throw new Error(
              `AutoVeo media file endpoint answered HTTP ${fileRes.status}.`
            )
          }
          const contentType = fileRes.headers.get("content-type")
          return {
            body: new Uint8Array(await fileRes.arrayBuffer()),
            contentType: contentType?.startsWith("video/")
              ? contentType
              : "video/mp4",
          }
        } catch (error) {
          if (attempt === 3) {
            throw new AbortTaskRunError(
              `AutoVeo finished the video on Flow, but downloading the MP4 bytes failed: ${error instanceof Error ? error.message : String(error)}`
            )
          }
          log.warn("Reading MP4 from AutoVeo failed, retrying", {
            jobId,
            attempt,
            error,
          })
          await new Promise((resolve) => setTimeout(resolve, attempt * 2000))
        }
      }
    }
  }

  await cancelAutoVeoJob(baseUrl, token, jobId)
  throw new AbortTaskRunError(
    "AutoVeo Google Flow generation timed out and was cancelled."
  )
}
