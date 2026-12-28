import { execFile } from "node:child_process"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"

import { CINEMA_MODEL } from "@/lib/catalog"

const run = promisify(execFile)

/** Set by the build extension once deployed; the machine's own in development. */
const FFMPEG = process.env.FFMPEG_PATH ?? "ffmpeg"
const FFPROBE = process.env.FFPROBE_PATH ?? "ffprobe"

const FPS = CINEMA_MODEL.fps
const SAMPLE_RATE = 48000

type Size = { width: number; height: number }
export type Clip = Size & { path: string; frames: number; hasSound: boolean }

/** What a stored clip is made of, or null when it cannot be read. */
export async function readClip(path: string): Promise<Clip | null> {
  const { stdout } = await run(FFPROBE, [
    ...["-v", "error", "-of", "json"],
    ...["-show_entries", "stream=codec_type,width,height,duration"],
    ...["-show_entries", "format=duration"],
    path,
  ]).catch(() => ({ stdout: "{}" }))

  const { streams = [], format } = JSON.parse(stdout) as {
    streams?: (Partial<Size> & { codec_type: string; duration?: string })[]
    format?: { duration?: string }
  }
  const picture = streams.find((stream) => stream.codec_type === "video")
  const frames = Math.round(Number(picture?.duration ?? format?.duration) * FPS)
  if (!picture?.width || !picture.height || !(frames > 0)) return null

  const { width, height } = picture
  const hasSound = streams.some((stream) => stream.codec_type === "audio")
  return { path, width, height, frames, hasSound }
}

/** The size most of the film was made in; the first shot decides a tie. */
export function frameSize(clips: Clip[]): Size {
  const frames = new Map<string, number>()
  for (const clip of clips) {
    const size = `${clip.width}x${clip.height}`
    frames.set(size, (frames.get(size) ?? 0) + clip.frames)
  }
  const [[most]] = [...frames].sort(([, one], [, other]) => other - one)
  // Encoders want even numbers.
  const [width, height] = most.split("x").map((side) => +side - (+side % 2))
  return { width, height }
}

/** Fits a picture to the film: trimmed when nearly its shape, else framed. */
function fit(clip: Size, { width, height }: Size) {
  const change = clip.width / clip.height / (width / height)
  return Math.abs(change - 1) < 0.05
    ? `scale=${width}:${height}:force_original_aspect_ratio=increase:out_color_matrix=bt709:out_range=tv,crop=${width}:${height}`
    : `scale=${width}:${height}:force_original_aspect_ratio=decrease:out_color_matrix=bt709:out_range=tv,pad=${width}:${height}:-1:-1`
}

/**
 * Rewrites one shot so that every shot has the same size, frame rate and
 * sound, and its sound is exactly as long as its picture. The sound stays
 * uncompressed until the end: compressed pieces click where they meet.
 */
async function prepare(clip: Clip, size: Size, path: string) {
  const samples = (clip.frames * SAMPLE_RATE) / FPS
  const sound = clip.hasSound
    ? "[0:a:0]"
    : `anullsrc=sample_rate=${SAMPLE_RATE}:channel_layout=stereo,`

  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", clip.path],
    "-filter_complex",
    [
      // The last frame is held if the clip is a little shorter than it says.
      `[0:v:0]${fit(clip, size)},setsar=1,fps=${FPS},tpad=stop=-1:stop_mode=clone,trim=end_frame=${clip.frames},format=yuv420p[picture]`,
      `${sound}aresample=${SAMPLE_RATE},aformat=sample_fmts=s16:channel_layouts=stereo,apad=whole_len=${samples},atrim=end_sample=${samples}[sound]`,
    ].join(";"),
    ...["-map", "[picture]", "-map", "[sound]"],
    ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"],
    // Keeps a long film to a size that can be held in memory and streamed.
    ...["-maxrate", "16M", "-bufsize", "32M"],
    ...["-colorspace", "bt709", "-color_primaries", "bt709"],
    ...["-color_trc", "bt709", "-color_range", "tv"],
    ...["-c:a", "pcm_s16le"],
    path,
  ])
}

/** Cuts clips together, in order, into one MP4. Returns where it is. */
export async function joinClips(clips: Clip[], folder: string) {
  const size = frameSize(clips)
  const names = clips.map((_, index) => `shot-${index}.mov`)
  // One at a time: a film of large shots does not fit in memory at once.
  for (const [index, clip] of clips.entries()) {
    await prepare(clip, size, join(folder, names[index]))
  }

  const list = join(folder, "shots.txt")
  await writeFile(list, names.map((name) => `file '${name}'\n`).join(""))
  const film = join(folder, "film.mp4")
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-f", "concat", "-i", list],
    ...["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"],
    // Playable before all of it has arrived.
    ...["-movflags", "+faststart"],
    film,
  ])
  return film
}
