import sharp from "sharp"

import { PRODUCT_PHOTOS_MAX, type ProductFacts } from "@/lib/product"
import { readProductPage } from "@/lib/server/product-page"
import { WebError, readWeb } from "@/lib/server/web"

/** Why a link gives no product, in words for the member. */
export class ProductError extends Error {}

const MB = 1024 * 1024
/** The facts are near the top; the rest of a large page is not read. */
const PAGE_MAX = 4 * MB
const PHOTO_MAX = 12 * MB
/** How many addresses are tried to find enough photos. */
const PHOTOS_TRIED = PRODUCT_PHOTOS_MAX + 4
/** Reading a link stops here, whatever is still missing. */
const TIMEOUT_MS = 20_000

/** What every model can be shown: see also `checkPicture` for elements. */
const PHOTO = { minSide: 300, maxRatio: 2.5, side: 2048, pixels: 60_000_000 }

/** The picture formats shops use, by how their files begin. */
function isPhoto(file: Buffer) {
  const at = (start: number, end: number) => file.toString("latin1", start, end)
  return (
    at(0, 3) === "\xff\xd8\xff" ||
    at(0, 8) === "\x89PNG\r\n\x1a\n" ||
    (at(0, 4) === "RIFF" && at(8, 12) === "WEBP") ||
    /^ftyp(avif|avis|mif1)$/.test(at(4, 12))
  )
}

/**
 * Fetches one photo as a JPEG of a sensible size, whatever the shop serves:
 * not every model reads WebP or AVIF. Null when it is no photo of a product,
 * such as an icon, a banner or something that does not load.
 */
async function readPhoto(address: string, signal: AbortSignal) {
  try {
    const { status, body } = await readWeb(new URL(address), {
      accept: "image/avif,image/webp,image/png,image/jpeg",
      maxBytes: PHOTO_MAX,
      signal,
    })
    if (status !== 200 || !isPhoto(body)) return null

    const image = sharp(body, { limitInputPixels: PHOTO.pixels })
    const { width, height } = await image.metadata()
    const [short, long] = [width, height].sort((one, other) => one - other)
    if (short < PHOTO.minSide || long / short > PHOTO.maxRatio) return null

    return await image
      // Turned the way the camera was held; the note that says so is dropped.
      .autoOrient()
      .resize(PHOTO.side, PHOTO.side, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "white" })
      .jpeg({ quality: 90 })
      .toBuffer()
  } catch {
    return null
  }
}

/** Reads a shop's page: what the product is, and photos of it. */
export async function importProduct(
  link: URL,
  stopped: AbortSignal
): Promise<{ product: ProductFacts; photos: Buffer[] }> {
  const signal = AbortSignal.any([stopped, AbortSignal.timeout(TIMEOUT_MS)])

  const page = await readWeb(link, {
    accept: "text/html,application/xhtml+xml",
    maxBytes: PAGE_MAX,
    cut: true,
    signal,
  }).catch((error) => {
    // What exactly went wrong would tell which private hosts there are.
    if (!(error instanceof WebError)) {
      console.warn("Could not read a product link", link.host, error)
    }
    throw new ProductError(
      "That page could not be reached. Check the link, or add the photos yourself."
    )
  })
  if (page.status === 404 || page.status === 410) {
    throw new ProductError("There is no page at that link any more.")
  }
  if (page.status !== 200) {
    throw new ProductError(
      "That shop does not let other sites read its pages. Add the photos and describe the product yourself."
    )
  }

  const charset = /charset="?([\w-]+)/i.exec(page.type)?.[1]
  const html = decode(page.body, charset)
  const found = /html/i.test(page.type) ? readProductPage(html, page.url) : null
  if (!found) {
    throw new ProductError(
      "No product was found on that page. Some shops only show it to people: add the photos and describe the product yourself."
    )
  }

  const { name, about, photos: addresses } = found
  const photos = await Promise.all(
    addresses
      .slice(0, PHOTOS_TRIED)
      .map((address) => readPhoto(address, signal))
  )
  return {
    product: { name, about, url: page.url.href },
    photos: photos
      .filter((photo) => photo !== null)
      .slice(0, PRODUCT_PHOTOS_MAX),
  }
}

function decode(body: Buffer, charset = "utf-8") {
  try {
    return new TextDecoder(charset).decode(body)
  } catch {
    // An encoding nobody has heard of.
    return new TextDecoder().decode(body)
  }
}
