import { generateImage } from "ai"
import { AbortTaskRunError } from "@trigger.dev/sdk"
import sharp, { type Sharp } from "sharp"

import { FILL_MODEL, ratioOf } from "@/lib/catalog"

/** A picture as PNG, upright and without see-through parts. */
export type Picture = { data: Buffer; width: number; height: number }

/**
 * How large a picture the model is given, in pixels. A larger one is filled at
 * this size, and only what is new is taken from the result.
 */
const FILL_PIXELS = 2_000_000
/** As large as a reframed picture gets. */
const REFRAMED_PIXELS = 16_000_000
/** Models that work in blocks want sides they can divide by this. */
const BLOCK = 16

const BLACK = "#000000"
const WHITE = "#ffffff"

export async function readPicture(file: Uint8Array): Promise<Picture> {
  const { data, info } = await sharp(file)
    .autoOrient()
    .flatten({ background: WHITE })
    .toColourspace("srgb")
    .png({ compressionLevel: 3 })
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new AbortTaskRunError("The image could not be read.")
    })
  return { data, width: info.width, height: info.height }
}

function plain(width: number, height: number, background: string) {
  return sharp({ create: { width, height, channels: 3, background } })
}

/** The mask a member painted, at the size of the picture it was painted on. */
export async function readMask(file: Uint8Array, { width, height }: Picture) {
  const mask = await sharp(file)
    .flatten({ background: BLACK })
    .greyscale()
    .resize(width, height, { fit: "fill" })
    .threshold(128)
    .png()
    .toBuffer()
    .catch(() => {
      throw new AbortTaskRunError("What you marked could not be read.")
    })
  const { channels } = await sharp(mask).stats()
  if (channels[0].max === 0) {
    throw new AbortTaskRunError(
      "Nothing is marked. Paint over what should change."
    )
  }
  return mask
}

/** How soft the edge between old and new is, in pixels. */
function softness({ width, height }: Picture) {
  return Math.max(1, Math.min(width, height) * 0.004)
}

/**
 * Grows what is white in a mask by nearly twice the blur, whatever its shape.
 * In two steps: in one, sharp takes the threshold first, and nothing grows.
 */
async function grow(mask: Buffer, by: number) {
  const blurred = await sharp(mask)
    .greyscale()
    .blur({ sigma: by, minAmplitude: 0.01 })
    .png()
    .toBuffer()
  return sharp(blurred).threshold(8).png().toBuffer()
}

/**
 * Sets a picture in the middle of a larger one of another shape. The mask
 * marks the empty room around it.
 */
export async function stretch(picture: Picture, aspectRatio: string) {
  const ratio = ratioOf(aspectRatio)
  const shape = picture.width / picture.height
  if (Math.abs(shape / ratio - 1) < 0.01) {
    throw new AbortTaskRunError("The image has that shape already.")
  }
  const wide = shape < ratio
  const full = {
    width: wide ? picture.height * ratio : picture.width,
    height: wide ? picture.height : picture.width / ratio,
  }
  const scale = Math.min(
    1,
    Math.sqrt(REFRAMED_PIXELS / (full.width * full.height))
  )
  const width = Math.round(full.width * scale)
  const height = Math.round(full.height * scale)
  const inner = {
    width: Math.min(width, Math.round(picture.width * scale)),
    height: Math.min(height, Math.round(picture.height * scale)),
  }
  const left = Math.floor((width - inner.width) / 2)
  const top = Math.floor((height - inner.height) / 2)

  const data = await plain(width, height, "#808080")
    .composite([
      {
        input: await sharp(picture.data)
          .resize(inner.width, inner.height, { fit: "fill" })
          .png({ compressionLevel: 3 })
          .toBuffer(),
        left,
        top,
      },
    ])
    .png({ compressionLevel: 3 })
    .toBuffer()
  const mask = await plain(width, height, WHITE)
    .composite([
      {
        input: await plain(inner.width, inner.height, BLACK).png().toBuffer(),
        left,
        top,
      },
    ])
    .greyscale()
    .png()
    .toBuffer()
  return { picture: { data, width, height }, mask }
}

/** The picture with the mask over it in magenta, for a model that only looks. */
export async function markArea({ data, width, height }: Picture, mask: Buffer) {
  const tint = await plain(width, height, "#ff00ff")
    .joinChannel(await sharp(mask).greyscale().linear(0.6).png().toBuffer())
    .png()
    .toBuffer()
  return shrink(
    sharp(
      await sharp(data)
        .composite([{ input: tint }])
        .png()
        .toBuffer()
    )
  )
}

/** Small enough to look at. */
export function shrink(image: Sharp) {
  return image
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer()
}

/**
 * Has the model paint what the mask marks, and puts only that over the
 * picture: the rest is not touched, however the model changed it.
 */
export async function fill(picture: Picture, mask: Buffer, text: string) {
  const { width, height } = picture
  const soft = softness(picture)
  // The old edge of what was marked must not show through the soft one.
  const [reach, marked] = await Promise.all([
    grow(mask, soft * 3),
    grow(mask, soft * 1.5),
  ])

  const scale = Math.min(1, Math.sqrt(FILL_PIXELS / (width * height)))
  const side = (length: number) =>
    Math.max(BLOCK, Math.round((length * scale) / BLOCK) * BLOCK)
  const resized = (image: Buffer, kernel: "lanczos3" | "nearest") =>
    sharp(image)
      .resize(side(width), side(height), { fit: "fill", kernel })
      .png()
      .toBuffer()

  const { image } = await generateImage({
    model: FILL_MODEL.id,
    prompt: {
      text,
      images: [await resized(picture.data, "lanczos3")],
      mask: await resized(reach, "nearest"),
    },
  })

  const edge = await sharp(marked).greyscale().blur(soft).png().toBuffer()
  const patch = await sharp(image.uint8Array)
    .flatten({ background: WHITE })
    .toColourspace("srgb")
    .resize(width, height, { fit: "fill" })
    .joinChannel(edge)
    .png({ compressionLevel: 3 })
    .toBuffer()
  return sharp(picture.data)
    .composite([{ input: patch }])
    .removeAlpha()
}
