"use client"

/** One stroke of the brush. Everything in it is a share of the picture's width or height. */
export type Stroke = {
  /** Of the width. */
  size: number
  points: { x: number; y: number }[]
}

/** Longest side of the mask that is sent; it is fitted to the picture there. */
const MASK_SIDE = 2048

export function drawStrokes(
  context: CanvasRenderingContext2D,
  strokes: Stroke[],
  color: string
) {
  const { width, height } = context.canvas
  context.lineCap = "round"
  context.lineJoin = "round"
  context.strokeStyle = color
  context.fillStyle = color

  for (const { size, points } of strokes) {
    const [first, ...rest] = points
    if (rest.length === 0) {
      context.beginPath()
      context.arc(first.x * width, first.y * height, (size * width) / 2, 0, 7)
      context.fill()
      continue
    }
    context.lineWidth = size * width
    context.beginPath()
    context.moveTo(first.x * width, first.y * height)
    for (const point of rest) context.lineTo(point.x * width, point.y * height)
    context.stroke()
  }
}

/** What was painted as the models take it: a picture, white on black. */
export async function exportMask(
  strokes: Stroke[],
  { width, height }: { width: number; height: number }
) {
  const scale = Math.min(1, MASK_SIDE / Math.max(width, height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext("2d")!
  context.fillStyle = "#000"
  context.fillRect(0, 0, canvas.width, canvas.height)
  drawStrokes(context, strokes, "#fff")

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  )
  if (!blob) throw new Error("What you marked could not be saved.")
  return new File([blob], "mask.png", { type: "image/png" })
}
