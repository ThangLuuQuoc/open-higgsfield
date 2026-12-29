import type { Metadata } from "next"

import { SpeechStudio } from "@/components/audio/audio-studio"

export const metadata: Metadata = { title: "Audio" }

export default function AudioPage() {
  return <SpeechStudio />
}
