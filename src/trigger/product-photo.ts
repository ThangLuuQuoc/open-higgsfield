import { AbortTaskRunError, task } from "@trigger.dev/sdk"

import type { ProductSettings } from "@/lib/generation"
import { imagesOf, introduce, spellOut } from "@/lib/mentions"
import { PRODUCT_SCENES, PRODUCT_STEPS, findChoice } from "@/lib/studios"
import { drawImages } from "@/src/trigger/draw"
import {
  completeGeneration,
  loadGeneration,
  readReference,
  reportStep,
  settleFailure,
  type GenerationPayload,
} from "@/src/trigger/shared"

const list = new Intl.ListFormat("en", { type: "conjunction" })

/** What the photo is of, for each mode. */
function describeShot(mode: ProductSettings["mode"], product: string, person: string) {
  switch (mode) {
    case "photo":
      return `Take one advertising photo of ${product}. It is the hero: whole, in sharp focus and the first thing seen, standing or lying as it really would, with true contact shadows and reflections. Nobody is in the photo unless the request asks for them.`
    case "try-on":
      return `Take one fashion photo of ${person} wearing ${product}. Clothes replace what they would be worn in place of, and everything else that person wears stays or is kept plain. Bags, shoes, glasses and jewellery are worn or carried the way they are meant to be. If somebody else is wearing it in the pictures, take only the item from them, never their face, body or the rest of what they wear. It fits this body naturally, with real folds and drape. Come as close as possible with all of the item in the photo: head and shoulders for glasses or jewellery, from the knees up for a bag, the whole person only for shoes or a full outfit.`
    case "avatar":
      return `Take one photo of ${person} presenting ${product} to the camera, as the host of a sales video. They hold it up in one hand beside their chest, at its real size, with its front and label facing the camera and no fingers over the name. The hand is natural, with five fingers and a real grip. They look straight into the camera with a friendly face and a closed mouth, about to speak. From the waist up, with the whole head in the photo and a little room above it.`
  }
}

/** The photo as the model is told it, after which picture shows what. */
function instruct(settings: ProductSettings) {
  const { mode, prompt, products, person, elements = [] } = settings
  const image = (position: number) => `image ${position}`
  const shown = products.map((_, index) => image(index + 1))
  const face = person.map((_, index) => image(products.length + index + 1))
  // What the prompt calls stands in for whatever has no pictures of its own.
  const named = (type: string) =>
    list.format(elements.filter((one) => one.type === type).map(({ name }) => name))

  const product =
    shown.length > 0
      ? `the product in ${list.format(shown)}`
      : named("product")
  const who =
    face.length > 0 ? `the person in ${list.format(face)}` : named("character")
  const scene = findChoice(PRODUCT_SCENES, settings.scene)?.direction

  return [
    describeShot(mode, product, who),
    "The product is exactly the one in its pictures: the same shape, proportions, material, colours, pattern, label and logo, with every word on it spelled and placed as it is there. If several pictures show it, they are the same product from different sides, or parts that belong together. If the request names one thing in them, that thing alone is the product. A side of it that no picture shows stays plain, without made-up words. Take nothing else from those pictures: no background, props, watermark or price tag.",
    mode !== "photo" &&
      "The person is exactly the one in their pictures: the same face, hair, skin tone, age and build.",
    `The place: ${scene || "one that suits the product and the people who buy it"}. Light and perspective are the same on everything in the photo.`,
    elements.length > 0 &&
      introduce(elements, image, products.length + person.length),
    prompt && `Request: ${spellOut(prompt, elements)}`,
    "The result is one real-looking photo, without borders, collage, captions or added text.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

/** Product Studio: photos of a product in a new place, or with a person. */
export const productPhotoTask = task({
  id: "product-photo",
  // A retry would bill the provider for a second batch.
  retry: { maxAttempts: 1 },
  onFailure: settleFailure,
  run: async ({ generationId }: GenerationPayload) => {
    const row = await loadGeneration(generationId)
    const settings = row.settings
    if (settings.kind !== "product") {
      throw new AbortTaskRunError("Not a product photo.")
    }

    reportStep(PRODUCT_STEPS[0])
    const { model, products, person, elements, aspectRatio, count } = settings
    const references = await Promise.all(
      [...products, ...person, ...imagesOf(elements)].map(readReference)
    )
    const images = await drawImages(
      { model, text: instruct(settings), references, aspectRatio },
      count
    )

    reportStep(PRODUCT_STEPS[1])
    return completeGeneration(row, images)
  },
})
