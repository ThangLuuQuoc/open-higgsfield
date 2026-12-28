import { getBalance } from "@/lib/credits"
import {
  UPLOAD_TTL_MS,
  extensionFor,
  listObjects,
  putObject,
  uploadPrefix,
} from "@/lib/storage"

const MB = 1024 * 1024

/**
 * What one organization may hold at a time. Uploads expire after a day (see
 * the `sweep-uploads` task), so this is also the most it can add in a day.
 */
const QUOTA = { bytes: 2048 * MB, files: 200 }

/** Answers why an organization may not store these files, or null if it may. */
export async function refuseUploads(orgId: string, sizes: number[]) {
  // Storage is paid for by generations, so an organization that cannot
  // start one has no use for a reference, and no allowance to store it.
  if ((await getBalance(orgId)) <= 0) {
    return Response.json(
      {
        error: "Add credits to upload references.",
        code: "insufficient_credits",
      },
      { status: 402 }
    )
  }

  const expired = Date.now() - UPLOAD_TTL_MS
  // Expired files are on their way out and do not count.
  const stored = (await listObjects(uploadPrefix(orgId))).filter(
    (object) => object.modifiedAt.getTime() > expired
  )
  const bytes = [...stored.map(({ size }) => size), ...sizes].reduce(
    (total, size) => total + size,
    0
  )
  if (stored.length + sizes.length > QUOTA.files || bytes > QUOTA.bytes) {
    return Response.json(
      {
        error:
          "Your organization has reached its limit for reference uploads. They clear a day after they are added.",
      },
      { status: 429 }
    )
  }
  return null
}

/** Stores a file among the organization's uploads and returns its key. */
export async function storeUpload(
  orgId: string,
  body: Uint8Array,
  contentType: string
) {
  const key = `${uploadPrefix(orgId)}${crypto.randomUUID()}.${extensionFor(contentType)}`
  await putObject(key, body, contentType)
  return key
}
