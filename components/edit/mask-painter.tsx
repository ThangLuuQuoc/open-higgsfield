"use client"

import { useEffect, useRef, useState } from "react"

import { drawStrokes, type Stroke } from "@/lib/mask"

/** Wide enough for the screen; the strokes themselves are kept as numbers. */
const CANVAS_WIDTH = 1200

/** Paints over the picture under it, which has to be exactly as large. */
export function MaskPainter({
  ratio,
  size,
  strokes,
  onChange,
}: {
  /** Width over height of the picture. */
  ratio: number
  /** Of the brush, as a share of the width. */
  size: number
  strokes: Stroke[]
  onChange: (strokes: Stroke[]) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [painting, setPainting] = useState(false)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const context = canvas.current?.getContext("2d")
    if (!context) return
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    drawStrokes(context, strokes, "#ff2fd0")
  }, [strokes, ratio])

  function pointOf(event: React.PointerEvent) {
    const box = event.currentTarget.getBoundingClientRect()
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    }
  }

  return (
    <div className="absolute inset-0 overflow-clip">
      <canvas
        ref={canvas}
        width={CANVAS_WIDTH}
        height={Math.max(1, Math.round(CANVAS_WIDTH / ratio))}
        aria-label="Paint over what should change"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          setPainting(true)
          onChange([...strokes, { size, points: [pointOf(event)] }])
        }}
        onPointerMove={(event) => {
          const point = pointOf(event)
          setPointer(point)
          const stroke = strokes.at(-1)
          if (!painting || !stroke) return
          onChange([
            ...strokes.slice(0, -1),
            { ...stroke, points: [...stroke.points, point] },
          ])
        }}
        onPointerUp={() => setPainting(false)}
        onPointerCancel={() => setPainting(false)}
        onPointerLeave={() => setPointer(null)}
        // A finger paints here; the page scrolls from beside the picture.
        className="size-full cursor-none touch-none opacity-55"
      />
      {pointer && (
        <span
          aria-hidden="true"
          style={{
            left: `${pointer.x * 100}%`,
            top: `${pointer.y * 100}%`,
            width: `${size * 100}%`,
          }}
          className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.6)]"
        />
      )}
    </div>
  )
}
