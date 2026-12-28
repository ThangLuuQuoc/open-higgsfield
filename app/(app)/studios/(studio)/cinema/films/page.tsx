import type { Metadata } from "next"

import { Films } from "@/components/films/films"

export const metadata: Metadata = { title: "Films · Cinema Studio" }

export default function FilmsPage() {
  return <Films />
}
