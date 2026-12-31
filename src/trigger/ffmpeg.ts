import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

import { FILM_FPS } from "@/lib/catalog"
import {
  WHOLE,
  findView,
  shareView,
  type Grey,
  type View,
} from "@/src/trigger/match-cut"

export const run = promisify(execFile)

/** Set by the build extension once deployed; the machine's own in development. */
export const FFMPEG = process.env.FFMPEG_PATH ?? "ffmpeg"
const FFPROBE = process.env.FFPROBE_PATH ?? "ffprobe"

export const FPS = FILM_FPS
export const SAMPLE_RATE = 48000

type Size = { width: number; height: number }
export type Clip = Size & {
  path: string
  frames: number
  seconds: number
  codec: string
  hasSound: boolean
  /** Its sound has one channel. */
  mono: boolean
}

type Stream = Partial<Size> & {
  codec_type: string
  codec_name: string
  duration?: string
  channels?: number
  side_data_list?: { rotation?: number }[]
}

/** Gives the work a folder of its own on this machine, and clears it after. */
export async function inFolder<Result>(
  work: (folder: string) => Promise<Result>
) {
  const folder = await mkdtemp(join(tmpdir(), "media-"))
  try {
    return await work(folder)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

async function probe(path: string) {
  const { stdout } = await run(FFPROBE, [
    ...["-v", "error", "-of", "json"],
    ...[
      "-show_entries",
      "stream=codec_type,codec_name,width,height,duration,channels:stream_side_data=rotation",
    ],
    ...["-show_entries", "format=duration"],
    path,
  ]).catch(() => ({ stdout: "{}" }))

  const { streams = [], format } = JSON.parse(stdout) as {
    streams?: Stream[]
    format?: { duration?: string }
  }
  const find = (type: string) =>
    streams.find((stream) => stream.codec_type === type)
  return { picture: find("video"), sound: find("audio"), format }
}

/** What a stored clip is made of, or null when it cannot be read. */
export async function readClip(path: string): Promise<Clip | null> {
  const { picture, sound, format } = await probe(path)
  const seconds = Number(picture?.duration ?? format?.duration)
  const frames = Math.round(seconds * FPS)
  if (!picture?.width || !picture.height || !(frames > 0)) return null

  const { codec_name: codec, side_data_list: notes = [] } = picture
  // A phone stores an upright clip on its side, with a note to turn it.
  const turned = notes.some(
    ({ rotation = 0 }) => Math.abs(rotation) % 180 === 90
  )
  const [width, height] = turned
    ? [picture.height, picture.width]
    : [picture.width, picture.height]
  const mono = sound?.channels === 1
  return { path, width, height, frames, seconds, codec, hasSound: !!sound, mono }
}

/** What there is to hear in a file, or null when there is nothing. */
export async function readSound(path: string) {
  const { sound, format } = await probe(path)
  const seconds = Number(sound?.duration ?? format?.duration) || 0
  return sound ? { path, mono: sound.channels === 1, seconds } : null
}

/** The very last picture of a clip, as a JPEG. */
export async function lastFrame(path: string, folder: string) {
  const frame = join(folder, "last.jpg")
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-sseof", "-1", "-i", path],
    // Every frame of the last second over the one before it.
    ...["-map", "0:v:0", "-update", "1", "-q:v", "2", frame],
  ])
  return frame
}

/** When the picture changes at once, in seconds, as far as can be measured. */
export async function findCuts(path: string): Promise<number[]> {
  const { stdout } = await run(FFMPEG, [
    ...["-v", "error", "-i", path, "-an"],
    // In full colour: of anything else only the brightness is compared.
    ...[
      "-vf",
      "scale=320:-2,format=rgb24,select='gt(scene,0.3)',metadata=print:file=-",
    ],
    ...["-f", "null", "-"],
  ])
  return [...stdout.matchAll(/pts_time:([\d.]+)/g)].map(([, at]) => Number(at))
}

/** A clip small enough to send along with a question about it. */
export async function shrinkClip({ path }: Clip, to: string) {
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", path, "-map", "0:v:0", "-map", "0:a:0?"],
    ...["-vf", "scale=480:480:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=10"],
    ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "30"],
    ...["-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "1", "-b:a", "48k"],
    ...["-movflags", "+faststart", to],
  ])
  return to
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

/** Filters that set a picture whole in a frame, on itself out of focus. */
export function surround({ width, height }: Size) {
  return [
    "split[front][back]",
    // Blurred while it is small, which looks the same and takes far less.
    `[back]scale=${width / 2}:${height / 2}:force_original_aspect_ratio=increase,crop=${width / 2}:${height / 2},scale=iw/4:ih/4,gblur=sigma=${Math.min(width, height) / 160},scale=${width}:${height}:flags=bicubic[around]`,
    `[front]scale=${width}:${height}:force_original_aspect_ratio=decrease[whole]`,
    "[around][whole]overlay=(W-w)/2:(H-h)/2,setsar=1",
  ].join(";")
}

/**
 * Sets a clip whole in a frame of another shape. Around it is the clip again,
 * larger and out of focus.
 */
export async function setInFrame(
  clip: Clip,
  { width, height }: Size,
  folder: string
) {
  const framed = join(folder, "framed.mp4")
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", clip.path],
    "-filter_complex",
    `[0:v:0]${surround({ width, height })},format=yuv420p[picture]`,
    ...["-map", "[picture]", "-map", "0:a:0?"],
    ...["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"],
    ...["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"],
    framed,
  ])
  return framed
}

/** How a shot meets the ones around it where the camera seems not to stop. */
type Meeting = {
  /** The part of the frame it begins with, and the part it ends on. */
  from?: View
  to?: View
  /** What the shot before ended on, to come out of, and the part to show. */
  after?: { still: string; view: View }
}

/** The longest a shot takes to get to or from the part it shares, in frames. */
const DRIFT_FRAMES = 2 * FPS
/** How long the end of one shot still shows through the next, in frames. */
const DISSOLVE_FRAMES = 5

/** Shows part of a frame in all of it. The part may differ for every frame. */
function show(x: string, y: string, size: string) {
  const [left, top] = [`W*(${x})`, `H*(${y})`]
  const [right, bottom] = [`W*(${x}+${size})`, `H*(${y}+${size})`]
  const corners = [
    ...[left, top, right, top],
    ...[left, bottom, right, bottom],
  ].map((at) => `'${at}'`)
  // Unlike a crop it goes by parts of a pixel, so a slow move does not shake.
  return `perspective=${corners.join(":")}:interpolation=cubic:eval=frame`
}

/** Moves a shot from the part it begins with to all of it, and to the last. */
function drift({ from = WHOLE, to = WHOLE }: Meeting, frames: number) {
  if (from.size === 1 && to.size === 1) return []
  // Slowly, but the way in is over before the way out begins.
  const both = from.size < 1 && to.size < 1
  const time = Math.min(DRIFT_FRAMES, both ? Math.floor(frames / 2) : frames)
  // Starts and ends without a jolt: 3t² - 2t³, with t going from 0 to 1.
  const ease = (t: string) => `(${t})*(${t})*(3-2*(${t}))`
  const start = ease(`max(0,1-(on-1)/${time})`)
  const end = ease(`max(0,1-(${frames}-on)/${time})`)
  const blend = (one: number, other: number) =>
    `(${one.toFixed(5)}*${start}+${other.toFixed(5)}*${end})`
  return [
    show(
      blend(from.x, to.x),
      blend(from.y, to.y),
      `(1-${blend(1 - from.size, 1 - to.size)})`
    ),
  ]
}

/** One frame of a clip as it is in the film, and the same small and grey. */
async function takeStill(
  clip: Clip,
  size: Size,
  which: "first" | "last",
  path: string
) {
  const scale = 384 / Math.max(size.width, size.height)
  // Can be halved a few times over.
  const [width, height] = [size.width, size.height].map(
    (side) => Math.max(1, Math.round((side * scale) / 8)) * 8
  )
  await run(FFMPEG, [
    ...["-v", "error", "-y"],
    ...(which === "last" ? ["-sseof", "-1"] : []),
    ...["-i", clip.path, "-map", "0:v:0"],
    ...["-vf", `${fit(clip, size)},setsar=1,format=yuv420p`],
    ...(which === "last" ? [] : ["-frames:v", "1"]),
    // Loses nothing, and keeps the colours as the film has them. As an image,
    // or every frame of the last second would be added to the one before it.
    ...["-c:v", "rawvideo", "-f", "image2", "-update", "1", path],
  ])
  const { stdout } = await run(
    FFMPEG,
    [
      ...["-v", "error", ...rawInput(size, path), "-frames:v", "1"],
      ...["-vf", `scale=${width}:${height}:flags=area,format=gray`],
      ...["-f", "rawvideo", "-"],
    ],
    { encoding: "buffer" }
  )
  const grey: Grey = { width, height, points: new Uint8Array(stdout) }
  return { path, grey }
}

/** How FFmpeg is told to read a still that was stored as bare points. */
function rawInput({ width, height }: Size, path: string) {
  return [
    ...["-f", "rawvideo", "-pix_fmt", "yuv420p"],
    ...["-s", `${width}x${height}`, "-r", `${FPS}`, "-i", path],
  ]
}

/**
 * Finds out how each shot meets the next. Where one carries on from the other
 * they are brought to the same framing; everything else is a plain cut.
 */
async function meet(
  clips: Clip[],
  size: Size,
  carriesOn: boolean[],
  folder: string
) {
  const meetings: Meeting[] = clips.map(() => ({}))
  for (const [index, clip] of clips.entries()) {
    if (index === 0 || !carriesOn[index]) continue
    const [last, first] = await Promise.all([
      takeStill(
        clips[index - 1],
        size,
        "last",
        join(folder, `last-${index - 1}.yuv`)
      ),
      takeStill(clip, size, "first", join(folder, `first-${index}.yuv`)),
    ])
    const view = findView(last.grey, first.grey)
    const shared = view && shareView(view)
    if (!shared) continue
    meetings[index - 1].to = shared.before
    meetings[index].from = shared.after
    meetings[index].after = { still: last.path, view: shared.before }
  }
  return meetings
}

/**
 * Rewrites one shot so that every shot has the same size, frame rate and
 * sound, and its sound is exactly as long as its picture. The sound stays
 * uncompressed until the end: compressed pieces click where they meet.
 */
async function prepare(
  clip: Clip,
  size: Size,
  path: string,
  meeting: Meeting = {}
) {
  const { after } = meeting
  const samples = (clip.frames * SAMPLE_RATE) / FPS
  const sound = clip.hasSound
    ? "[0:a:0]"
    : `anullsrc=sample_rate=${SAMPLE_RATE}:channel_layout=stereo,`

  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", clip.path],
    ...(after ? rawInput(size, after.still) : []),
    "-filter_complex",
    [
      // The last frame is held if the clip is a little shorter than it says.
      [
        `[0:v:0]${fit(clip, size)},setsar=1,fps=${FPS},tpad=stop=-1:stop_mode=clone,trim=end_frame=${clip.frames},format=yuv420p`,
        ...drift(meeting, clip.frames),
      ].join(",") + (after ? "[shot]" : "[picture]"),
      ...(after ? dissolve(after.view) : []),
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

/**
 * Lets the shot before fade out over the one that carries on from it. It is
 * held still meanwhile, so neither the film nor its sound gets any shorter.
 */
function dissolve({ x, y, size }: View) {
  const steps = DISSOLVE_FRAMES + 1
  return [
    [
      // The first of the frames has already begun to fade.
      `[1:v]setsar=1,${show(`${x}`, `${y}`, `${size}`)},loop=loop=${steps}:size=1:start=0,format=yuva420p`,
      `fade=t=out:s=0:n=${steps}:alpha=1,trim=start_frame=1:end_frame=${steps},setpts=PTS-STARTPTS[before]`,
    ].join(","),
    "[shot][before]overlay=eof_action=pass:format=yuv420,format=yuv420p[picture]",
  ]
}

/**
 * Cuts clips together, in order, into one MP4. Returns where it is. Those that
 * carry on from the one before them do so without a visible cut.
 */
export async function joinClips(
  clips: Clip[],
  folder: string,
  carriesOn: boolean[] = []
) {
  const size = frameSize(clips)
  const meetings = await meet(clips, size, carriesOn, folder)
  const names = clips.map((_, index) => `shot-${index}.mov`)
  // One at a time: a film of large shots does not fit in memory at once.
  for (const [index, clip] of clips.entries()) {
    await prepare(clip, size, join(folder, names[index]), meetings[index])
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

/** One piece of audio to lay under a clip; volumes go from 0 to 100. */
export type Track = {
  path: string
  mono: boolean
  volume: number
  start: number
  loop: boolean
}

/** How long a sound that would run past the end takes to fade out. */
const FADE_SECONDS = 1.5

/**
 * Two channels at the given volume. FFmpeg plays a single one on both sides
 * more quietly than a browser does, so that is spelled out.
 */
function stereo({ mono }: { mono: boolean }, volume: number) {
  return [
    ...(mono ? ["pan=stereo|c0=c0|c1=c0"] : []),
    `aresample=${SAMPLE_RATE}`,
    "aformat=sample_fmts=fltp:channel_layouts=stereo",
    `volume=${volume / 100}`,
  ].join(",")
}

/**
 * Puts sound under a clip: its own at the given volume, and any other tracks
 * from where they start. The result is as long as the clip, and silent when
 * nothing is left to hear. Volumes work as they do in a browser, so what was
 * tried out there is what comes out.
 */
export async function mixSound(
  clip: Clip,
  volume: number,
  tracks: Track[],
  folder: string
) {
  const { seconds } = clip
  const heard = tracks.filter((track) => track.volume > 0 && track.start < seconds)

  const parts: string[] = []
  if (clip.hasSound && volume > 0) {
    parts.push(`[0:a:0]${stereo(clip, volume)}`)
  }
  for (const [index, track] of heard.entries()) {
    const left = seconds - track.start
    const fade = Math.min(FADE_SECONDS, left / 4)
    parts.push(
      [
        `[${index + 1}:a:0]${stereo(track, track.volume)}`,
        `atrim=end=${left}`,
        // Does nothing to a sound that is over by then.
        `afade=t=out:st=${left - fade}:d=${fade}`,
        `adelay=${Math.round(track.start * 1000)}:all=1`,
      ].join(",")
    )
  }
  const inputs = parts.map((_, index) => `[part${index}]`)
  const mix = [
    ...parts.map((part, index) => `${part}${inputs[index]}`),
    // Sounds are added up as they are; the limiter catches what gets too loud.
    `${inputs.join("")}amix=inputs=${parts.length}:duration=longest:normalize=0,alimiter=limit=0.95:level=false,apad,atrim=end=${seconds}[sound]`,
  ].join(";")

  const mixed = join(folder, "mixed.mp4")
  await run(FFMPEG, [
    ...["-v", "error", "-y", "-i", clip.path],
    ...heard.flatMap((track) => [
      ...(track.loop ? ["-stream_loop", "-1"] : []),
      ...["-i", track.path],
    ]),
    ...["-map", "0:v:0"],
    ...(parts.length > 0
      ? ["-filter_complex", mix, "-map", "[sound]", "-c:a", "aac", "-b:a", "192k"]
      : []),
    // The picture stays as it is, unless browsers would not play it.
    ...(clip.codec === "h264"
      ? ["-c:v", "copy"]
      : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]),
    ...["-movflags", "+faststart"],
    mixed,
  ])
  return mixed
}
