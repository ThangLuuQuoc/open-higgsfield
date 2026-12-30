import type { Media } from "@/lib/media"
import type { Choice } from "@/lib/studios"

/** What the editing room can change about an image or a clip. */
export const RETOUCH_TOOLS = [
  {
    id: "person",
    name: "Swap person",
    description: "Put somebody else in, in the same pose and place.",
  },
  {
    id: "background",
    name: "Background",
    description: "Keep who or what is in front. Change what is behind.",
  },
  {
    id: "relight",
    name: "Relight",
    description: "Keep everything where it is. Change the light.",
  },
  {
    id: "area",
    name: "Edit an area",
    description: "Paint over a part of the image. Only that part changes.",
  },
  {
    id: "reframe",
    name: "Reframe",
    description: "Another shape, with nothing cut off.",
  },
] as const

export type RetouchTool = (typeof RETOUCH_TOOLS)[number]["id"]

/** Sound is laid under a clip without a model, so it is a kind of its own. */
export const SOUND_TOOL = {
  id: "sound",
  name: "Add sound",
  description: "Lay music, effects and voiceovers under the video.",
} as const

/** What is said, written over the picture. A kind of its own as well. */
export const CAPTIONS_TOOL = {
  id: "captions",
  name: "Captions",
  description: "Write what is said over the picture. Correct any word.",
} as const

export type EditTool =
  RetouchTool | typeof SOUND_TOOL.id | typeof CAPTIONS_TOOL.id

/** The tools for an image or a clip. No video model takes a painted area. */
export function editTools(media: Media) {
  return media === "video"
    ? [
        ...RETOUCH_TOOLS.filter((tool) => tool.id !== "area"),
        SOUND_TOOL,
        CAPTIONS_TOOL,
      ]
    : [...RETOUCH_TOOLS]
}

/** One of the tools that go through a model, if this media has it. */
export function getRetouchTool(id: unknown, media: Media) {
  return RETOUCH_TOOLS.find(
    (tool) => tool.id === id && !(tool.id === "area" && media === "video")
  )
}

export const RETOUCH_PATH = "/edit"

/** Where the editing room shows a file, with one of its tools picked. */
export function editPath(file?: string, tool?: EditTool) {
  const params = new URLSearchParams()
  if (file) params.set("file", file)
  if (tool) params.set("tool", tool)
  const query = params.toString()
  return query ? `${RETOUCH_PATH}?${query}` : RETOUCH_PATH
}

/** How many pictures of a person or a place the form takes. */
export const RETOUCH_MAX_REFERENCES = 3

export type Light = Choice & {
  /** A CSS background that looks like it. */
  swatch: string
}

export const LIGHTS: readonly Light[] = [
  {
    id: "golden",
    name: "Golden hour",
    direction:
      "low, warm sunlight from one side shortly before sunset, with long soft shadows and a gentle glow",
    swatch: "linear-gradient(135deg, #ffd27a, #e2762f 60%, #6b2f1c)",
  },
  {
    id: "daylight",
    name: "Soft daylight",
    direction:
      "bright, even daylight from a lightly overcast sky, with soft shadows and neutral colours",
    swatch: "linear-gradient(135deg, #f4f8fb, #b9cfdd 60%, #7c97a8)",
  },
  {
    id: "studio",
    name: "Studio",
    direction:
      "a clean photo studio: a large softbox as the key light, gentle fill and a thin rim light",
    swatch: "radial-gradient(circle at 35% 30%, #ffffff, #b8b8bd 45%, #3a3a40)",
  },
  {
    id: "window",
    name: "Window",
    direction:
      "natural light from a large window on one side of the frame, falling off softly across the scene",
    swatch: "linear-gradient(90deg, #f2ead8, #a89a83 45%, #2b2620)",
  },
  {
    id: "blue",
    name: "Blue hour",
    direction:
      "cool, dim light just after sunset, with a deep blue sky and small warm lamps",
    swatch: "linear-gradient(160deg, #14264f, #3d5fa3 60%, #f0a860)",
  },
  {
    id: "neon",
    name: "Neon night",
    direction:
      "night, lit by coloured neon signs: magenta from one side and cyan from the other, with reflections",
    swatch: "linear-gradient(120deg, #ff2fa0, #2a1140 50%, #17d6e8)",
  },
  {
    id: "hard",
    name: "Hard contrast",
    direction:
      "one hard key light from the side, with crisp edges and deep, dark shadows",
    swatch: "linear-gradient(100deg, #f6efe3 32%, #17120f 42%)",
  },
  {
    id: "backlit",
    name: "Backlit",
    direction:
      "strong light from behind that rims the subject, with a bright background and a soft haze",
    swatch: "radial-gradient(circle at 50% 35%, #fff4d6, #c98a4b 40%, #2a1a12)",
  },
]

// ---------------------------------------------------------------- sound

/** One piece of audio under a video. */
export type SoundTrack = {
  /** File key of the audio. */
  file: string
  /** What it is listed as. */
  name: string
  /** From 0 to 100. */
  volume: number
  /** When it begins, in seconds from the start of the video. */
  start: number
  /** Repeats until the video ends. */
  loop: boolean
}

export const SOUND_MAX_TRACKS = 4
export const SOUND_NAME_MAX = 80
/** Longer than any video that is made here. */
export const SOUND_MAX_START = 3600
