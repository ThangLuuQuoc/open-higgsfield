import { isClip, type MontageMedia } from "@/lib/montage"
import { fileUrl } from "@/lib/media"
import { cn } from "@/lib/utils"

/** A clip or photo of a montage as a still, with how long a clip is. */
export function MediaThumb({
  media,
  className,
  onLength,
}: {
  media: MontageMedia
  className?: string
  /** Told how long a clip is, once it has loaded. */
  onLength?: (seconds: number) => void
}) {
  const url = fileUrl(media.file)
  return (
    <span className={cn("on-media relative block overflow-clip bg-black", className)}>
      {isClip(media) ? (
        <video
          src={`${url}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          tabIndex={-1}
          aria-hidden="true"
          onLoadedMetadata={({ currentTarget }) => {
            const { duration } = currentTarget
            if (Number.isFinite(duration)) onLength?.(duration)
          }}
          className="pointer-events-none size-full object-cover"
        />
      ) : (
        // Served through a signed redirect, which the image optimizer cannot follow.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      )}
      {media.seconds !== undefined && (
        <span className="absolute bottom-1 left-1 rounded-[5px] bg-background/70 px-1 text-[10px]/4 font-semibold tabular-nums">
          {media.seconds.toFixed(media.seconds < 10 ? 1 : 0)}s
        </span>
      )}
    </span>
  )
}
