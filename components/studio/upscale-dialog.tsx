"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { GenerateButton } from "@/components/studio/generate-button"
import { OptionSelect } from "@/components/studio/option-select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  IMAGE_UPSCALE,
  VIDEO_UPSCALE_MODELS,
  upscaleTargets,
  type UpscaleResolution,
} from "@/lib/catalog"
import { clipOf, creditCost, upscaleSettings, type Job } from "@/lib/generation"
import { keep } from "@/lib/utils"

const SIZE_NAMES: Record<UpscaleResolution, string> = {
  "1080p": "1080p",
  "4k": "4K",
}

function UpscaleForm({
  job,
  source,
  onStarted,
}: {
  job: Job
  source: string
  onStarted: () => void
}) {
  const clip = clipOf(job.settings)
  const size = job.outputs.find((output) => output.key === source)?.size
  const targets = clip ? upscaleTargets(clip.resolution) : []
  const [model, setModel] = useState(VIDEO_UPSCALE_MODELS[0].id)
  const [picked, setPicked] = useState<UpscaleResolution>("4k")
  const resolution = keep(targets, picked)
  const settingsFor = (model: string) =>
    upscaleSettings(job.settings, { source, size, model, resolution })

  return (
    <>
      {clip && (
        <>
          <OptionSelect
            stacked
            label="Model"
            value={model}
            onValueChange={setModel}
            options={VIDEO_UPSCALE_MODELS.map((candidate) => ({
              value: candidate.id,
              label: candidate.name,
              description: candidate.description,
              price: { credits: creditCost(settingsFor(candidate.id)!) },
            }))}
          />
          <div className="flex flex-col gap-2">
            <Label id="upscale-size" className="text-xs text-muted-foreground">
              Size
            </Label>
            <ToggleGroup
              value={[resolution]}
              onValueChange={([next]) =>
                next && setPicked(next as UpscaleResolution)
              }
              variant="outline"
              spacing={2}
              aria-labelledby="upscale-size"
              className="w-full"
            >
              {targets.map((target) => (
                <ToggleGroupItem
                  key={target}
                  value={target}
                  className="h-10 flex-1 rounded-[12px] text-[13px] font-semibold text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground"
                >
                  {SIZE_NAMES[target]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </>
      )}
      <GenerateButton
        settings={settingsFor(model)}
        label="Upscale"
        onStarted={onStarted}
      />
    </>
  )
}

/** Makes one result larger. The copy lands in the library beside the original. */
export function UpscaleDialog({
  job,
  index,
  open,
  onOpenChange,
  onStarted,
}: {
  job: Job
  index: number
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called once it runs, as this leaves for the library. */
  onStarted?: () => void
}) {
  const router = useRouter()
  const source = job.outputs[index]?.key
  const isClip = clipOf(job.settings) !== null

  return (
    <Dialog open={open && source !== undefined} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {isClip ? "Upscale this video" : "Upscale this image"}
          </DialogTitle>
          <DialogDescription>
            {isClip
              ? "Adds pixels and detail and keeps the sound. The original stays as it is."
              : `${IMAGE_UPSCALE.name} redraws it at about 4K, 8 megapixels. The original stays as it is.`}
          </DialogDescription>
        </DialogHeader>
        {source && (
          <UpscaleForm
            job={job}
            source={source}
            onStarted={() => {
              onOpenChange(false)
              onStarted?.()
              router.push("/library")
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
