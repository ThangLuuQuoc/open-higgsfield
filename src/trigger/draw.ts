import { generateImage, generateText } from "ai"
import { AbortTaskRunError } from "@trigger.dev/sdk"
import { log } from "./log"

import {
  getImageModel,
  type ImageAspectRatio,
  type ImageModel,
} from "@/lib/catalog"
import type { GeneratedFile } from "@/src/trigger/shared"

export type Drawing = {
  /** One of `IMAGE_MODELS`. */
  model: string
  text: string
  /** The pictures it works from, in the order the text counts them. */
  references: Uint8Array[]
  aspectRatio: `${number}:${number}`
  /** Another size than the model's own, where it takes one. */
  imageSize?: ImageModel["imageSize"]
}

/**
 * One image from a language model that draws. It may answer in words instead,
 * so it is asked a second time before the generation is given up.
 */
async function draw(
  { model, text, references, aspectRatio }: Drawing,
  imageSize: string
): Promise<GeneratedFile> {
  for (let attempt = 1; ; attempt++) {
    const answer = await generateText({
      model,
      messages: [
        {
          role: "user",
          content: [
            ...references.map((image) => ({ type: "image" as const, image })),
            { type: "text", text },
          ],
        },
      ],
      providerOptions: {
        google: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio, imageSize },
        },
      },
    })

    const image = answer.files.find((file) =>
      file.mediaType.startsWith("image/")
    )
    if (image) return { body: image.uint8Array, contentType: image.mediaType }
    log.warn("The model answered without an image", {
      text: answer.text,
      attempt,
    })
    if (attempt === 2) {
      throw new AbortTaskRunError(
        "The model did not make an image of this. Try describing it differently."
      )
    }
  }
}

/** Has a model make images, each kind of model called its own way. */
export async function drawImages(
  drawing: Drawing,
  count = 1
): Promise<GeneratedFile[]> {
  const { imageSize: usual, sizes } = getImageModel(drawing.model) ?? {}
  const imageSize = usual && (drawing.imageSize ?? usual)
  if (imageSize) {
    return Promise.all(
      Array.from({ length: count }, () => draw(drawing, imageSize))
    )
  }

  // A model that only makes images makes the whole batch in one call.
  const { model, text, references, aspectRatio } = drawing
  const size = sizes?.[aspectRatio as ImageAspectRatio]
  const { images } = await generateImage({
    model,
    prompt: references.length > 0 ? { images: references, text } : text,
    n: count,
    ...(size ? { size } : { aspectRatio }),
  })
  return images.map((image) => ({
    body: image.uint8Array,
    contentType: image.mediaType,
  }))
}
