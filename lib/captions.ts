import type { Choice } from "@/lib/studios"

/** What is on screen for a while, in seconds from the start. */
export type CaptionLine = { text: string; start: number; end: number }

export const CAPTION_STYLES = [
  {
    id: "pop",
    name: "Pop",
    direction: "Large, with the word being said in colour.",
  },
  {
    id: "classic",
    name: "Classic",
    direction: "White with a dark edge, two short lines.",
  },
  {
    id: "box",
    name: "Box",
    direction: "White on a dark box, readable over anything.",
  },
] as const satisfies readonly Choice[]

export type CaptionStyle = (typeof CAPTION_STYLES)[number]["id"]

export function getCaptionStyle(id: unknown) {
  return CAPTION_STYLES.find((style) => style.id === id)
}

/** How much text a style shows at a time. */
const MAX_CHARS: Record<CaptionStyle, number> = {
  pop: 24,
  classic: 46,
  box: 46,
}

/** One caption as it was typed; longer than any style shows at a time. */
export const CAPTION_LINE_MAX = 200
export const CAPTION_MAX_LINES = 400

/** A pause this long starts a new caption. */
const PAUSE_SECONDS = 0.6
/** Nobody can read what is gone sooner. */
const SHORTEST_SECONDS = 0.35

/**
 * Gives every word of a text its part of the time, by its length. A comma or
 * a full stop is a breath, and counts for more.
 */
export function spreadWords({ text, start, end }: CaptionLine): CaptionLine[] {
  const words = text.split(/\s+/).filter(Boolean)
  const weights = words.map(
    (word) =>
      word.length + 2 + (/[.!?…]$/.test(word) ? 5 : /[,;:]$/.test(word) ? 3 : 0)
  )
  const total = weights.reduce((sum, weight) => sum + weight, 0)

  let at = start
  return words.map((word, index) => {
    const from = at
    at += ((end - start) * weights[index]) / total
    return { text: word, start: from, end: at }
  })
}

/** Splits words wherever a sentence ends or the speaker pauses. */
function splitSentences(words: CaptionLine[]) {
  const sentences: CaptionLine[][] = []
  for (const word of words) {
    const last = sentences.at(-1)?.at(-1)
    const goesOn =
      last &&
      !/[.!?…]$/.test(last.text) &&
      word.start - last.end <= PAUSE_SECONDS
    if (goesOn) sentences.at(-1)!.push(word)
    else sentences.push([word])
  }
  return sentences
}

/**
 * Breaks a sentence into captions of at most `max` letters: as few as will do,
 * about as long as each other, so that no word is left over at the end, and
 * after a comma where there is one.
 */
function breakSentence(words: CaptionLine[], max: number): CaptionLine[] {
  const text = (from: number, to: number) =>
    words
      .slice(from, to)
      .map((word) => word.text)
      .join(" ")
  const aim = Math.min(
    max,
    text(0, words.length).length / Math.ceil(text(0, words.length).length / max)
  )

  // The best way to break up the first so many words, and where it breaks.
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }]
  for (let to = 1; to <= words.length; to++) {
    best[to] = { cost: Infinity, from: to - 1 }
    for (let from = to - 1; from >= 0; from--) {
      const { length } = text(from, to)
      // A single word that is too long stands alone.
      if (length > max && from < to - 1) break
      const breath = to === words.length || /[,;:]$/.test(words[to - 1].text)
      const cost =
        best[from].cost +
        ((length - aim) / max) ** 2 +
        0.05 +
        (breath ? 0 : 0.06)
      if (cost < best[to].cost) best[to] = { cost, from }
    }
  }

  const lines: CaptionLine[] = []
  for (let to = words.length; to > 0; to = best[to].from) {
    const { from } = best[to]
    lines.unshift({
      text: text(from, to),
      start: words[from].start,
      end: words[to - 1].end,
    })
  }
  return lines
}

/** Puts words together into captions short enough for a style. */
export function groupWords(
  words: CaptionLine[],
  style: CaptionStyle
): CaptionLine[] {
  const lines = splitSentences(words).flatMap((sentence) =>
    breakSentence(sentence, MAX_CHARS[style])
  )

  // A caption stays until the next one, unless there is a pause in between.
  return lines.map((line, index) => {
    const next = lines[index + 1]
    const until = next ? next.start : line.end + PAUSE_SECONDS
    const end = until - line.end <= PAUSE_SECONDS ? until : line.end
    return {
      ...line,
      end: Math.max(end, Math.min(line.start + SHORTEST_SECONDS, until)),
    }
  })
}

/** A text said between two moments, as the captions of a style. */
export function captionsOf(line: CaptionLine, style: CaptionStyle) {
  return groupWords(spreadWords(line), style)
}

/** Checks captions that came with a request; null when malformed. */
export function parseCaptions(value: unknown): CaptionLine[] | null {
  if (!Array.isArray(value)) return null
  if (value.length === 0 || value.length > CAPTION_MAX_LINES) return null

  const lines: CaptionLine[] = []
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null
    const { text, start, end } = item as Record<string, unknown>
    if (typeof text !== "string" || text.length > CAPTION_LINE_MAX) return null
    if (typeof start !== "number" || typeof end !== "number") return null
    if (!(start >= 0 && end > start && end < 36_000)) return null
    lines.push({ text: text.trim(), start, end })
  }
  return lines
}
