"use client"

import { useEffect, useRef, useState } from "react"
import { CheckIcon, LinkIcon, XIcon } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { fileUrl } from "@/lib/media"
import {
  PRODUCT_ABOUT_MAX,
  PRODUCT_NAME_MAX,
  readLink,
  type ImportedProduct,
  type ProductFacts,
} from "@/lib/product"
import { cn } from "@/lib/utils"

/** Has the server read a product's page. Rejects with a readable message. */
async function importProduct(
  url: string,
  signal: AbortSignal
): Promise<ImportedProduct> {
  const response = await fetch("/api/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  }).catch(() => null)
  const result: Partial<ImportedProduct> & { error?: string } = await response
    ?.json()
    .catch(() => ({}))
  if (!response?.ok || !result?.product || !result.photos) {
    throw new Error(result?.error ?? "The link could not be read. Try again.")
  }
  return { product: result.product, photos: result.photos }
}

/** Where a product's link is pasted, to fill the form from its page. */
export function ProductLink({
  onImported,
  onReadingChange,
}: {
  onImported: (imported: ImportedProduct) => void
  /** Told when reading starts and when it ends, so a form can wait for it. */
  onReadingChange: (reading: boolean) => void
}) {
  const { isSignedIn, openSignIn } = useAuth()
  const [text, setText] = useState("")
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const request = useRef<AbortController>(null)

  // The answer is of no use once the form is gone.
  useEffect(() => () => request.current?.abort(), [])

  async function read() {
    if (!isSignedIn) return openSignIn()
    const link = readLink(text)
    if (!link) {
      return setError("Paste the whole address of the product's page.")
    }

    const { signal } = (request.current = new AbortController())
    setReading(true)
    onReadingChange(true)
    setError(null)
    try {
      const imported = await importProduct(link.href, signal)
      if (!signal.aborted) onImported(imported)
    } catch (cause) {
      if (!signal.aborted) {
        setError(cause instanceof Error ? cause.message : "That did not work.")
      }
    } finally {
      setReading(false)
      onReadingChange(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!reading) void read()
      }}
      className="relative mx-auto flex w-full max-w-230 flex-col gap-2"
    >
      <InputGroup className="h-12 rounded-[14px] bg-card pr-1.5 pl-1">
        <InputGroupAddon>
          <LinkIcon />
        </InputGroupAddon>
        <InputGroupInput
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={reading}
          inputMode="url"
          autoComplete="off"
          placeholder="Paste a link to the product"
          aria-label="Link to the product"
          aria-invalid={error !== null}
          aria-describedby="product-link-note"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="submit"
            variant="secondary"
            size="sm"
            disabled={reading || !text.trim()}
            className="h-9 rounded-[10px] px-3.5 font-semibold"
          >
            {reading && <Spinner data-icon="inline-start" />}
            {reading ? "Reading the page" : "Read link"}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <p
        id="product-link-note"
        role={error ? "alert" : undefined}
        className={cn(
          "px-1 text-xs/4.5 text-faint",
          error && "text-destructive"
        )}
      >
        {error ??
          "Takes the name, the description and photos from its page. Free."}
      </p>
    </form>
  )
}

/** What a link gave, to go over before an ad is made of it. */
export function ProductCard({
  product,
  photos,
  picked,
  full,
  onChange,
  onPick,
  onRemove,
}: {
  product: ProductFacts
  /** Every photo the page had. */
  photos: string[]
  /** The ones the ad is made from. */
  picked: string[]
  /** Whether the ad has all the photos it takes. */
  full: boolean
  onChange: (product: ProductFacts) => void
  onPick: (photo: string) => void
  onRemove: () => void
}) {
  return (
    <section
      aria-label="Product"
      className="relative mx-auto flex w-full max-w-230 flex-col gap-3 rounded-[20px] border bg-card p-3.5"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <Input
            value={product.name}
            onChange={({ target }) =>
              onChange({ ...product, name: target.value })
            }
            maxLength={PRODUCT_NAME_MAX}
            placeholder="Name of the product"
            aria-label="Name of the product"
            aria-invalid={!product.name.trim()}
            className="h-8 border-transparent bg-transparent px-0 text-[15px] font-semibold focus-visible:px-2 md:text-[15px] dark:bg-transparent"
          />
          {product.url && (
            <a
              href={product.url}
              target="_blank"
              rel="noreferrer"
              className="self-start truncate rounded-sm text-xs/4.5 text-faint outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {new URL(product.url).hostname.replace(/^www\./, "")}
            </a>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Remove product"
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      </div>

      <Textarea
        value={product.about}
        onChange={({ target }) => onChange({ ...product, about: target.value })}
        maxLength={PRODUCT_ABOUT_MAX}
        placeholder="What it is, what it does and who it is for. The ad claims nothing that is not here."
        aria-label="About the product"
        className="max-h-32 min-h-16 resize-none text-[13px]/5 md:text-[13px]/5"
      />

      {photos.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {photos.map((photo, index) => {
            const pressed = picked.includes(photo)
            return (
              <li key={photo}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  aria-label={`Photo ${index + 1}`}
                  disabled={full && !pressed}
                  onClick={() => onPick(photo)}
                  className="group/photo relative block size-18 overflow-clip rounded-lg border-2 border-transparent bg-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40 aria-pressed:border-primary"
                >
                  {/* The member's own file, behind a sign-in. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl(photo)}
                    alt=""
                    className="size-full object-contain"
                  />
                  <span className="absolute top-1 right-1 hidden size-4.5 items-center justify-center rounded-full bg-primary text-primary-foreground group-aria-pressed/photo:flex">
                    <CheckIcon
                      aria-hidden="true"
                      className="size-2.5"
                      strokeWidth={4}
                    />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        product.url &&
        picked.length === 0 && (
          <p className="text-xs/4.5 text-muted-foreground">
            The page had no photo that can be used. Add one of your own below.
          </p>
        )
      )}
    </section>
  )
}
