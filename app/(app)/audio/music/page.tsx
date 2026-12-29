import type { Metadata } from "next"

import { MusicStudio } from "@/components/audio/audio-studio"

export const metadata: Metadata = { title: "Music" }

export default function MusicPage() {
  return <MusicStudio />
}
