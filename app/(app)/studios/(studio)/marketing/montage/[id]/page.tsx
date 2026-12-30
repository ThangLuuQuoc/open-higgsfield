import { Suspense } from "react"
import type { Metadata } from "next"

import { MontageEditor } from "@/components/montage/montage-editor"

export const metadata: Metadata = { title: "Montage · Marketing Studio" }

export default function MontagePage({
  params,
}: PageProps<"/studios/marketing/montage/[id]">) {
  return (
    <Suspense>
      {params.then(({ id }) => (
        <MontageEditor key={id} id={id} />
      ))}
    </Suspense>
  )
}
