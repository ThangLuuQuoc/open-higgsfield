"use client"

import { useId, useState } from "react"

import { OptionSelect } from "@/components/studio/option-select"
import { UploadSlot } from "@/components/studio/upload-slot"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { VOICES } from "@/lib/catalog"
import { deleteElement, saveElement } from "@/lib/element-store"
import {
  ELEMENT_DESCRIPTION_MAX,
  ELEMENT_MAX_IMAGES,
  ELEMENT_NAME_MAX,
  ELEMENT_TYPES,
  toName,
  type ElementType,
  type StudioElement,
} from "@/lib/mentions"
import { storedFile, type Upload } from "@/lib/upload"

const HINTS: Record<ElementType, { pictures: string; description: string }> = {
  character: {
    pictures: "Clear shots of one face, and one of the whole figure.",
    description: "A baker in her thirties, always in a green apron",
  },
  place: {
    pictures: "The same place from a few sides, with nobody in it.",
    description: "A small café with tall windows and brick walls",
  },
  product: {
    pictures: "The product alone, with its label in sight.",
    description: "A 30 ml glass bottle with a gold dropper",
  },
}

/** Leaves the voice to whatever model films the character. */
const ANY_VOICE = "any"

/** What every video model that takes pictures can read. */
async function checkPicture(file: File) {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    return "Use a JPEG or PNG."
  }
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return "That file could not be read."
  const { width, height } = bitmap
  bitmap.close()
  if (Math.min(width, height) < 300) return "Too small: use 300 pixels or more."
  if (Math.max(width, height) > 6000)
    return "Too large: use 6000 pixels or less."
  if (Math.max(width / height, height / width) > 2.5) return "Too narrow."
  return null
}

function ElementForm({
  element,
  picture,
  onSaved,
}: {
  element?: StudioElement
  picture?: string
  onSaved: (element: StudioElement) => void
}) {
  const id = useId()
  const [type, setType] = useState<ElementType>(element?.type ?? "character")
  const [name, setName] = useState(element?.name ?? "")
  const [description, setDescription] = useState(element?.description ?? "")
  const [pictures, setPictures] = useState<Upload[]>(() =>
    (element?.images ?? (picture ? [picture] : [])).map((key) =>
      storedFile(key)
    )
  )
  const [voice, setVoice] = useState(element?.voice ?? ANY_VOICE)
  const [uploading, setUploading] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Spaces become hyphens as they are saved, so this shows what to type.
  const called = toName(name)
  const hint = HINTS[type]

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const images = pictures.map((upload) => upload.key)
      onSaved(
        await saveElement(
          {
            type,
            name,
            description,
            images,
            voice: type === "character" && voice !== ANY_VOICE ? voice : null,
          },
          element?.id
        )
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        // The dialog can be open over a form of its own.
        event.stopPropagation()
        void save()
      }}
      className="flex flex-col gap-4.5"
    >
      <ToggleGroup
        value={[type]}
        onValueChange={([next]) => next && setType(next as ElementType)}
        spacing={1}
        aria-label="Type"
        className="w-full rounded-[12px] bg-secondary p-1"
      >
        {ELEMENT_TYPES.map((option) => (
          <ToggleGroupItem
            key={option.id}
            value={option.id}
            className="flex-1 rounded-lg text-[13px] text-muted-foreground aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-foreground"
          >
            {option.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm/none font-medium">Pictures</legend>
        <div className="grid grid-cols-4 gap-2">
          {pictures.map((upload, index) => (
            <UploadSlot
              key={upload.key}
              kind="image"
              label={index === 0 ? "Main" : `${index + 1}`}
              value={upload}
              onChange={() =>
                setPictures((current) =>
                  current.filter((candidate) => candidate.key !== upload.key)
                )
              }
              className="aspect-square"
            />
          ))}
          {pictures.length < ELEMENT_MAX_IMAGES && (
            <UploadSlot
              // A fresh slot after each upload.
              key={pictures.length}
              kind="image"
              label="Add"
              value={null}
              checkFile={checkPicture}
              onChange={(upload) =>
                upload && setPictures((current) => [...current, upload])
              }
              onUploadingChange={(busy) =>
                setUploading((count) => count + (busy ? 1 : -1))
              }
              className="aspect-square"
            />
          )}
        </div>
        <p className="text-xs/4.5 text-muted-foreground">
          {hint.pictures}
          {type === "character" &&
            " Only use the likeness of someone who agreed to it."}
        </p>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <InputGroup className="h-10">
          <InputGroupAddon>@</InputGroupAddon>
          <InputGroupInput
            id={`${id}-name`}
            value={name}
            maxLength={ELEMENT_NAME_MAX}
            autoComplete="off"
            aria-describedby={`${id}-called`}
            onChange={(event) => setName(event.target.value)}
          />
        </InputGroup>
        <p id={`${id}-called`} className="text-xs/4.5 text-muted-foreground">
          {name.trim() && !called
            ? "Use letters, digits and hyphens."
            : `Type @${called ?? "name"} in a prompt to bring it in.`}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-description`}>
          Description
          <span className="font-normal text-faint">Optional</span>
        </Label>
        <Textarea
          id={`${id}-description`}
          value={description}
          maxLength={ELEMENT_DESCRIPTION_MAX}
          placeholder={hint.description}
          onChange={(event) => setDescription(event.target.value)}
          className="max-h-28 resize-none placeholder:text-faint"
        />
      </div>

      {type === "character" && (
        <div className="flex flex-col gap-2">
          <OptionSelect
            stacked
            label="Voice"
            value={voice}
            onValueChange={setVoice}
            options={[
              { value: ANY_VOICE, label: "Any that fits" },
              ...VOICES.map(({ id, name, gender, tone }) => ({
                value: id,
                label: `${name} · ${gender}, ${tone.toLowerCase()}`,
              })),
            ]}
          />
          <p className="text-xs/4.5 text-muted-foreground">
            In a film they say every line with this voice.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs/4.5 text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        // A picture still uploading would be left out.
        disabled={saving || uploading > 0 || !called || pictures.length === 0}
      >
        {saving && <Spinner data-icon="inline-start" />}
        {element ? "Save" : "Create"}
      </Button>
    </form>
  )
}

/** Makes a character, place or product, or changes `element`. */
export function ElementDialog({
  element,
  picture,
  open,
  onOpenChange,
  onSaved,
}: {
  element?: StudioElement
  /** File key of a picture to start a new one from, such as a result. */
  picture?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (element: StudioElement) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-6 sm:max-w-110">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {element ? `Edit @${element.name}` : "New element"}
          </DialogTitle>
          <DialogDescription>
            A character, place or product that looks the same in everything your
            organization makes.
          </DialogDescription>
        </DialogHeader>
        <ElementForm
          element={element}
          picture={picture}
          onSaved={(saved) => {
            onOpenChange(false)
            onSaved?.(saved)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export function DeleteElementDialog({
  element,
  open,
  onOpenChange,
}: {
  element: StudioElement
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await deleteElement(element.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.")
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Delete @{element.name}?
          </DialogTitle>
          <DialogDescription>
            It goes for everyone in your organization, with its pictures. What
            was made with it stays in the library.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-xs/4.5 text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
          >
            Keep it
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy && <Spinner data-icon="inline-start" />}
            Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
