"use client"

import { useState } from "react"
import { MusicIcon, XIcon } from "lucide-react"

import { LibraryPicker } from "@/components/library/library-picker"
import { MediaThumb } from "@/components/montage/media-thumb"
import { OptionSelect } from "@/components/studio/option-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { CAPTION_STYLES } from "@/lib/captions"
import {
  REFRAME_RESOLUTIONS,
  SPEECH_MODELS,
  VOICES,
  toCredits,
} from "@/lib/catalog"
import {
  MONTAGE_CARD_LIMITS,
  isClip,
  type Montage,
  type MontageLook,
  type MontageRatio,
} from "@/lib/montage"
import { addMusic, editCard, editLook } from "@/lib/montage-store"
import { trackOf } from "@/lib/soundtrack"
import { MARKETING_ASPECT_RATIOS } from "@/lib/studios"

const headingClass = "font-heading text-lg/5.5 font-bold uppercase"
const chipClass =
  "h-9 rounded-[10px] border border-input px-3 text-xs font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-foreground"

function Music({ music }: { music: MontageLook["music"] }) {
  const [picking, setPicking] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function add(...[picked]: Parameters<typeof addMusic>) {
    setAdding(true)
    setError(null)
    try {
      await addMusic(picked)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {music ? (
        <div className="flex h-10 items-center gap-3 rounded-[12px] border px-3 text-xs">
          <MusicIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-primary"
          />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {music.name}
          </span>
          <div className="w-24 shrink-0">
            <Slider
              value={[music.volume]}
              max={100}
              step={1}
              aria-label="Volume of the music"
              onValueChange={(next) =>
                editLook({
                  music: {
                    ...music,
                    volume: Array.isArray(next) ? next[0] : next,
                  },
                })
              }
            />
          </div>
          <span className="w-8 text-right tabular-nums">{music.volume}%</span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Remove the music"
            onClick={() => editLook({ music: null })}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          disabled={adding}
          onClick={() => setPicking(true)}
          className="h-10 rounded-[12px] font-semibold"
        >
          {adding ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <MusicIcon data-icon="inline-start" />
          )}
          Add music
        </Button>
      )}
      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}
      <LibraryPicker
        media={["audio"]}
        open={picking}
        onOpenChange={setPicking}
        onPick={(job) => {
          const { file, name } = trackOf(job)
          // Under a voice, so quieter than on its own.
          void add({ file, name: name || "Music", volume: 20 })
        }}
      />
    </div>
  )
}

/** The voice, the captions, the music and the shapes of the video. */
export function LookPanel({ look }: { look: MontageLook }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={headingClass}>Sound and look</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <OptionSelect
          label="Voice"
          value={look.voice}
          onValueChange={(voice) => editLook({ voice })}
          options={VOICES.map(({ id, name, tone }) => ({
            value: id,
            label: `${name} · ${tone}`,
          }))}
        />
        <OptionSelect
          label="Voice model"
          value={look.model}
          onValueChange={(model) => editLook({ model })}
          options={SPEECH_MODELS.map((model) => ({
            value: model.id,
            label: model.name,
            description: model.description,
            price: {
              credits: toCredits(model.usdPerChar * 1000),
              suffix: "/ 1k chars",
            },
          }))}
        />
        <OptionSelect
          label="Captions"
          value={look.captions}
          onValueChange={(captions) => editLook({ captions })}
          options={[
            ...CAPTION_STYLES.map(({ id, name, direction }) => ({
              value: id as MontageLook["captions"],
              label: `${name} captions`,
              description: direction,
            })),
            {
              value: "none" as const,
              label: "No captions",
              description: "Only the voice.",
            },
          ]}
        />
        <OptionSelect
          label="Resolution"
          value={look.resolution}
          onValueChange={(resolution) => editLook({ resolution })}
          options={REFRAME_RESOLUTIONS.map((value) => ({
            value,
            label: value,
          }))}
        />
      </div>
      <Music music={look.music} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <ToggleGroup
          multiple
          value={look.aspectRatios}
          onValueChange={(picked) =>
            editLook({
              aspectRatios: MARKETING_ASPECT_RATIOS.filter((ratio) =>
                (picked as MontageRatio[]).includes(ratio)
              ),
            })
          }
          spacing={1.5}
          aria-label="Shapes"
        >
          {MARKETING_ASPECT_RATIOS.map((ratio) => (
            <ToggleGroupItem key={ratio} value={ratio} className={chipClass}>
              {ratio}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs/4.5 text-muted-foreground">
          Each shape is a video of its own.
        </p>
      </div>
    </section>
  )
}

/** The last seconds: product, price and what to do next. */
export function CardPanel({ montage }: { montage: Montage }) {
  const { card, media } = montage
  // Numbered as they are among the clips and photos.
  const photos = media.flatMap((item, index) =>
    isClip(item) ? [] : [{ photo: item, number: index + 1 }]
  )
  const fields = [
    { name: "name", label: "Product", placeholder: "Name of the product" },
    { name: "price", label: "Price", placeholder: "329.000đ" },
    {
      name: "action",
      label: "Call to action",
      placeholder: "Message us to order",
    },
  ] as const

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className={headingClass}>End card</h2>
        <Toggle
          size="sm"
          variant="outline"
          pressed={card.on}
          onPressedChange={(on) => editCard({ on })}
          aria-label="End with a card"
          className="px-3 text-xs font-semibold aria-pressed:border-primary"
        >
          {card.on ? "On" : "Off"}
        </Toggle>
      </div>
      {card.on && (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {fields.map(({ name, label, placeholder }) => (
              <Input
                key={name}
                value={card[name]}
                onChange={({ target }) => editCard({ [name]: target.value })}
                maxLength={MONTAGE_CARD_LIMITS[name]}
                placeholder={placeholder}
                aria-label={label}
                className="h-10 rounded-[12px]"
              />
            ))}
          </div>
          {photos.length > 0 && (
            <ul
              aria-label="Photo on the card"
              className="flex flex-wrap gap-1.5"
            >
              {photos.map(({ photo, number }) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    aria-label={`Photo ${number} on the card`}
                    aria-pressed={photo.id === card.mediaId}
                    onClick={() =>
                      editCard({
                        mediaId: photo.id === card.mediaId ? null : photo.id,
                      })
                    }
                    className="block overflow-clip rounded-lg border-2 border-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary"
                  >
                    <MediaThumb media={photo} className="size-14" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
