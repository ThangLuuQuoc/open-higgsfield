"use client"

import { useState } from "react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ImagePlusIcon,
  MicIcon,
  Trash2Icon,
  Volume2Icon,
} from "lucide-react"

import { MediaThumb } from "@/components/montage/media-thumb"
import { ComposerPrompt } from "@/components/studios/composer"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Toggle } from "@/components/ui/toggle"
import {
  MONTAGE_LINE_MAX,
  isClip,
  lineProblem,
  lineSeconds,
  type MontageLine,
  type MontageMedia,
} from "@/lib/montage"
import { editLine, moveLine, removeLine } from "@/lib/montage-store"
import { cn } from "@/lib/utils"

/** What is seen while a line is said: a still that opens the others. */
function PicturePicker({
  line,
  media,
  label,
}: {
  line: MontageLine
  media: MontageMedia[]
  label: string
}) {
  const [open, setOpen] = useState(false)
  const picked = media.find(({ id }) => id === line.mediaId)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Picture of ${label}`}
        className={cn(
          "flex h-24 w-18 shrink-0 items-center justify-center overflow-clip rounded-lg border outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50",
          !picked && "border-dashed border-input bg-muted text-subtle"
        )}
      >
        {picked ? (
          <MediaThumb media={picked} className="size-full" />
        ) : (
          <ImagePlusIcon aria-hidden="true" className="size-5" />
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        {media.length === 0 ? (
          <p className="p-2 text-[13px]/4.75 text-muted-foreground">
            Add clips and photos first.
          </p>
        ) : (
          <ul className="grid grid-cols-4 gap-1.5">
            {media.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-label={`${isClip(item) ? "Clip" : "Photo"} ${index + 1}`}
                  aria-pressed={item.id === line.mediaId}
                  onClick={() => {
                    setOpen(false)
                    editLine(line.id, {
                      mediaId: item.id,
                      // A photo cannot speak for itself.
                      ...(!isClip(item) && { sound: "voice" }),
                    })
                  }}
                  className="block w-full overflow-clip rounded-md border-2 border-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary"
                >
                  <MediaThumb media={item} className="aspect-square" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}

/** One line of the script: what is seen, what is said, and by whom. */
export function LineCard({
  line,
  media,
  label,
  first = false,
  last = false,
  fixed = false,
}: {
  line: MontageLine
  media: MontageMedia[]
  /** "line 3" or "opening B", as it is called in sentences. */
  label: string
  first?: boolean
  last?: boolean
  /** Has no place among the others to be moved from. */
  fixed?: boolean
}) {
  const picture = media.find(({ id }) => id === line.mediaId)
  const own = line.sound === "clip"
  const problem = lineProblem(line, media)

  return (
    <li className="flex gap-3 rounded-xl border bg-card p-2.5">
      <PicturePicker line={line} media={media} label={label} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-0.5">
          <h3 className="mr-auto flex items-baseline gap-2 text-[13px]/4 font-semibold first-letter:uppercase">
            <span className="first-letter:uppercase">{label}</span>
            <span className="text-xs font-normal text-faint tabular-nums">
              {lineSeconds(line, media).toFixed(1)}s
            </span>
          </h3>
          {picture && isClip(picture) && (
            <Toggle
              size="sm"
              pressed={own}
              onPressedChange={(pressed) =>
                editLine(line.id, { sound: pressed ? "clip" : "voice" })
              }
              aria-label={`Use the clip’s own sound for ${label}`}
              className="h-7 gap-1.5 px-2 text-xs font-medium text-muted-foreground aria-pressed:text-primary"
            >
              {own ? <Volume2Icon /> : <MicIcon />}
              <span className="max-sm:sr-only">
                {own ? "Clip’s sound" : "Voiceover"}
              </span>
            </Toggle>
          )}
          {!fixed && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${label} up`}
                disabled={first}
                onClick={() => moveLine(line.id, -1)}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${label} down`}
                disabled={last}
                onClick={() => moveLine(line.id, 1)}
              >
                <ArrowDownIcon />
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${label}`}
            onClick={() => removeLine(line.id)}
          >
            <Trash2Icon />
          </Button>
        </div>
        <ComposerPrompt
          value={line.text}
          onChange={({ target }) => editLine(line.id, { text: target.value })}
          maxLength={MONTAGE_LINE_MAX}
          placeholder={
            own
              ? "What is said in the clip, for the captions. May stay empty."
              : "What the voice says while this is seen."
          }
          aria-label={`Words of ${label}`}
          className="min-h-12"
        />
        {line.like && (
          <p className="text-xs/4.5 text-faint">
            In the sample, {line.like.seconds.toFixed(1)}s: {line.like.shot}
          </p>
        )}
        {problem && (
          <p className="text-xs/4.5 text-muted-foreground">{problem}</p>
        )}
      </div>
    </li>
  )
}
