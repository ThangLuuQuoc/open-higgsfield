import { eq } from "drizzle-orm"

import {
  getImageModel,
  getLipsyncModel,
  getSpeechModel,
  getVideoModel,
  getVideoUpscaleModel,
  EDIT_MODEL,
  IMAGE_UPSCALE,
  SOUND_MODELS,
} from "@/lib/catalog"
import { RETOUCH_TOOLS } from "@/lib/retouch"
import { getAdFormat, getProductMode } from "@/lib/studios"
import {
  InsufficientCreditsError,
  charge,
  getBalance,
  refund,
} from "@/lib/credits"
import { getDb, schema } from "@/lib/db"
import { ElementError } from "@/lib/elements"
import { readPlanLink } from "@/lib/chats"
import { FilmError } from "@/lib/films"
import { MontageError } from "@/lib/montages"
import {
  GENERATION_KINDS,
  creditCost,
  type GenerationKind,
  type GenerationSettings,
} from "@/lib/generation"
import {
  adoptFiles,
  deleteFiles,
  dispatch,
  listJobs,
  parseRequest,
  saveRunId,
  toJob,
} from "@/lib/generations"
import { requireMember } from "@/lib/server/session"
import { MissingFileError } from "@/lib/storage"

/** A part of a plan is made once, however often the button is pressed. */
class AlreadyMadeError extends Error {}

/** The line a generation gets in the credit ledger. */
function describe(settings: GenerationSettings) {
  switch (settings.kind) {
    case "video":
      return `Video · ${getVideoModel(settings.model)!.name}`
    case "video-edit":
      return `Edit video · ${EDIT_MODEL.name}`
    case "image":
      return `Image · ${getImageModel(settings.model)!.name}`
    case "audio":
      return `Voiceover · ${getSpeechModel(settings.model)!.name}`
    case "cinema":
      return "Cinema Studio"
    case "still":
      return "Cinema Studio · Still"
    case "lipsync":
      return `Lipsync Studio · ${getLipsyncModel(settings.model)!.name}`
    case "marketing":
      return `Marketing Studio · ${getAdFormat(settings.format)!.name}`
    case "product":
      return `Product Studio · ${getProductMode(settings.mode)!.name}`
    case "image-upscale":
      return `Upscale image · ${IMAGE_UPSCALE.name}`
    case "video-upscale":
      return `Upscale video · ${getVideoUpscaleModel(settings.model)!.name}`
    case "storyboard":
      return "Cinema Studio · Storyboard"
    case "film":
      return "Cinema Studio · Film"
    case "ad-ideas":
      return "Marketing Studio · Scripts"
    case "product-read":
      return "Marketing Studio · Product from a screenshot"
    case "image-retouch":
    case "video-retouch": {
      const tool = RETOUCH_TOOLS.find(({ id }) => id === settings.tool)!
      const media = settings.kind === "image-retouch" ? "Image" : "Video"
      return `${media} edit · ${tool.name}`
    }
    case "soundtrack":
      return "Video edit · Add sound"
    case "captions":
      return "Video edit · Captions"
    case "montage-script":
      return settings.part === "sample"
        ? "Marketing Studio · Sample ad"
        : "Marketing Studio · Montage script"
    case "montage":
      return "Marketing Studio · Montage"
    case "music":
      return `Music · ${SOUND_MODELS.music.name}`
    case "sound-effect":
      return `Sound effect · ${SOUND_MODELS["sound-effect"].name}`
  }
}

/** The organization's generations of one kind, newest first. */
export async function GET(request: Request) {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  const kind = new URL(request.url).searchParams.get("kind")
  if (!GENERATION_KINDS.includes(kind as GenerationKind)) {
    return Response.json({ error: "Unknown kind." }, { status: 400 })
  }

  return Response.json({
    jobs: await listJobs(member.orgId, member.userId, kind as GenerationKind),
  })
}

/**
 * Charges the organization, records the generation, hands it to its
 * Trigger.dev task and returns straight away with the job to follow.
 */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error
  const { userId, orgId } = member

  const body = await request.json().catch(() => null)
  let parsed
  let planned
  try {
    parsed = await parseRequest(orgId, body)
    planned = await readPlanLink(member, body?.plan)
  } catch (error) {
    const code =
      error instanceof ElementError
        ? "elements"
        : error instanceof FilmError
          ? "film"
          : error instanceof MontageError
            ? "montage"
            : null
    if (!code) throw error
    const { message } = error as Error
    return Response.json({ error: message, code }, { status: 409 })
  }
  if (!parsed) {
    return Response.json({ error: "Invalid settings." }, { status: 400 })
  }
  if (planned === null) {
    return Response.json(
      { error: "That plan is gone. Reload the conversation." },
      { status: 409 }
    )
  }

  const { settings: asked, ...links } = parsed
  const credits = creditCost(asked)
  const db = getDb()
  const insufficient = (error: InsufficientCreditsError) =>
    Response.json(
      { error: error.message, code: "insufficient_credits" },
      { status: 402 }
    )

  // The charge below checks this again, and has the last word. Here it only
  // saves copying files for a generation that cannot start.
  const balance = await getBalance(orgId)
  if (balance < credits) {
    return insufficient(new InsufficientCreditsError(balance, credits))
  }

  const id = crypto.randomUUID()
  let settings: GenerationSettings
  try {
    settings = await adoptFiles({ id, orgId }, asked)
  } catch (error) {
    if (error instanceof MissingFileError) {
      return Response.json(
        {
          error:
            "A file this uses is no longer stored. Remove it and add it again.",
        },
        { status: 409 }
      )
    }
    console.error("Failed to copy the references of a generation", error)
    return Response.json(
      { error: "Could not start the generation. You were not charged." },
      { status: 502 }
    )
  }
  const dropFiles = () => deleteFiles({ id, orgId, outputs: [], settings })

  let created
  try {
    // The charge and the generation commit together or not at all.
    created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(schema.generations)
        .values({
          id,
          orgId,
          userId,
          kind: settings.kind,
          settings,
          credits,
          ...links,
          ...planned,
        })
        .onConflictDoNothing({ target: schema.generations.planItemId })
        .returning()
      if (!row) throw new AlreadyMadeError()
      await charge(tx, {
        orgId,
        userId,
        generationId: row.id,
        credits,
        description: describe(settings),
      })
      return row
    })
  } catch (error) {
    await dropFiles()
    if (error instanceof InsufficientCreditsError) return insufficient(error)
    if (error instanceof AlreadyMadeError) {
      return Response.json(
        { error: "This part of the plan was already started." },
        { status: 409 }
      )
    }
    console.error("Failed to record generation", error)
    return Response.json(
      { error: "Could not start the generation." },
      { status: 500 }
    )
  }

  let runId
  try {
    runId = await dispatch(created)
  } catch (error) {
    console.error("Failed to start generation", error)
    // Nothing is running for this row: give the credits back and drop it,
    // together. If the handover did go through, its run finds no row and stops.
    await db
      .transaction(async (tx) => {
        await refund(created, tx)
        await tx
          .delete(schema.generations)
          .where(eq(schema.generations.id, created.id))
      })
      .then(dropFiles)
      .catch((error) => console.error("Failed to undo generation", error))
    return Response.json(
      { error: "Could not start the generation. You were not charged." },
      { status: 502 }
    )
  }

  // The run exists from here on, so the generation stays recorded and charged
  // whatever else goes wrong; the task settles it when the run ends.
  await saveRunId(created.id, runId)
  const job = await toJob({ ...created, runId }).catch((error) => {
    console.error("Failed to create a run token", error)
    // Without a token the browser cannot follow the run, only reload the job.
    return toJob(created)
  })

  return Response.json({ job })
}
