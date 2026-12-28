import type { GenerationKind, Job } from "@/lib/generation"

/** What the library sorts generations into, whichever screen made them. */
export const MEDIA_KINDS = {
  image: ["image", "image-upscale"],
  video: [
    "video",
    "video-edit",
    "cinema",
    "lipsync",
    "marketing",
    "video-upscale",
    "film",
  ],
  audio: ["audio"],
} as const satisfies Record<string, readonly GenerationKind[]>

export type Media = keyof typeof MEDIA_KINDS

/** Everything the library shows. Storyboards and ad scripts are no files. */
export const LIBRARY_KINDS: GenerationKind[] = Object.values(MEDIA_KINDS).flat()

export function mediaOf(kind: GenerationKind): Media {
  if (kind === "audio") return "audio"
  return kind === "image" || kind === "image-upscale" ? "image" : "video"
}

/** What `/api/library` answers with. */
export type LibraryPage = {
  jobs: Job[]
  /** Pass it back to get the next page; null on the last one. */
  nextCursor: string | null
}

/** A folder as `/api/folders` lists it. */
export type Folder = { id: string; name: string; count: number }

export const FOLDER_NAME_MAX = 60

/** Where the browser can load one of the organization's stored files. */
export function fileUrl(key: string) {
  return `/api/files?key=${encodeURIComponent(key)}`
}
