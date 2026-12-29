import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { ClockIcon, DownloadIcon, Link2OffIcon } from "lucide-react"

import { Logo } from "@/components/logo"
import { buttonVariants } from "@/components/ui/button"
import { resolvePublicShare } from "@/lib/shares"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Shared media",
  robots: { index: false, follow: false },
}

async function ShareContent({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  await connection()
  const { token } = await params
  const share = await resolvePublicShare(token)

  if (!share) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-12 text-center">
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-2xl border bg-card p-8">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Link2OffIcon className="size-6" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-xl font-bold uppercase">
              Link unavailable
            </h1>
            <p className="text-sm text-muted-foreground">
              This share link has expired, been revoked, or the file was
              removed.
            </p>
          </div>
          <Link href="/" className={cn(buttonVariants({ variant: "secondary" }))}>
            Open OpenStudio
          </Link>
        </div>
      </main>
    )
  }

  const fileUrl = `/api/s/${encodeURIComponent(share.token)}/file`
  const expiresLabel = share.expiresAt.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-15 items-center justify-between gap-3 border-b px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <Logo />
        </Link>
        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
            <ClockIcon className="size-3.5" />
            Expires {expiresLabel}
          </span>
          <a
            href={`${fileUrl}?download`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            <DownloadIcon data-icon="inline-start" />
            Download
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-5 px-4 py-8">
        <div className="flex w-full items-center justify-center overflow-clip rounded-2xl border bg-panel">
          {share.mediaType === "video" ? (
            <video
              src={fileUrl}
              controls
              playsInline
              preload="metadata"
              className="max-h-[75dvh] w-full bg-black object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fileUrl}
              alt="Shared image"
              className="max-h-[75dvh] w-auto object-contain"
            />
          )}
        </div>
      </main>
    </div>
  )
}

export default function PublicSharePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
          Loading shared media…
        </div>
      }
    >
      <ShareContent params={params} />
    </Suspense>
  )
}
