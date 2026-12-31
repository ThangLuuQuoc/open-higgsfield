/**
 * Where two pictures of the same thing show the same part of it. A video model
 * asked to go on from a picture does not always open on exactly that: it is
 * often a little nearer, or to one side.
 */

/** Part of a frame, of the frame's own shape. In shares of its width and height. */
export type View = { x: number; y: number; size: number }

/** A picture in shades of grey, a byte for each point. */
export type Grey = { width: number; height: number; points: Uint8Array }

/** All of the frame. */
export const WHOLE: View = { x: 0, y: 0, size: 1 }

/** How alike the two have to be, from -1 to 1, to be the same picture. */
const ALIKE = 0.6
/** The least of a frame that may be left. Nearer than this is another shot. */
const SMALLEST = 0.75
/** Less than this nobody sees. */
const UNSEEN = 0.004

/** Halves a picture, each point the mean of the four it stands for. */
function halve({ width, height, points }: Grey): Grey {
  const small = {
    width: width >> 1,
    height: height >> 1,
    points: new Uint8Array((width >> 1) * (height >> 1)),
  }
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const at = 2 * y * width + 2 * x
      small.points[y * small.width + x] =
        (points[at] +
          points[at + 1] +
          points[at + width] +
          points[at + width + 1]) >>
        2
    }
  }
  return small
}

/**
 * How well a frame looks like the given part of another, as a correlation:
 * brighter or paler does not count, only what is where.
 */
function likeness(whole: Grey, part: Grey, { x, y, size }: View) {
  let count = 0
  let [a, b, aa, bb, ab] = [0, 0, 0, 0, 0]
  for (let row = 0; row < part.height; row++) {
    const top = (y + (size * (row + 0.5)) / part.height) * whole.height - 0.5
    const line = Math.floor(top)
    if (line < 0 || line + 1 >= whole.height) continue
    const down = top - line

    for (let column = 0; column < part.width; column++) {
      const left =
        (x + (size * (column + 0.5)) / part.width) * whole.width - 0.5
      const start = Math.floor(left)
      if (start < 0 || start + 1 >= whole.width) continue
      const along = left - start

      const at = line * whole.width + start
      const { points, width } = whole
      const one =
        (points[at] * (1 - along) + points[at + 1] * along) * (1 - down) +
        (points[at + width] * (1 - along) + points[at + width + 1] * along) *
          down
      const other = part.points[row * part.width + column]
      count++
      a += one
      b += other
      aa += one * one
      bb += other * other
      ab += one * other
    }
  }
  // Too little of one is in the other to say anything.
  if (count < part.points.length / 2) return -1
  const spread = (aa - (a * a) / count) * (bb - (b * b) / count)
  return spread > 0 ? (ab - (a * b) / count) / Math.sqrt(spread) : -1
}

/** The best of the views around one, `reach` steps to each side. */
function search(
  whole: Grey,
  part: Grey,
  from: View,
  step: { place: number; size: number },
  reach: { place: number; size: number }
) {
  let best = { view: from, score: likeness(whole, part, from) }
  for (let bigger = -reach.size; bigger <= reach.size; bigger++) {
    const size = from.size + bigger * step.size
    // Grows and shrinks around its middle.
    const [x, y] = [from.x, from.y].map((at) => at + (from.size - size) / 2)
    for (let across = -reach.place; across <= reach.place; across++) {
      for (let down = -reach.place; down <= reach.place; down++) {
        const view = {
          x: x + across * step.place,
          y: y + down * step.place,
          size,
        }
        const score = likeness(whole, part, view)
        if (score > best.score) best = { view, score }
      }
    }
  }
  return best
}

/**
 * Which part of the frame before a cut the frame after it shows, which may
 * reach over its edges. Null when they are not the same picture.
 */
export function findView(before: Grey, after: Grey) {
  const sizes = [{ before, after }]
  while (sizes[0].before.width > 100) {
    const [{ before, after }] = sizes
    sizes.unshift({ before: halve(before), after: halve(after) })
  }

  // All of what is likely on a tiny picture, then closer and closer around it.
  const [tiny, ...larger] = sizes
  let step = { place: 0.02, size: 0.025 }
  let best = search(tiny.before, tiny.after, WHOLE, step, {
    place: 8,
    size: 10,
  })
  for (const { before, after } of larger) {
    step = { place: step.place / 3, size: step.size / 3 }
    best = search(before, after, best.view, step, { place: 3, size: 3 })
  }
  return best.score < ALIKE ? null : best.view
}

/**
 * The part of each of two frames that both show, for the one to end on and the
 * other to begin with. Null when that is too little of them.
 */
export function shareView({ x, y, size }: View) {
  const left = Math.max(0, x)
  const top = Math.max(0, y)
  const width = Math.min(1, x + size) - left
  const height = Math.min(1, y + size) - top
  const shared = Math.min(width, height)
  const before = {
    x: left + (width - shared) / 2,
    y: top + (height - shared) / 2,
    size: shared,
  }
  const after = {
    x: (before.x - x) / size,
    y: (before.y - y) / size,
    size: shared / size,
  }

  const smallest = Math.min(before.size, after.size)
  if (smallest < SMALLEST) return null
  return smallest > 1 - UNSEEN
    ? { before: WHOLE, after: WHOLE }
    : { before, after }
}
