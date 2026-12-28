import {
  PRODUCT_PHOTOS_MAX,
  readLink,
  type ImportedProduct,
} from "@/lib/product"
import { ProductError, importProduct } from "@/lib/server/product-import"
import { requireMember } from "@/lib/server/session"
import { refuseUploads, storeUpload } from "@/lib/server/uploads"

/**
 * Reads a product from its page: what it is, and photos of it, which are
 * stored like any other upload. Costs nothing; no model is involved.
 */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error
  const { orgId } = member

  const body: { url?: unknown } | null = await request.json().catch(() => null)
  const link = readLink(body?.url)
  if (!link) {
    return Response.json(
      { error: "Paste the whole address of the product's page." },
      { status: 400 }
    )
  }

  // Asked before the shop is: there may be no room for what it sends.
  const room = await refuseUploads(orgId, Array(PRODUCT_PHOTOS_MAX).fill(0))
  if (room) return room

  try {
    const { product, photos } = await importProduct(link, request.signal)
    const refused = await refuseUploads(
      orgId,
      photos.map((photo) => photo.length)
    )
    if (refused) return refused

    const keys = await Promise.all(
      photos.map((photo) => storeUpload(orgId, photo, "image/jpeg"))
    )
    return Response.json({ product, photos: keys } satisfies ImportedProduct)
  } catch (error) {
    if (!(error instanceof ProductError)) throw error
    return Response.json({ error: error.message }, { status: 422 })
  }
}
