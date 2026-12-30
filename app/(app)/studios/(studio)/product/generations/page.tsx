import type { Metadata } from "next"

import { StudioGenerations } from "@/components/studios/studio-generations"

export const metadata: Metadata = { title: "My generations · Product Studio" }

export default function ProductGenerationsPage() {
  return (
    <StudioGenerations
      kind="product"
      title="My generations"
      unit="set"
      empty="Product pictures your organization makes show up here."
    />
  )
}
