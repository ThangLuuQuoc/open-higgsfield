"use client"

import { useState } from "react"

import type { Measured } from "@/components/edit/retouch-form"
import { GenerateButton } from "@/components/studio/generate-button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  CAPTION_LINE_MAX,
  CAPTION_STYLES,
  groupWords,
  spreadWords,
  type CaptionLine,
  type CaptionStyle,
} from "@/lib/captions"
import { CAPTIONS_MAX_SECONDS } from "@/lib/catalog"
import { useDraft } from "@/lib/draft"
import { creditCost, type CaptionsSettings, type Job } from "@/lib/generation"
import { cn } from "@/lib/utils"

type CaptionsFormProps = {
  file: string
  picture: Measured | undefined
  /** The video on screen, to show the moment a caption is about. */
  video: HTMLVideoElement | null
  /** What made the file, if it was made here. */
  current: Job | undefined
  onStarted: (job: Job) => void
}

/** Each caption style, written the way it comes out. */
const SAMPLES: Record<
  CaptionStyle,
  { frame?: string; words: [string, string] }
> = {
  pop: {
    frame: "text-[15px] [text-shadow:0_0_3px_#000,0_0_3px_#000]",
    // The colour that is written on the video, whatever the app's theme is.
    words: ["text-white", "text-[#d1fe17]"],
  },
  classic: {
    frame: "text-xs [text-shadow:0_0_3px_#000,0_0_3px_#000]",
    words: ["text-white", "text-white"],
  },
  box: {
    frame: "text-xs rounded-sm bg-black/75 px-1.5 py-0.5",
    words: ["text-white", "text-white"],
  },
}

function clock(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${(seconds % 60).toFixed(1).padStart(4, "0")}`
}

/** Starts over for another file, or for something to make again. */
export function CaptionsForm(props: CaptionsFormProps) {
  const { id, settings } = useDraft("captions")
  // The lines of a captioned video arrive a moment after the file does.
  const key = `${props.file} ${props.current?.id} ${id}`
  return <Form key={key} asked={settings.style} {...props} />
}

function Form({
  file,
  picture,
  video,
  current,
  onStarted,
  asked,
}: CaptionsFormProps & { asked?: CaptionStyle }) {
  const made =
    current?.settings.kind === "captions" ? current.settings : undefined
  const [style, setStyle] = useState<CaptionStyle>(
    asked ?? made?.style ?? CAPTION_STYLES[0].id
  )
  const [lines, setLines] = useState<CaptionLine[] | undefined>(made?.lines)
  const seconds = picture?.duration ?? 0
  const tooLong = seconds > CAPTIONS_MAX_SECONDS
  const blank = lines?.every(({ text }) => !text.trim())

  const settings: CaptionsSettings = {
    kind: "captions",
    prompt: "",
    // Captions are written on the video without any, not over the old ones.
    source: made?.source ?? file,
    seconds,
    style,
    ...(lines && {
      lines:
        style === made?.style
          ? lines
          : // Another style shows more or fewer words at a time.
            groupWords(lines.flatMap(spreadWords), style),
    }),
  }

  return (
    <>
      <ToggleGroup
        value={[style]}
        onValueChange={([next]) => next && setStyle(next as CaptionStyle)}
        spacing={1.5}
        aria-label="Style"
        className="grid w-full shrink-0 grid-cols-3"
      >
        {CAPTION_STYLES.map(({ id, name }) => {
          const { frame, words } = SAMPLES[id]
          return (
            <ToggleGroupItem
              key={id}
              value={id}
              className="h-20 min-w-0 flex-col gap-2 rounded-[12px] border-[1.5px] border-transparent bg-card px-1 text-xs font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:bg-card aria-pressed:text-foreground"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-full items-center justify-center rounded-md bg-linear-to-br from-[#8a7a68] to-[#4a5560]"
              >
                <span className={cn("font-bold", frame)}>
                  <span className={words[0]}>Your </span>
                  <span className={words[1]}>words</span>
                </span>
              </span>
              {name}
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
      <p className="shrink-0 text-xs/4.5 text-muted-foreground">
        {CAPTION_STYLES.find(({ id }) => id === style)!.direction}
      </p>

      {lines ? (
        <section className="flex shrink-0 flex-col gap-2">
          <h2 className="text-xs/4 font-semibold">What is written</h2>
          <ol className="flex flex-col gap-1">
            {lines.map((line, index) => (
              <li key={index} className="flex items-center gap-2">
                <span className="w-11 shrink-0 text-right text-[11px]/4 text-faint tabular-nums">
                  {clock(line.start)}
                </span>
                <Input
                  value={line.text}
                  maxLength={CAPTION_LINE_MAX}
                  aria-label={`Caption at ${clock(line.start)}`}
                  onFocus={() => {
                    if (!video) return
                    video.pause()
                    video.currentTime = line.start + 0.05
                  }}
                  onChange={({ target }) =>
                    setLines(
                      lines.map((other, at) =>
                        at === index ? { ...other, text: target.value } : other
                      )
                    )
                  }
                  className="h-8 text-[13px] md:text-[13px]"
                />
              </li>
            ))}
          </ol>
          <p className="text-xs/4.5 text-muted-foreground">
            Correct any word, or empty a line to leave it out. Then write them
            again.
          </p>
        </section>
      ) : (
        <p className="shrink-0 text-xs/4.5 text-muted-foreground">
          What is said in the video is written down for you, in whatever
          language it is. You can correct it afterwards.
        </p>
      )}

      {current?.settings.kind === "montage" && current.settings.captions && (
        <p className="shrink-0 text-xs/4.5 text-muted-foreground">
          This montage already has captions. To change them, open it and build it
          again: here they would be written on top.
        </p>
      )}
      {tooLong && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          Captions go on videos of up to {CAPTIONS_MAX_SECONDS / 60} minutes.
        </p>
      )}
      <GenerateButton
        settings={picture && !tooLong && !blank ? settings : null}
        estimate={creditCost(settings)}
        label={lines ? "Write them again" : "Add captions"}
        onStarted={onStarted}
      />
    </>
  )
}
