"use client"

import { useEffect, useState } from "react"
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  Link2Icon,
  Loader2Icon,
  Trash2Icon,
} from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  DEFAULT_SHARE_EXPIRY,
  SHARE_EXPIRIES,
  type ShareExpiry,
  type ShareLinkItem,
} from "@/lib/share-options"
import { cn } from "@/lib/utils"

function formatExpiry(iso: string) {
  const date = new Date(iso)
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function ShareDialog({
  generationId,
  output,
  open,
  onOpenChange,
}: {
  generationId: string
  output: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [expiry, setExpiry] = useState<ShareExpiry>(DEFAULT_SHARE_EXPIRY)
  const [links, setLinks] = useState<ShareLinkItem[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const targetKey = `${generationId}:${output}`
  const loading = open && loadedKey !== targetKey

  useEffect(() => {
    if (!open) return
    let cancelled = false
    fetch(
      `/api/shares?generationId=${encodeURIComponent(generationId)}&output=${output}`
    )
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load share links.")
        const data = (await res.json()) as { links: ShareLinkItem[] }
        if (!cancelled) {
          setLinks(data.links)
          setError(null)
          setLoadedKey(targetKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load links.")
          setLoadedKey(targetKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, generationId, output, targetKey])

  async function copyUrl(item: ShareLinkItem) {
    const full = `${window.location.origin}${item.url}`
    try {
      await navigator.clipboard.writeText(full)
    } catch {
      // The link itself is fine: it is listed, and can be opened from there.
      setError("Your browser did not allow copying. Open the link below instead.")
      return
    }
    setCopiedId(item.id)
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800)
  }

  async function createLink() {
    setCreating(true)
    setError(null)
    try {
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generationId, output, expiry }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        link?: ShareLinkItem
        error?: string
      }
      if (!res.ok || !data.link) {
        throw new Error(data.error || "Could not create share link.")
      }
      const created = data.link
      setLinks((prev) => [created, ...prev])
      await copyUrl(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create link.")
    } finally {
      setCreating(false)
    }
  }

  async function revokeLink(id: string) {
    setRevokingId(id)
    setError(null)
    try {
      const res = await fetch(`/api/shares/${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Could not revoke link.")
      setLinks((prev) => prev.filter((item) => item.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke link.")
    } finally {
      setRevokingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share result</DialogTitle>
          <DialogDescription>
            Anyone with the link can view this image or video without signing
            in. You can revoke a link at any time.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Expires after
            </span>
            <div className="flex items-center justify-between gap-2">
              <ToggleGroup
                value={[expiry]}
                onValueChange={(values) => {
                  const next = values[0] as ShareExpiry | undefined
                  if (next) setExpiry(next)
                }}
              >
                {SHARE_EXPIRIES.map((opt) => (
                  <ToggleGroupItem
                    key={opt.id}
                    value={opt.id}
                    className="px-3 text-xs"
                  >
                    {opt.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              <Button
                type="button"
                size="sm"
                disabled={creating}
                onClick={createLink}
                className="shrink-0"
              >
                {creating ? (
                  <Loader2Icon
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : (
                  <Link2Icon data-icon="inline-start" />
                )}
                Create link
              </Button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Active links ({links.length})
            </span>

            {loading ? (
              <p className="py-3 text-xs text-muted-foreground">
                Loading links…
              </p>
            ) : links.length === 0 ? (
              <p className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
                No active share links yet.
              </p>
            ) : (
              <ul className="flex max-h-52 flex-col gap-2 overflow-y-auto">
                {links.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs">{item.url}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Expires {formatExpiry(item.expiresAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Copy link"
                        onClick={() => void copyUrl(item)}
                      >
                        {copiedId === item.id ? (
                          <CheckIcon className="size-3.5 text-primary" />
                        ) : (
                          <CopyIcon className="size-3.5" />
                        )}
                      </Button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open shared page"
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "icon-xs" })
                        )}
                      >
                        <ExternalLinkIcon className="size-3.5" />
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Revoke link"
                        disabled={revokingId === item.id}
                        onClick={() => void revokeLink(item.id)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
