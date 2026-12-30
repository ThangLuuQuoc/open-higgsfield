import type { Metadata } from "next"

import { Montages } from "@/components/montage/montages"

export const metadata: Metadata = { title: "Montages · Marketing Studio" }

export default function MontagesPage() {
  return <Montages />
}
