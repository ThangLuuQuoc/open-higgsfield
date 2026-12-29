import type { Metadata } from "next"

import { EffectsStudio } from "@/components/audio/audio-studio"

export const metadata: Metadata = { title: "Sound effects" }

export default function EffectsPage() {
  return <EffectsStudio />
}
