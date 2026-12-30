import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"

import { captionsOf, type CaptionLine, type CaptionStyle } from "@/lib/captions"
import type { FrameSize } from "@/lib/catalog"
import {
  FFMPEG,
  FPS,
  SAMPLE_RATE,
  run,
  surround,
  type Clip,
} from "@/src/trigger/ffmpeg"
import { writeSubtitles, type Title } from "@/src/trigger/subtitles"

/** What is seen while one line is said. */
export type Picture =
  | {
      kind: "clip"
      clip: Clip
      /** Where in the clip to begin, in seconds. */
      from: number
    }
  | { kind: "photo"; path: string }

/** One line of an ad, with what is seen and heard meanwhile. */
export type Scene = {
  /** Tells its files from those of other scenes. */
  id: string
  text: string
  picture: Picture
  /** What is heard: a file, or nothing. */
  sound: { path: string; mono: boolean; seconds: number } | null
  frames: number
}

/** The last seconds of an ad: the product, its price and what to do next. */
export type EndCard = {
  /** The photo of the product, if there is one. */
  photo: string | null
  name: string
  price: string
  action: string
  frames: number
}

/** What stays around a voice: a soft consonant, and the end of a word fading. */
const VOICE_EDGE = { before: 0.05, after: 0.08 }
/** The breath between two lines, on top of that. */
const PAUSE_SECONDS = 0.06
/** A picture that is gone sooner cannot be seen. */
const SHORTEST_SECONDS = 1.2
/** How much slower a clip may play to last as long as its line. */
const SLOWEST = 1.6
/** How far a still is zoomed into, from beginning to end. */
const ZOOM = 0.12
/** A picture is trimmed to fill the frame when this much of it stays. */
const ENOUGH = 0.7

/** Names the colours of every frame: a still picture comes without. */
const BT709 =
  "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"

const ENCODE = [
  ...[
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "17",
    "-pix_fmt",
    "yuv420p",
  ],
  ...["-colorspace", "bt709", "-color_primaries", "bt709"],
  ...["-color_trc", "bt709", "-color_range", "tv"],
  ...["-video_track_timescale", String(FPS * 512)],
]

/** How many frames a line of this many seconds is on screen. */
export function framesFor(seconds: number) {
  return Math.round(Math.max(SHORTEST_SECONDS, seconds + PAUSE_SECONDS) * FPS)
}

/** Whether a picture may lose its edges to fill the frame. */
function fills(picture: FrameSize, frame: FrameSize) {
  const change = picture.width / picture.height / (frame.width / frame.height)
  return Math.min(change, 1 / change) >= ENOUGH
}

/** Takes the silence off both ends of a voice, so that cuts follow the words. */
export async function trimVoice(path: string, to: string) {
  const trim = (keep: number) =>
    `silenceremove=start_periods=1:start_threshold=-45dB:start_silence=${keep}`
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", path],
    ...[
      "-af",
      `${trim(VOICE_EDGE.before)},areverse,${trim(VOICE_EDGE.after)},areverse`,
    ],
    ...["-ar", String(SAMPLE_RATE), "-c:a", "pcm_s16le"],
    to,
  ])
  return to
}

/** A few moments of a clip as pictures, for a model to look at. */
export async function lookAt(clip: Clip, folder: string, name: string) {
  const at = clip.seconds > 4 ? [0.15, 0.5, 0.85] : [0.5]
  return Promise.all(
    at.map(async (part, index) => {
      const file = join(folder, `${name}-${index}.jpg`)
      await run(FFMPEG, [
        ...["-v", "error", "-y", "-ss", (clip.seconds * part).toFixed(2)],
        ...["-i", clip.path, "-frames:v", "1"],
        ...["-vf", "scale=512:512:force_original_aspect_ratio=decrease"],
        file,
      ])
      return file
    })
  )
}

/** A photo as large as a slow zoom needs, whole on a blurred copy of itself. */
async function prepareStill(path: string, frame: FrameSize, to: string) {
  // A zoom moves by whole pixels, so on a small picture it would shake.
  const scale = Math.max(
    2,
    Math.round(1920 / Math.min(frame.width, frame.height))
  )
  const width = frame.width * scale
  const height = frame.height * scale
  const photo = await sharp(path)
    .rotate()
    .flatten({ background: "#ffffff" })
    .toBuffer({ resolveWithObject: true })

  if (fills(photo.info, frame)) {
    await sharp(photo.data)
      .resize(width, height, { fit: "cover" })
      .jpeg({ quality: 92 })
      .toFile(to)
    return
  }
  const whole = await sharp(photo.data)
    .resize(width, height, { fit: "inside" })
    .toBuffer()
  await sharp(await blurred(photo.data, frame, 1))
    .resize(width, height)
    .composite([{ input: whole }])
    .jpeg({ quality: 92 })
    .toFile(to)
}

/** A picture out of focus that fills a frame. */
function blurred(
  photo: Buffer,
  { width, height }: FrameSize,
  brightness: number
) {
  return sharp(photo)
    .resize(Math.round(width / 4), Math.round(height / 4), { fit: "cover" })
    .blur(Math.min(width, height) / 60)
    .modulate({ brightness })
    .resize(width, height)
    .png()
    .toBuffer()
}

/** Writes one part of an ad, with exactly as much sound as picture. */
async function writePart(
  inputs: string[],
  picture: string,
  sound: { input: number; mono: boolean } | null,
  frames: number,
  to: string
) {
  const samples = Math.round((frames * SAMPLE_RATE) / FPS)
  const heard = sound
    ? `[${sound.input}:a:0]${sound.mono ? "pan=stereo|c0=c0|c1=c0," : ""}`
    : `anullsrc=sample_rate=${SAMPLE_RATE}:channel_layout=stereo,`

  await run(FFMPEG, [
    ...["-v", "error", "-y", ...inputs],
    "-filter_complex",
    [
      `${picture},setsar=1,tpad=stop=-1:stop_mode=clone,trim=end_frame=${frames},format=yuv420p,${BT709}[picture]`,
      `${heard}aresample=${SAMPLE_RATE},aformat=sample_fmts=s16:channel_layouts=stereo,apad=whole_len=${samples},atrim=end_sample=${samples}[sound]`,
    ].join(";"),
    ...["-map", "[picture]", "-map", "[sound]"],
    ...ENCODE,
    ...["-c:a", "pcm_s16le"],
    to,
  ])
}

/** One scene in one shape: the clip cut to its line, or the still in motion. */
async function writeScene(
  { id, picture, sound, frames }: Scene,
  zoomIn: boolean,
  frame: FrameSize,
  folder: string,
  to: string
) {
  const { width, height } = frame
  const voice = sound ? { input: 1, mono: sound.mono } : null
  const heard = sound ? ["-i", sound.path] : []

  if (picture.kind === "photo") {
    const still = join(folder, `still-${id}-${width}x${height}.jpg`)
    await prepareStill(picture.path, frame, still)
    const part = `on/${Math.max(1, frames - 1)}`
    const zoom = zoomIn ? `1+${ZOOM}*${part}` : `${1 + ZOOM}-${ZOOM}*${part}`
    return writePart(
      ["-i", still, ...heard],
      `[0:v:0]zoompan=z='${zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${frames}:s=${width}x${height}:fps=${FPS},scale=out_color_matrix=bt709:out_range=tv`,
      voice,
      frames,
      to
    )
  }

  const { clip, from } = picture
  const left = clip.seconds - from
  const slower = Math.min(SLOWEST, Math.max(1, frames / FPS / left))
  const shape = fills(clip, frame)
    ? `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`
    : surround(frame)
  return writePart(
    ["-ss", from.toFixed(3), "-i", clip.path, ...heard],
    `[0:v:0]setpts=${slower.toFixed(4)}*(PTS-STARTPTS),fps=${FPS},${shape},scale=out_color_matrix=bt709:out_range=tv`,
    voice,
    frames,
    to
  )
}

/** Where everything on an end card goes: a column, or two in a wide frame. */
function cardLayout({ width, height }: FrameSize, hasPhoto: boolean) {
  const side = Math.min(width, height)
  const wide = width / height > 1.2
  const photo = wide
    ? Math.min(height * 0.68, width * 0.4)
    : Math.min(width * 0.68, height * (height / width > 1.2 ? 0.46 : 0.39))
  // Set as a block around the middle, a little high as the eye wants it.
  const middle = height * (wide ? 0.5 : 0.48)
  const text = side * 0.44
  const top =
    !hasPhoto || wide ? middle - text / 2 : middle - (photo + text) / 2
  const column = wide && hasPhoto ? width * 0.73 : width / 2

  return {
    photo: {
      size: Math.round(photo),
      x: Math.round((wide ? width * 0.27 : width / 2) - photo / 2),
      y: Math.round(wide ? middle - photo / 2 : top),
    },
    text: {
      x: column,
      width: wide && hasPhoto ? width * 0.42 : width * 0.84,
      top: !hasPhoto || wide ? top : top + photo,
      side,
    },
  }
}

/** The card without its words, which are written with the captions. */
async function writeCard(
  card: EndCard,
  frame: FrameSize,
  folder: string,
  to: string
) {
  const background = join(folder, `card-${frame.width}x${frame.height}.jpg`)
  const { photo } = cardLayout(frame, card.photo !== null)

  if (card.photo) {
    const original = await sharp(card.photo)
      .rotate()
      .flatten({ background: "#ffffff" })
      .toBuffer()
    const corner = Math.round(photo.size * 0.07)
    const mask = Buffer.from(
      `<svg width="${photo.size}" height="${photo.size}"><rect width="${photo.size}" height="${photo.size}" rx="${corner}"/></svg>`
    )
    const product = await sharp(original)
      .resize(photo.size, photo.size, { fit: "cover" })
      .composite([{ input: mask, blend: "dest-in" }])
      .png()
      .toBuffer()
    await sharp(await blurred(original, frame, 0.35))
      .composite([{ input: product, left: photo.x, top: photo.y }])
      .jpeg({ quality: 95 })
      .toFile(background)
  } else {
    await sharp({
      create: { ...frame, channels: 3, background: "#101012" },
    })
      .jpeg()
      .toFile(background)
  }

  await writePart(
    ["-loop", "1", "-framerate", String(FPS), "-i", background],
    `[0:v:0]scale=${frame.width}:${frame.height}:out_color_matrix=bt709:out_range=tv,fade=t=in:d=0.25`,
    null,
    card.frames,
    to
  )
}

/** The words on the card, one under the other. */
function cardTitles(card: EndCard, frame: FrameSize, start: number): Title[] {
  const { text } = cardLayout(frame, card.photo !== null)
  const { side, x, width, top } = text
  // A long name gets smaller letters and two lines.
  const nameSize = side * (card.name.length > 34 ? 0.056 : 0.074)
  const rows = [
    { text: card.name, look: "plain" as const, size: nameSize, y: 0.1 },
    { text: card.price, look: "accent" as const, size: side * 0.1, y: 0.235 },
    { text: card.action, look: "button" as const, size: side * 0.058, y: 0.37 },
  ]
  return rows.map(({ y, ...row }) => ({
    ...row,
    x,
    y: top + side * y,
    width,
    start,
    end: start + card.frames / FPS,
  }))
}

/**
 * Cuts ads that share scenes, in every shape asked for. Each version is a list
 * of scenes; a scene two versions have in common is only made once per shape.
 * Returns the files in order: every version in the first shape, and so on.
 */
export async function cutAds(
  {
    versions,
    card,
    frames,
    captions,
  }: {
    versions: Scene[][]
    card: EndCard | null
    frames: FrameSize[]
    captions: CaptionStyle | null
  },
  folder: string,
  onProgress?: (done: number, total: number) => void
) {
  const files: string[] = []
  const total = versions.length * frames.length

  for (const [shape, frame] of frames.entries()) {
    const made = new Map<string, string>()
    // One at a time: the machine has two cores, and an encode uses both.
    for (const scenes of versions) {
      for (const [index, scene] of scenes.entries()) {
        if (made.has(scene.id)) continue
        const file = `part-${shape}-${scene.id}.mov`
        await writeScene(
          scene,
          index % 2 === 0,
          frame,
          folder,
          join(folder, file)
        )
        made.set(scene.id, file)
      }
    }
    const ending = card && `part-${shape}-card.mov`
    if (card) await writeCard(card, frame, folder, join(folder, ending!))

    for (const [version, scenes] of versions.entries()) {
      const name = `ad-${shape}-${version}`
      const lines: CaptionLine[] = []
      let at = 0
      for (const { text, sound, frames } of scenes) {
        const said = sound
          ? Math.min(sound.seconds, frames / FPS)
          : frames / FPS
        if (captions && text.trim()) {
          lines.push(
            ...captionsOf({ text, start: at, end: at + said }, captions).map(
              // Nothing stays on into the next picture.
              (line) => ({
                ...line,
                end: Math.min(line.end, at + frames / FPS),
              })
            )
          )
        }
        at += frames / FPS
      }

      const parts = [
        ...scenes.map(({ id }) => made.get(id)!),
        ...(ending ? [ending] : []),
      ]
      await writeFile(
        join(folder, `${name}.txt`),
        parts.map((part) => `file '${part}'\n`).join("")
      )
      const subtitles = await writeSubtitles(
        folder,
        name,
        frame,
        captions && { style: captions, lines },
        card ? cardTitles(card, frame, at) : []
      )
      await run(
        FFMPEG,
        [
          ...["-v", "error", "-y", "-f", "concat", "-i", `${name}.txt`],
          ...["-vf", `${subtitles},format=yuv420p`],
          ...ENCODE,
          ...["-maxrate", "12M", "-bufsize", "24M"],
          ...["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"],
          `${name}.mp4`,
        ],
        { cwd: folder }
      )
      files.push(join(folder, `${name}.mp4`))
      onProgress?.(files.length, total)
    }
  }
  return files
}
