/** What an MP4 or MOV file says about its picture. */
export type ClipInfo = {
  width: number
  height: number
  /** In seconds. */
  duration: number
  frameCount: number
  frameRate: number
}

type Box = { type: string; start: number; end: number }

/** The boxes lying side by side between two offsets of the file. */
function* boxes(view: DataView, start: number, end: number): Generator<Box> {
  while (start + 8 <= end) {
    let header = 8
    let size = view.getUint32(start)
    const type = String.fromCharCode(
      ...Array.from({ length: 4 }, (_, at) => view.getUint8(start + 4 + at))
    )
    if (size === 1 && start + 16 <= end) {
      header = 16
      size = Number(view.getBigUint64(start + 8))
    } else if (size === 0) {
      size = end - start
    }
    if (size < header || start + size > end) return
    yield { type, start: start + header, end: start + size }
    start += size
  }
}

function find(view: DataView, within: Box, ...path: string[]): Box | undefined {
  let box: Box | undefined = within
  for (const type of path) {
    if (!box) return undefined
    box = [...boxes(view, box.start, box.end)].find(
      (candidate) => candidate.type === type
    )
  }
  return box
}

/**
 * Reads the size, length and frame rate of a clip out of its header. Topaz
 * needs all of them, bills by them, and does not look for itself. Returns null
 * for a file it cannot make out, such as one stored in fragments.
 */
export function readClipInfo(file: Uint8Array): ClipInfo | null {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const root: Box = { type: "", start: 0, end: file.byteLength }
  const moov = find(view, root, "moov")
  if (!moov) return null

  for (const track of boxes(view, moov.start, moov.end)) {
    if (track.type !== "trak") continue

    const handler = find(view, track, "mdia", "hdlr")
    // "vide", after a version, flags and four reserved bytes.
    if (!handler || view.getUint32(handler.start + 8) !== 0x76696465) continue

    const header = find(view, track, "tkhd")
    const media = find(view, track, "mdia", "mdhd")
    const times = find(view, track, "mdia", "minf", "stbl", "stts")
    if (!header || !media || !times) return null

    // The size closes the track header, as two 16.16 fixed-point numbers.
    const width = Math.round(view.getUint32(header.end - 8) / 65536)
    const height = Math.round(view.getUint32(header.end - 4) / 65536)
    // Version 1 has 64-bit dates before the time scale instead of 32-bit ones.
    const timescale = view.getUint32(
      media.start + (view.getUint8(media.start) === 1 ? 20 : 12)
    )

    let frameCount = 0
    let ticks = 0
    const runs = view.getUint32(times.start + 4)
    for (let run = 0; run < runs; run++) {
      const at = times.start + 8 + run * 8
      if (at + 8 > times.end) return null
      frameCount += view.getUint32(at)
      ticks += view.getUint32(at) * view.getUint32(at + 4)
    }

    const duration = ticks / timescale
    if (!(width > 0 && height > 0 && frameCount > 0 && duration > 0))
      return null
    return {
      width,
      height,
      duration,
      frameCount,
      frameRate: frameCount / duration,
    }
  }
  return null
}
