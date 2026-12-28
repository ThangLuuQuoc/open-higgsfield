import type { Metadata } from "next"

import { Elements } from "@/components/elements/elements"

export const metadata: Metadata = { title: "Elements" }

export default function ElementsPage() {
  return <Elements />
}
