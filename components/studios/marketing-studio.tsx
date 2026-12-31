"use client"

import { useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { CheckIcon, SparkleIcon } from "lucide-react"

import {
  CalledElements,
  MentionButton,
  useMentions,
} from "@/components/elements/use-mentions"
import { PeopleButton, PeopleNotice } from "@/components/elements/people"
import { AdIdeas } from "@/components/studios/ad-ideas"
import { ProductCard, ProductLink } from "@/components/studios/product-link"
import { ProductSlots } from "@/components/studios/product-slots"
import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import { SaverSwitch } from "@/components/studio/saver-switch"
import {
  Composer,
  ComposerPrompt,
  pillSelectClass,
} from "@/components/studios/composer"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  DEFAULT_RESOLUTION,
  MARKETING_DURATIONS,
  PEOPLE_MODEL,
  STUDIO_MODELS,
  getStudioModel,
  saverVideoModel,
  type AspectRatio,
  type Resolution,
} from "@/lib/catalog"
import { useDraft, type DraftSettings } from "@/lib/draft"
import {
  callElements,
  creditCost,
  type MarketingSettings,
} from "@/lib/generation"
import { useJobs } from "@/lib/jobs"
import { readMentions, type StudioElement } from "@/lib/mentions"
import type { ImportedProduct, ProductFacts } from "@/lib/product"
import { useSaving } from "@/lib/saver"
import { pickedFormat } from "@/lib/studio-draft"
import {
  MARKETING_ASPECT_RATIOS,
  MARKETING_FORMATS,
  MARKETING_MAX_PRODUCTS,
  formatImage,
} from "@/lib/studios"
import { storedFile, type Upload } from "@/lib/upload"
import { keep } from "@/lib/utils"

/**
 * Marketing Studio: paste a link to the product or add photos of it, pick an
 * ad format from the cards, optionally brief it in the composer or choose a
 * script, and generate.
 */
export function MarketingStudio() {
  const draft = useDraft("marketing")
  return <MarketingForm key={draft.id} draft={draft.settings} />
}

function MarketingForm({ draft }: { draft: DraftSettings<"marketing"> }) {
  const router = useRouter()
  // Explore can open the studio with a format already picked.
  const [format, setFormat] = useState(
    () => draft.format ?? pickedFormat() ?? MARKETING_FORMATS[0].id
  )
  const [product, setProduct] = useState<ProductFacts | null>(
    draft.product ?? null
  )
  /** Every photo the product's page had; the ad uses some of `products`. */
  const [found, setFound] = useState<string[]>(
    (draft.product && draft.products) || []
  )
  const [products, setProducts] = useState<Upload[]>(() =>
    (draft.products ?? []).map((key) => storedFile(key))
  )
  /** How many product photos, or links to a product, are on their way. */
  const [uploading, setUploading] = useState(0)
  const [brief, setBrief] = useState(draft.prompt ?? "")
  const [modelId, setModelId] = useState(
    keep(
      STUDIO_MODELS.map((candidate) => candidate.id),
      draft.model
    )
  )
  const [duration, setDuration] = useState(
    keep<number>(MARKETING_DURATIONS, draft.duration)
  )
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    draft.aspectRatio ?? "9:16"
  )
  const [pickedResolution, setResolution] = useState<Resolution>(
    draft.resolution ?? DEFAULT_RESOLUTION
  )
  const saving = useSaving()
  // It always works from pictures, of the product at least.
  const model = saving
    ? saverVideoModel(STUDIO_MODELS, { references: true })
    : getStudioModel(modelId)
  const resolution = saving
    ? model.resolutions[0]
    : keep(model.resolutions, pickedResolution)

  const [ideasId, setIdeasId] = useState<string>()
  const ideas = useJobs("ad-ideas").find((job) => job.id === ideasId)
  const keys = products.map((upload) => upload.key)
  const full = products.length >= MARKETING_MAX_PRODUCTS
  const facts = product ?? undefined
  // A name that was cleared has to be filled in again, or removed with the rest.
  const nameless = product !== null && !product.name.trim()

  function trackUpload(busy: boolean) {
    setUploading((count) => count + (busy ? 1 : -1))
  }

  function takeImported(imported: ImportedProduct) {
    setProduct(imported.product)
    setFound(imported.photos)
    // After the member's own photos, as many as there is still room for.
    setProducts((current) =>
      [...current, ...imported.photos.map((key) => storedFile(key))].slice(
        0,
        MARKETING_MAX_PRODUCTS
      )
    )
  }

  function togglePhoto(key: string) {
    setProducts((current) => {
      const others = current.filter((upload) => upload.key !== key)
      if (others.length < current.length) return others
      return full ? current : [...current, storedFile(key)]
    })
  }

  function removeProduct() {
    setProduct(null)
    setFound([])
    setProducts((current) =>
      current.filter((upload) => !found.includes(upload.key))
    )
  }

  /** Brings somebody into the brief, and a model that takes their picture. */
  function castPerson(person: StudioElement) {
    setBrief((current) =>
      readMentions(current, [person]).called.length > 0
        ? current
        : `${current.trimEnd()} @${person.name} `.trimStart()
    )
    if (model.refusesPeople) setModelId(PEOPLE_MODEL.id)
  }

  function finish() {
    setProduct(null)
    setFound([])
    setProducts([])
    setBrief("")
    router.push("/studios/marketing/generations")
  }

  // A photo still uploading is not in `products` yet: Generate waits for it,
  // or the ad would be made, and charged, from the earlier photos alone.
  const mentions = useMentions(brief, setBrief)
  const base: MarketingSettings = {
    kind: "marketing",
    prompt: brief.trim(),
    format,
    model: model.id,
    product: facts,
    products: keys,
    duration,
    aspectRatio,
    resolution,
  }
  const { settings, problem } = callElements(base, mentions.called)
  // An empty form only waits to be filled in; nothing is wrong with it.
  const started = products.length > 0 || mentions.called.length > 0

  return (
    <>
      {/* The studio's own light, behind the hero. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-130 bg-linear-to-b from-primary/11 to-transparent"
      />

      <div className="relative flex flex-col items-center gap-4 pt-4 lg:pt-6">
        <p className="text-[13px]/4 font-semibold tracking-[0.08em] text-muted-foreground uppercase">
          Marketing Studio
        </p>
        <h1 className="max-w-190 text-center font-heading text-[30px]/8.5 font-bold tracking-[-0.02em] uppercase sm:text-[44px]/12 xl:text-[56px]/14.5">
          From product link to video ad
        </h1>
      </div>

      {product ? (
        <ProductCard
          product={product}
          photos={found}
          picked={keys}
          full={full}
          onChange={setProduct}
          onPick={togglePhoto}
          onRemove={removeProduct}
        />
      ) : (
        <ProductLink onImported={takeImported} onReadingChange={trackUpload} />
      )}

      <Composer>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <ComposerPrompt
            {...mentions.field}
            maxLength={2000}
            placeholder="Describe what happens in the ad, or leave it to the format. Type @ to bring in a saved product or character."
            aria-label="Brief"
          />
          {mentions.list}
          <CalledElements mentions={mentions} problem={started ? problem : null} />
          {mentions.called.some(({ type }) => type === "character") && (
            <PeopleNotice model={model} onSwitch={setModelId} />
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <MentionButton
              onStart={mentions.start}
              className="h-8 rounded-[9px] text-xs font-semibold"
            >
              Elements
            </MentionButton>
            <PeopleButton onPick={castPerson} />
            <OptionSelect
              label="Format"
              value={format}
              onValueChange={setFormat}
              options={MARKETING_FORMATS.map((candidate) => ({
                value: candidate.id,
                label: candidate.name,
                description: candidate.description,
              }))}
              className={pillSelectClass}
            />
            <OptionSelect
              label="Model"
              disabled={saving}
              value={model.id}
              onValueChange={setModelId}
              options={STUDIO_MODELS.map((candidate) => ({
                value: candidate.id,
                label: candidate.name,
                description: candidate.description,
                price: {
                  credits: creditCost({
                    ...settings,
                    model: candidate.id,
                    resolution: keep(candidate.resolutions, resolution),
                  }),
                },
              }))}
              className={pillSelectClass}
            />
            <SaverSwitch />
            <OptionSelect
              label="Aspect ratio"
              value={aspectRatio}
              onValueChange={setAspectRatio}
              options={MARKETING_ASPECT_RATIOS.map((value) => ({
                value,
                label: value,
              }))}
              className={pillSelectClass}
            />
            <OptionSelect
              label="Resolution"
              disabled={saving}
              value={resolution}
              onValueChange={setResolution}
              options={model.resolutions.map((value) => ({
                value,
                label: value,
              }))}
              className={pillSelectClass}
            />
            <OptionSelect
              label="Duration"
              value={duration}
              onValueChange={setDuration}
              options={MARKETING_DURATIONS.map((value) => ({
                value,
                label: `${value}s`,
              }))}
              className={pillSelectClass}
            />
          </div>
        </div>

        <div className="flex shrink-0 gap-2">
          <ProductSlots
            products={products}
            max={MARKETING_MAX_PRODUCTS}
            onChange={setProducts}
            onUploadingChange={trackUpload}
          />
        </div>

        <GenerateButton
          tall
          settings={problem || nameless || uploading > 0 ? null : settings}
          estimate={creditCost(settings)}
          onStarted={finish}
        />
      </Composer>

      <AdIdeas
        settings={{
          kind: "ad-ideas",
          prompt: brief.trim(),
          product: facts,
          products: keys,
          duration,
        }}
        ad={base}
        ready={
          (product !== null || products.length > 0) &&
          !nameless &&
          uploading === 0
        }
        job={ideas}
        chosen={brief}
        onStarted={(job) => setIdeasId(job.id)}
        onChoose={(idea) => {
          setFormat(idea.format)
          setBrief(idea.brief)
        }}
        onAllStarted={finish}
      />

      <div className="relative flex flex-col items-center gap-3.5">
        <h2 className="flex items-center gap-2 text-[15px]/5 font-semibold">
          <SparkleIcon
            aria-hidden="true"
            className="size-3.5 fill-primary text-primary"
          />
          Pick a format
        </h2>

        <ToggleGroup
          value={[format]}
          onValueChange={([next]) => next && setFormat(next as string)}
          spacing={3}
          aria-label="Format"
          className="grid w-full grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] items-stretch sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]"
        >
          {MARKETING_FORMATS.map((candidate, index) => (
            <ToggleGroupItem
              key={candidate.id}
              value={candidate.id}
              className="group/format on-media relative h-auto min-w-0 flex-col items-start justify-end overflow-clip rounded-xl border-2 border-transparent p-3 text-left whitespace-normal aspect-3/4 aria-pressed:border-primary"
            >
              <Image
                src={formatImage(candidate.id)}
                alt=""
                fill
                priority={index === 0}
                sizes="(min-width: 1280px) 17vw, (min-width: 640px) 33vw, 50vw"
                className="object-cover"
              />
              {/* Darkens the bottom of the artwork so the name stays readable. */}
              <span className="absolute inset-x-0 bottom-0 h-[55%] bg-linear-to-b from-transparent to-background/90" />
              <span className="absolute top-2.5 right-2.5 hidden size-5.5 items-center justify-center rounded-full bg-primary text-primary-foreground group-aria-pressed/format:flex">
                <CheckIcon
                  aria-hidden="true"
                  className="size-3"
                  strokeWidth={3.5}
                />
              </span>
              <span className="relative font-heading text-base/5 font-bold uppercase group-aria-pressed/format:text-primary">
                {candidate.name}
              </span>
              <span className="relative text-xs/4 font-normal text-soft">
                {candidate.description}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </>
  )
}
