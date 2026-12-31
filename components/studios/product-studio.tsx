"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { MinusIcon, PlusIcon, SparkleIcon } from "lucide-react"

import { PeopleGrid } from "@/components/elements/people"
import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { SaverSwitch } from "@/components/studio/saver-switch"
import { UploadSlot } from "@/components/studio/upload-slot"
import {
  Composer,
  ComposerPrompt,
  pillClass,
  pillSelectClass,
} from "@/components/studios/composer"
import { ProductSlots, slotClass } from "@/components/studios/product-slots"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_MAX_COUNT,
  PRODUCT_MODELS,
  saverImageModel,
  type ImageAspectRatio,
} from "@/lib/catalog"
import { useDraft, type DraftSettings } from "@/lib/draft"
import {
  callElements,
  creditCost,
  type ProductSettings,
} from "@/lib/generation"
import { useSaving } from "@/lib/saver"
import {
  LIPSYNC_LINE_MAX,
  PRODUCT_MAX_PHOTOS,
  PRODUCT_MODES,
  PRODUCT_SCENES,
  getProductMode,
  type ProductMode,
} from "@/lib/studios"
import { storedFile, type Upload } from "@/lib/upload"
import { keep } from "@/lib/utils"

/** The shape each mode is usually wanted in. */
const SHAPES: Record<ProductMode, ImageAspectRatio> = {
  photo: "1:1",
  "try-on": "3:4",
  avatar: "9:16",
}

/** Who is in the photo: a character with its pictures, or one uploaded photo. */
type Person = {
  id?: string
  /** What a ready-made person sounds like. */
  voice?: ProductSettings["voice"]
  pictures: Upload[]
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[15px]/5 font-semibold">
      <SparkleIcon
        aria-hidden="true"
        className="size-3.5 fill-primary text-primary"
      />
      {children}
    </h2>
  )
}

/**
 * Product Studio: add photos of the product, pick what to make of it, where
 * and with whom, and get pictures. A picture of a product host goes on to
 * Lipsync Studio once the member is happy with it.
 */
export function ProductStudio() {
  const draft = useDraft("product")
  return <ProductForm key={draft.id} draft={draft.settings} />
}

function ProductForm({ draft }: { draft: DraftSettings<"product"> }) {
  const router = useRouter()
  const [modeId, setMode] = useState<ProductMode>(draft.mode ?? "photo")
  const [products, setProducts] = useState<Upload[]>(() =>
    (draft.products ?? []).map((key) => storedFile(key))
  )
  const [person, setPerson] = useState<Person | null>(() =>
    draft.person?.length
      ? {
          id: draft.personId,
          voice: draft.voice,
          pictures: draft.person.map((key) => storedFile(key)),
        }
      : null
  )
  /** How many files are on their way. */
  const [uploading, setUploading] = useState(0)
  const [prompt, setPrompt] = useState(draft.prompt ?? "")
  const [line, setLine] = useState(draft.line ?? "")
  const [scene, setScene] = useState(draft.scene ?? PRODUCT_SCENES[0].id)
  const saving = useSaving()
  const [pickedId, setModelId] = useState(
    keep(
      PRODUCT_MODELS.map((candidate) => candidate.id),
      draft.model
    )
  )
  /** Follows the mode until the member picks one. */
  const [pickedRatio, setRatio] = useState(draft.aspectRatio)
  const [count, setCount] = useState(draft.count ?? 1)

  const mode = getProductMode(modeId)!
  const aspectRatio = pickedRatio ?? SHAPES[mode.id]
  const peopled = mode.id !== "photo"
  const mentions = useMentions(prompt, setPrompt)

  function trackUpload(busy: boolean) {
    setUploading((current) => current + (busy ? 1 : -1))
  }

  const modelId = saving ? saverImageModel(PRODUCT_MODELS, 1).id : pickedId
  const base: ProductSettings = {
    kind: "product",
    mode: mode.id,
    prompt: prompt.trim(),
    products: products.map((upload) => upload.key),
    person: peopled ? (person?.pictures ?? []).map(({ key }) => key) : [],
    ...(peopled && person?.id && { personId: person.id }),
    ...(peopled && person?.voice && { voice: person.voice }),
    scene,
    ...(mode.id === "avatar" && line.trim() && { line: line.trim() }),
    model: modelId,
    aspectRatio,
    count,
  }
  const { settings, problem } = callElements(base, mentions.called)
  // An empty form only waits to be filled in; nothing is wrong with it.
  const started = products.length > 0 || mentions.called.length > 0

  return (
    <>
      <div className="flex flex-col items-center gap-4 pt-4 lg:pt-6">
        <p className="text-[13px]/4 font-semibold tracking-[0.08em] text-muted-foreground uppercase">
          Product Studio
        </p>
        <h1 className="max-w-190 text-center font-heading text-[30px]/8.5 font-bold tracking-[-0.02em] uppercase sm:text-[44px]/12 xl:text-[56px]/14.5">
          Sell it without a <span className="text-primary">photoshoot</span>
        </h1>
      </div>

      <div className="flex flex-col items-center gap-2.5">
        <ToggleGroup
          value={[mode.id]}
          onValueChange={([next]) => next && setMode(next as ProductMode)}
          spacing={1}
          aria-label="What to make"
          className="rounded-[12px] bg-card p-1"
        >
          {PRODUCT_MODES.map((option) => (
            <ToggleGroupItem
              key={option.id}
              value={option.id}
              className="rounded-lg px-3.5 text-[13px] text-muted-foreground aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground"
            >
              {option.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-center text-[13px]/4.75 text-muted-foreground">
          {mode.description}
        </p>
      </div>

      <Composer>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <ComposerPrompt
            {...mentions.field}
            maxLength={2000}
            placeholder={mode.placeholder}
            aria-label="Wishes"
          />
          {mentions.list}
          {mode.id === "avatar" && (
            <div className="flex flex-col gap-1.5">
              <Input
                value={line}
                onChange={(event) => setLine(event.target.value)}
                maxLength={LIPSYNC_LINE_MAX}
                placeholder="What will they say? You can also add it later"
                aria-label="What they will say"
                className="h-9 rounded-[9px] text-[13px] md:text-[13px]"
              />
              <p className="text-xs/4.5 text-muted-foreground">
                First the picture. When you like one, open it and press Make it
                talk.
              </p>
            </div>
          )}
          <CalledElements mentions={mentions} problem={started ? problem : null} />
          <div className="flex flex-wrap items-center gap-1.5">
            <MentionButton
              onStart={mentions.start}
              className="h-8 rounded-[9px] text-xs font-semibold"
            >
              Elements
            </MentionButton>
            <OptionSelect
              label="Model"
              disabled={saving}
              value={modelId}
              onValueChange={setModelId}
              options={PRODUCT_MODELS.map((candidate) => ({
                value: candidate.id,
                label: candidate.name,
                description: candidate.description,
                price: {
                  credits: creditCost({ ...settings, model: candidate.id }),
                },
              }))}
              className={pillSelectClass}
            />
            <SaverSwitch />
            <OptionSelect
              label="Aspect ratio"
              value={aspectRatio}
              onValueChange={setRatio}
              options={IMAGE_ASPECT_RATIOS.map((value) => ({
                value,
                label: value,
              }))}
              className={pillSelectClass}
            />
            <div className={`${pillClass} gap-1 px-1`}>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Fewer images"
                disabled={count <= 1}
                onClick={() => setCount(count - 1)}
              >
                <MinusIcon />
              </Button>
              <span aria-live="polite" className="tabular-nums">
                {count}/{IMAGE_MAX_COUNT}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="More images"
                disabled={count >= IMAGE_MAX_COUNT}
                onClick={() => setCount(count + 1)}
              >
                <PlusIcon />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-2">
          <ProductSlots
            products={products}
            max={PRODUCT_MAX_PHOTOS}
            onChange={setProducts}
            onUploadingChange={trackUpload}
          />
          {peopled && (
            <UploadSlot
              kind="image"
              label="Person"
              value={person?.pictures[0] ?? null}
              onChange={(upload) =>
                setPerson(upload && { pictures: [upload] })
              }
              onUploadingChange={trackUpload}
              className={slotClass}
            />
          )}
        </div>

        <GenerateButton
          tall
          settings={problem || uploading > 0 ? null : settings}
          estimate={creditCost(settings)}
          onStarted={() => router.push("/studios/product/generations")}
        />
      </Composer>

      {peopled && (
        <section className="flex flex-col items-center gap-3.5">
          <SectionTitle>Pick a person, or add your own photo</SectionTitle>
          <PeopleGrid
            value={person?.id}
            onPick={({ id, images }, member) =>
              setPerson({
                id,
                voice: member?.voice,
                pictures: images.map((key) => storedFile(key)),
              })
            }
            className="sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]"
          />
        </section>
      )}

      <section className="flex flex-col items-center gap-3.5">
        <SectionTitle>Pick a place</SectionTitle>
        <ToggleGroup
          value={[scene]}
          onValueChange={([next]) => next && setScene(next as string)}
          spacing={2}
          aria-label="Place"
          className="flex-wrap justify-center"
        >
          {PRODUCT_SCENES.map((option) => (
            <ToggleGroupItem
              key={option.id}
              value={option.id}
              className="h-9 rounded-full border border-input bg-card px-4 text-[13px] font-medium text-subtle aria-pressed:border-primary aria-pressed:bg-card aria-pressed:text-primary"
            >
              {option.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>
    </>
  )
}
