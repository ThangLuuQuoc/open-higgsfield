"use client"

import { useId, useState } from "react"
import { LibraryIcon, PlusIcon, XIcon } from "lucide-react"

import { LibraryPicker } from "@/components/library/library-picker"
import { MediaThumb } from "@/components/montage/media-thumb"
import { ProductCard, ProductLink } from "@/components/studios/product-link"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { clipOf } from "@/lib/generation"
import { MONTAGE_MAX_MEDIA, isClip, type Montage } from "@/lib/montage"
import { addMedia, editMontage, removeMedia } from "@/lib/montage-store"
import type { ImportedProduct } from "@/lib/product"
import { uploadFile } from "@/lib/upload"

/** What the montage is cut from, and what is known about the product. */
export function MediaPanel({ montage }: { montage: Montage }) {
  const id = useId()
  const [picking, setPicking] = useState(false)
  const [waiting, setWaiting] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const { media, product } = montage
  const full = media.length >= MONTAGE_MAX_MEDIA

  async function add(work: () => Promise<void>) {
    setWaiting((count) => count + 1)
    setError(null)
    try {
      await work()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
    } finally {
      setWaiting((count) => count - 1)
    }
  }

  /** One after the other: together they would be a lot to send at once. */
  const upload = (files: File[]) =>
    add(async () => {
      for (const file of files.slice(0, MONTAGE_MAX_MEDIA - media.length)) {
        const { key, duration, previewUrl } = await uploadFile(file)
        URL.revokeObjectURL(previewUrl)
        await addMedia([{ file: key, seconds: duration }])
      }
    })

  function imported({ product, photos }: ImportedProduct) {
    editMontage(({ card }) => ({
      product,
      card: { ...card, name: card.name || product.name.slice(0, 80) },
    }))
    if (photos.length > 0) {
      void add(() => addMedia(photos.map((file) => ({ file }))))
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2.5">
        <h2 className="font-heading text-lg/5.5 font-bold uppercase">
          Clips and photos
        </h2>
        <p className="text-[13px]/4 text-faint">
          {media.length} of {MONTAGE_MAX_MEDIA}
        </p>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3">
        {media.map((item, index) => (
          <li key={item.id} className="on-media relative">
            <MediaThumb
              media={item}
              className="aspect-square rounded-lg border"
              onLength={(seconds) => {
                if (item.seconds !== undefined) return
                editMontage(({ media }) => ({
                  media: media.map((other) =>
                    other.id === item.id ? { ...other, seconds } : other
                  ),
                }))
              }}
            />
            <span className="absolute top-1 left-1 flex size-4.5 items-center justify-center rounded-full bg-background/70 text-[10px] font-semibold tabular-nums">
              {index + 1}
            </span>
            <Button
              variant="secondary"
              size="icon-xs"
              aria-label={`Remove ${isClip(item) ? "clip" : "photo"} ${index + 1}`}
              onClick={() => removeMedia(item.id)}
              className="absolute top-1 right-1 bg-background/70"
            >
              <XIcon />
            </Button>
          </li>
        ))}
        {!full && (
          <li>
            <label
              htmlFor={id}
              className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input bg-muted px-1 text-center text-xs font-medium text-subtle transition-colors hover:bg-secondary has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                id={id}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                disabled={waiting > 0}
                className="sr-only"
                onChange={({ target }) => {
                  void upload([...(target.files ?? [])])
                  target.value = ""
                }}
              />
              <span className="flex size-8 items-center justify-center rounded-[9px] bg-raised text-soft">
                {waiting > 0 ? (
                  <Spinner />
                ) : (
                  <PlusIcon aria-hidden="true" className="size-4" />
                )}
              </span>
              {waiting > 0 ? "Adding" : "Add files"}
            </label>
          </li>
        )}
      </ul>
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}
      <Button
        variant="secondary"
        disabled={full || waiting > 0}
        onClick={() => setPicking(true)}
        className="font-semibold"
      >
        <LibraryIcon data-icon="inline-start" />
        Pick from the library
      </Button>
      <LibraryPicker
        media={["image", "video"]}
        open={picking}
        onOpenChange={setPicking}
        onPick={(job, index) =>
          void add(() =>
            addMedia([
              {
                file: job.outputs[index].key,
                seconds: clipOf(job.settings)?.duration,
              },
            ])
          )
        }
      />
      {product ? (
        <ProductCard
          product={product}
          photos={[]}
          picked={media.map(({ file }) => file)}
          full={full}
          onChange={(product) => editMontage(() => ({ product }))}
          onPick={() => {}}
          onRemove={() => editMontage(() => ({ product: null }))}
        />
      ) : (
        <ProductLink onImported={imported} onReadingChange={() => {}} />
      )}
    </section>
  )
}
