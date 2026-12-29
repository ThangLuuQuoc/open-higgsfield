import { resolvePublicShare } from "@/lib/shares"
import { extensionFor, signUrl } from "@/lib/storage"

/**
 * Short-lived bucket URL (5 min) with `Cache-Control: no-store` so revoking
 * a share link stops future loads; a file already open stays readable until
 * that URL runs out. `?download` saves the file instead of showing it.
 */
const PUBLIC_LINK_TTL = 5 * 60

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params
  const share = await resolvePublicShare(token)
  if (!share) {
    return new Response("Share link expired or revoked.", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    })
  }

  const signed = await signUrl(share.fileKey, {
    expiresIn: PUBLIC_LINK_TTL,
    downloadAs: new URL(request.url).searchParams.has("download")
      ? `openstudio.${extensionFor(share.contentType)}`
      : undefined,
  })
  return new Response(null, {
    status: 307,
    headers: {
      Location: signed,
      "Cache-Control": "no-store",
    },
  })
}
