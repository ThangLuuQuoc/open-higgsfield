import type { GenerationKind, Job } from "@/lib/generation"

/** What the library sorts generations into, whichever screen made them. */
export const MEDIA_KINDS = {
  image: ["image", "still", "product", "image-upscale", "image-retouch"],
  video: [
    "video",
    "video-edit",
    "cinema",
    "lipsync",
    "marketing",
    "video-upscale",
    "film",
    "video-retouch",
    "soundtrack",
    "captions",
    "montage",
  ],
  audio: ["audio", "music", "sound-effect"],
} as const satisfies Record<string, readonly GenerationKind[]>

export type Media = keyof typeof MEDIA_KINDS

/** Everything the library shows. Storyboards and scripts are no files. */
export const LIBRARY_KINDS: GenerationKind[] = Object.values(MEDIA_KINDS).flat()

export function mediaOf(kind: GenerationKind): Media {
  const has = (kinds: readonly GenerationKind[]) => kinds.includes(kind)
  if (has(MEDIA_KINDS.audio)) return "audio"
  return has(MEDIA_KINDS.image) ? "image" : "video"
}

/** What a stored file is, by its key. */
export function mediaOfFile(key: string): Media {
  if (/\.(mp4|mov)$/.test(key)) return "video"
  return /\.(mp3|wav)$/.test(key) ? "audio" : "image"
}

/** What `/api/library` answers with. */
export type LibraryPage = {
  jobs: Job[]
  /** Pass it back to get the next page; null on the last one. */
  nextCursor: string | null
}

/** What `/api/edits` answers with about one file. */
export type Versions = {
  /** Key of the file all of them go back to. */
  original: string
  /** Everything made out of it, oldest first. */
  versions: Job[]
}

/** A folder as `/api/folders` lists it. */
export type Folder = { id: string; name: string; count: number }

export const FOLDER_NAME_MAX = 60

/** Where the browser can load one of the organization's stored files. */
export function fileUrl(key: string) {
  return `/api/files?key=${encodeURIComponent(key)}`
}
