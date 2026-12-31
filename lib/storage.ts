import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

let client: S3Client | undefined

/** The Railway bucket, an S3-compatible store. Credentials come from AWS_* env. */
function getClient() {
  return (client ??= new S3Client({
    endpoint: process.env.AWS_ENDPOINT_URL,
    region: process.env.AWS_DEFAULT_REGION ?? "auto",
  }))
}

function bucket() {
  const name = process.env.AWS_S3_BUCKET_NAME
  if (!name) throw new Error("AWS_S3_BUCKET_NAME is not set.")
  return name
}

const EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
}

export function extensionFor(contentType: string) {
  return EXTENSIONS[contentType.split(";")[0].trim()] ?? "bin"
}

/** Where every organization's uploads live. */
export const UPLOADS_ROOT = "uploads/"
/**
 * Uploads are references for a generation about to start, not a library:
 * each one is deleted this long after it was stored. A generation that starts
 * keeps its own copy, see `copyReference`.
 */
export const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000

/** Where an organization's uploads live. */
export function uploadPrefix(orgId: string) {
  return `${UPLOADS_ROOT}${orgId}/`
}

/** Where everything that belongs to one generation lives. */
function generationPrefix(orgId: string, generationId: string) {
  return `generations/${orgId}/${generationId}/`
}

export function outputKey(
  orgId: string,
  generationId: string,
  index: number,
  contentType: string
) {
  return `${generationPrefix(orgId, generationId)}${index}.${extensionFor(contentType)}`
}

/** Where the pictures of an organization's elements live. */
function elementPrefix(orgId: string) {
  return `elements/${orgId}/`
}

/** Where the clips, photos and music of a montage live. */
export function montagePrefix({ id, orgId }: { id: string; orgId: string }) {
  return `montages/${orgId}/${id}/`
}

/** Where what was shown to the assistant in one conversation lives. */
export function chatPrefix({ id, orgId }: { id: string; orgId: string }) {
  return `chats/${orgId}/${id}/`
}

/** Whether a generation's own folder in the bucket holds this file. */
export function belongsTo(
  generation: { id: string; orgId: string },
  key: string
) {
  return key.startsWith(generationPrefix(generation.orgId, generation.id))
}

/**
 * Whether a file is the organization's: one it uploaded, or one of its
 * generations', elements', montages' or chats'. Requests may only point at these.
 */
export function ownsKey(orgId: string, key: string) {
  return (
    !key.includes("..") &&
    (key.startsWith(uploadPrefix(orgId)) ||
      key.startsWith(`generations/${orgId}/`) ||
      key.startsWith(elementPrefix(orgId)) ||
      key.startsWith(`montages/${orgId}/`) ||
      key.startsWith(`chats/${orgId}/`))
  )
}

/**
 * The generation a file is kept with, be it a result or its own copy of what
 * it was made from. Null for any other file.
 */
export function keeperOf(key: string) {
  return /^generations\/[^/]+\/([0-9a-f-]{36})\//.exec(key)?.[1] ?? null
}

/** A file that was asked for and is no longer in the bucket. */
export class MissingFileError extends Error {}

/** Copies a stored file to `path` plus its own extension; returns that key. */
async function copyFile(key: string, path: string) {
  const copy = `${path}.${key.slice(key.lastIndexOf(".") + 1)}`

  try {
    await getClient().send(
      new CopyObjectCommand({
        Bucket: bucket(),
        CopySource: `${bucket()}/${encodeURI(key)}`,
        Key: copy,
      })
    )
  } catch (error) {
    const { name, $metadata } = error as {
      name?: string
      $metadata?: { httpStatusCode?: number }
    }
    if (name === "NoSuchKey" || $metadata?.httpStatusCode === 404) {
      throw new MissingFileError(key)
    }
    throw error
  }
  return copy
}

/**
 * Copies a file a new generation works from next to its results, and returns
 * the copy's key. Uploads are swept after a day and other generations can be
 * removed; with its own copy a generation can still be made again later.
 */
export function copyReference(
  key: string,
  generation: { id: string; orgId: string },
  index: number
) {
  const prefix = generationPrefix(generation.orgId, generation.id)
  return copyFile(key, `${prefix}ref-${index}`)
}

/** Where a picture taken from what a generation works from is kept with it. */
export function frameKey(generation: { id: string; orgId: string }) {
  return `${generationPrefix(generation.orgId, generation.id)}ref-frame.jpg`
}

/** Gives an element its own copy of a picture, for the same reason. */
export function copyElementImage(
  key: string,
  element: { id: string; orgId: string }
) {
  const name = `${element.id}/${crypto.randomUUID()}`
  return copyFile(key, `${elementPrefix(element.orgId)}${name}`)
}

/** Gives a montage its own copy of a file it is cut from. */
export function copyMontageFile(
  key: string,
  montage: { id: string; orgId: string }
) {
  return copyFile(key, `${montagePrefix(montage)}${crypto.randomUUID()}`)
}

/** Gives a conversation its own copy of a file that was attached to it. */
export function copyChatFile(
  key: string,
  chat: { id: string; orgId: string }
) {
  return copyFile(key, `${chatPrefix(chat)}${crypto.randomUUID()}`)
}

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  )
}

/** Every file stored under a prefix. */
export async function listObjects(prefix: string) {
  const objects: { key: string; size: number; modifiedAt: Date }[] = []
  let token: string | undefined

  do {
    const page = await getClient().send(
      new ListObjectsV2Command({
        Bucket: bucket(),
        Prefix: prefix,
        ContinuationToken: token,
      })
    )
    for (const object of page.Contents ?? []) {
      if (!object.Key) continue
      objects.push({
        key: object.Key,
        size: object.Size ?? 0,
        modifiedAt: object.LastModified ?? new Date(),
      })
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (token)

  return objects
}

export async function deleteObject(key: string) {
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }))
}

/** Removes stored files, logging rather than failing on one that will not go. */
export async function deleteObjects(keys: string[]) {
  await Promise.all(
    keys.map((key) =>
      deleteObject(key).catch((error) =>
        console.error("Failed to delete stored file", key, error)
      )
    )
  )
}

/**
 * A short-lived link to a stored file. The bucket is private, so every read,
 * ours and the model providers', goes through one of these; `downloadAs`
 * makes the browser save the file.
 */
export function signUrl(
  key: string,
  { expiresIn, downloadAs }: { expiresIn: number; downloadAs?: string }
) {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: downloadAs
        ? `attachment; filename="${downloadAs}"`
        : undefined,
    }),
    { expiresIn }
  )
}
