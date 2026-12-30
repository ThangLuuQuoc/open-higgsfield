import { copyFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

import {
  spreadWords,
  type CaptionLine,
  type CaptionStyle,
} from "@/lib/captions"
import type { FrameSize } from "@/lib/catalog"

/** The font everything is written in; the build takes the file along. */
const FONT = { name: "Geist", file: "Geist-Regular.ttf" }

/** The colour of the brand, the way subtitles write one: blue comes first. */
const ACCENT = "&H17FED1&"

/** Text somewhere in the frame, for as long as an end card shows. */
export type Title = {
  text: string
  start: number
  end: number
  /** The middle of it. */
  x: number
  y: number
  /** The room it has before it goes on in a second line. */
  width: number
  size: number
  look: "plain" | "accent" | "button"
}

/** "0:00:04.25" */
function clock(seconds: number) {
  const hundredths = Math.max(0, Math.round(seconds * 100))
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${Math.floor(hundredths / 360_000)}:${pad(Math.floor(hundredths / 6000) % 60)}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}`
}

/** Text that cannot be read as a command, in letters the font has. */
function plain(text: string) {
  return text
    .normalize("NFC")
    .replace(/₫/g, "đ")
    .replace(/\p{Extended_Pictographic}|[\u200d\ufe0f]/gu, "")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/\\/g, "/")
    .replace(/\s+/g, " ")
    .trim()
}

/** How a style looks in a frame; what an app covers at the bottom stays free. */
function captionLook(style: CaptionStyle, { width, height }: FrameSize) {
  const side = Math.min(width, height)
  const shape = height / width
  const bottom = height * (shape > 1.5 ? 0.24 : shape > 1.1 ? 0.14 : 0.09)
  const size = side * (style === "pop" ? 0.088 : 0.066)
  return { size, bottom, edge: side * (style === "pop" ? 0.009 : 0.006) }
}

function styleLine(
  name: string,
  look: {
    size: number
    edge: number
    box?: { text: string; back: string }
    align: number
    side: number
    bottom: number
  }
) {
  const { size, edge, box, align, side, bottom } = look
  return `Style: ${[
    name,
    FONT.name,
    Math.round(size),
    box?.text ?? "&H00FFFFFF",
    "&H00FFFFFF",
    // The box takes the colour of the edge.
    box?.back ?? "&H00101010",
    box?.back ?? "&H90000000",
    // Bold, italic, underline, strikeout, scale, spacing and angle.
    ...[-1, 0, 0, 0, 100, 100, 0, 0],
    box ? 3 : 1,
    edge.toFixed(1),
    box ? 0 : (edge / 3).toFixed(1),
    ...[align, Math.round(side), Math.round(side), Math.round(bottom), 1],
  ].join(",")}`
}

const event = (name: string, start: number, end: number, text: string) =>
  `Dialogue: 0,${clock(start)},${clock(end)},${name},,0,0,0,,${text}`

/** One caption: whole, or once for each word with that word in colour. */
function captionEvents(line: CaptionLine, style: CaptionStyle) {
  const text = plain(line.text)
  if (!text) return []
  if (style !== "pop") return [event("Caption", line.start, line.end, text)]

  const words = spreadWords({ ...line, text })
  return words.map((word, spoken) =>
    event(
      "Caption",
      word.start,
      word.end,
      words
        .map(({ text }, index) =>
          index === spoken ? `{\\c${ACCENT}}${text}{\\r}` : text
        )
        .join(" ")
    )
  )
}

function titleEvent(
  { text, start, end, x, y, width, size, look }: Title,
  frame: FrameSize
) {
  const name = look === "button" ? "Button" : "Title"
  const written = plain(text)
  if (!written) return []
  // Margins, not the position, decide where a line breaks.
  const margin = Math.max(0, Math.round((frame.width - width) / 2))
  const tags = `{\\an5\\pos(${Math.round(x)},${Math.round(y)})\\fs${Math.round(size)}${look === "accent" ? `\\c${ACCENT}` : ""}\\fad(250,0)}`
  return [
    `Dialogue: 1,${clock(start)},${clock(end)},${name},,${margin},${margin},0,,${tags}${written}`,
  ]
}

/**
 * Writes captions and titles to a folder, with the font next to them. Returns
 * the FFmpeg filter that burns them in; it has to run in that folder, because
 * a path with a drive letter cannot be written in a filter.
 */
export async function writeSubtitles(
  folder: string,
  name: string,
  frame: FrameSize,
  captions: { style: CaptionStyle; lines: CaptionLine[] } | null,
  titles: Title[] = []
) {
  const style = captions?.style ?? "classic"
  const { size, bottom, edge } = captionLook(style, frame)
  const side = Math.min(frame.width, frame.height)
  const dark = { text: "&H00FFFFFF", back: "&H40000000" }
  const bright = { text: "&H00101010", back: "&H0017FED1" }

  const file = `${name}.ass`
  await writeFile(
    join(folder, file),
    [
      "[Script Info]",
      "ScriptType: v4.00+",
      `PlayResX: ${frame.width}`,
      `PlayResY: ${frame.height}`,
      "WrapStyle: 0",
      "ScaledBorderAndShadow: yes",
      "YCbCr Matrix: TV.709",
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
      styleLine("Caption", {
        size,
        edge: style === "box" ? size * 0.28 : edge,
        box: style === "box" ? dark : undefined,
        align: 2,
        side: frame.width * 0.08,
        bottom,
      }),
      styleLine("Title", {
        size,
        edge: side * 0.004,
        align: 5,
        side: 0,
        bottom: 0,
      }),
      styleLine("Button", {
        size,
        edge: side * 0.03,
        box: bright,
        align: 5,
        side: 0,
        bottom: 0,
      }),
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      ...(captions?.lines ?? []).flatMap((line) => captionEvents(line, style)),
      ...titles.flatMap((title) => titleEvent(title, frame)),
      "",
    ].join("\n")
  )
  await copyFile(
    join(process.cwd(), "assets", "fonts", FONT.file),
    join(folder, FONT.file)
  )
  return `ass=${file}:fontsdir=.`
}
