"use client"

import type { Dispatch, SetStateAction } from "react"

import { UploadSlot } from "@/components/studio/upload-slot"
import type { Upload } from "@/lib/upload"

/** How a picture sits at the side of a composer. */
export const slotClass =
  "h-18 w-19.5 shrink-0 rounded-xl sm:h-auto [&>span:last-of-type]:font-heading [&>span:last-of-type]:text-[10px]/3.5 [&>span:last-of-type]:tracking-[0.04em] [&>span:last-of-type]:uppercase"

/** The photos of a product in a composer, and room for another one. */
export function ProductSlots({
  products,
  max,
  onChange,
  onUploadingChange,
}: {
  products: Upload[]
  max: number
  onChange: Dispatch<SetStateAction<Upload[]>>
  onUploadingChange: (busy: boolean) => void
}) {
  return (
    <>
      {products.map((upload) => (
        <UploadSlot
          key={upload.key}
          kind="image"
          label="Product"
          value={upload}
          onChange={() =>
            onChange((current) =>
              current.filter((candidate) => candidate.key !== upload.key)
            )
          }
          className={slotClass}
        />
      ))}
      {products.length < max && (
        <UploadSlot
          // A fresh slot after each upload.
          key={products.length}
          kind="image"
          label={products.length === 0 ? "Product" : "Add photo"}
          value={null}
          // Appended to the list as it is when the upload lands, so a
          // photo removed in the meantime is not brought back.
          onChange={(upload) =>
            upload && onChange((current) => [...current, upload])
          }
          onUploadingChange={onUploadingChange}
          className={slotClass}
        />
      )}
    </>
  )
}
