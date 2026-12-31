import type { LIPSYNC_VOICES } from "@/lib/studios"

/**
 * The ready-made people every organization can put in its pictures and ads.
 * They were drawn by a model and are nobody in real life. Picking one saves
 * it as a character of the organization (`castElement` in `lib/elements.ts`),
 * so from then on it is called, changed and deleted like any other.
 */
export type CastMember = {
  id: string
  name: string
  /** Who they are, in a few words, on their card. */
  about: string
  /** What the picture does not say, for the model. */
  description: string
  /** The voice of Lipsync Studio that suits them. */
  voice: (typeof LIPSYNC_VOICES)[number]["id"]
  /** The one of `VOICES` they speak with in a film; each has their own. */
  speech: string
}

export const CAST: readonly CastMember[] = [
  {
    id: "linh",
    name: "Linh",
    about: "Vietnamese, 20s",
    description: "A cheerful Vietnamese woman in her twenties.",
    voice: "bright",
    speech: "cgSgspJ2msm6clMCkdW9", // Jessica
  },
  {
    id: "minh",
    name: "Minh",
    about: "Vietnamese, 20s",
    description: "An easygoing Vietnamese man in his twenties.",
    voice: "friendly",
    speech: "ErXwobaYiN019PkySvjV", // Antoni
  },
  {
    id: "mai",
    name: "Mai",
    about: "Vietnamese, 40s",
    description: "A warm Vietnamese woman in her forties.",
    voice: "warm",
    speech: "EXAVITQu4vr4xnSDxMaL", // Bella
  },
  {
    id: "long",
    name: "Long",
    about: "Vietnamese, 50s",
    description: "A calm Vietnamese man in his fifties.",
    voice: "deep",
    speech: "pNInz6obpgDQGcFmaJgB", // Adam
  },
  {
    id: "yuna",
    name: "Yuna",
    about: "Korean, 20s",
    description: "A poised Korean woman in her twenties.",
    voice: "bright",
    speech: "AZnzlk1XvdvUeBnXmlld", // Domi
  },
  {
    id: "kenji",
    name: "Kenji",
    about: "Japanese, 30s",
    description: "A thoughtful Japanese man in his thirties.",
    voice: "friendly",
    speech: "TxGEqnHWrfWFTfGW9XjX", // Josh
  },
  {
    id: "emma",
    name: "Emma",
    about: "European, 30s",
    description: "A relaxed European woman in her thirties.",
    voice: "warm",
    speech: "21m00Tcm4TlvDq8ikWAM", // Rachel
  },
  {
    id: "marcus",
    name: "Marcus",
    about: "American, 40s",
    description: "A confident Black American man in his forties.",
    voice: "deep",
    speech: "VR6AewLTigWG4xSOukaG", // Arnold
  },
]

export function getCastMember(id: unknown) {
  return CAST.find((member) => member.id === id)
}

/** The picture each one is shown with, and that models are given. */
export function castImage(id: string) {
  return `/art/cast/${id}.jpg`
}
