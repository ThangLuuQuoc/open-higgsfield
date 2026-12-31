"use client"

import { createDocumentStore, type DocumentState } from "@/lib/document-store"
import {
  MONTAGE_MAX_MEDIA,
  isClip,
  type Montage,
  type MontageCard,
  type MontageLine,
  type MontageLook,
  type MontageMedia,
  type MontageTile,
} from "@/lib/montage"

export type MontageState = DocumentState<Montage>

const store = createDocumentStore<Montage, MontageTile>({
  name: "montage",
  url: "/api/montages",
})

export const useMontage = store.useDocument
export const useMontages = store.useDocuments
export const createMontage = store.create
export const deleteMontage = store.remove
export const editMontage = store.edit
export const reloadMontage = store.reload
export const flushMontage = store.flush
export const retrySave = store.retrySave
export const dismissNotice = store.dismissNotice

export function editLook(look: Partial<MontageLook>) {
  editMontage((montage) => ({ look: { ...montage.look, ...look } }))
}

export function editCard(card: Partial<MontageCard>) {
  editMontage((montage) => ({ card: { ...montage.card, ...card } }))
}

/** Changes one line, of the script or one of the other openings. */
export function editLine(id: string, change: Partial<MontageLine>) {
  const edit = (lines: MontageLine[]) =>
    lines.map((line) => (line.id === id ? { ...line, ...change } : line))
  editMontage(({ lines, openings }) => ({
    lines: edit(lines),
    openings: edit(openings),
  }))
}

/** Swaps a line with the one before it (-1) or after it (1). */
export function moveLine(id: string, by: -1 | 1) {
  editMontage(({ lines }) => {
    const from = lines.findIndex((line) => line.id === id)
    const moved = [...lines]
    const [line] = moved.splice(from, 1)
    moved.splice(from + by, 0, line)
    return { lines: moved }
  })
}

export function removeLine(id: string) {
  const { lines, openings } = store.current() ?? { lines: [], openings: [] }
  const without = (list: MontageLine[]) => list.filter((line) => line.id !== id)
  editMontage(() => ({ lines: without(lines), openings: without(openings) }), {
    text: "The line was removed.",
    undo: () => editMontage(() => ({ lines, openings })),
  })
}

/**
 * Has the server keep a copy of files with the montage on screen. Rejects with
 * a readable message; null when the member has gone to another one meanwhile.
 */
async function keepFiles(files: string[]): Promise<string[] | null> {
  const id = store.current()?.id
  const response = await fetch(`/api/montages/${id}/files`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ files }),
  }).catch(() => null)
  const answer = await response?.json().catch(() => null)
  if (!response?.ok || !answer?.files) {
    throw new Error(answer?.error ?? "That file could not be added. Try again.")
  }
  return store.current()?.id === id ? answer.files : null
}

/** Adds clips and photos, as far as there is room. */
export async function addMedia(added: { file: string; seconds?: number }[]) {
  const room = MONTAGE_MAX_MEDIA - (store.current()?.media.length ?? 0)
  const taken = added.slice(0, Math.max(0, room))
  if (taken.length === 0) return
  const files = await keepFiles(taken.map(({ file }) => file))
  if (!files) return

  editMontage(({ media, card }) => {
    const fresh = files.map((file, index): MontageMedia => {
      const { seconds } = taken[index]
      return { id: crypto.randomUUID(), file, ...(seconds && { seconds }) }
    })
    // Two loads at once may both have found room.
    const all = [...media, ...fresh].slice(0, MONTAGE_MAX_MEDIA)
    const photo = all.find((item) => !isClip(item))
    return {
      media: all,
      // The first photo is most likely the product.
      card: card.mediaId || !photo ? card : { ...card, mediaId: photo.id },
    }
  })
}

/** Takes a clip or photo out; the lines it went with need another one. */
export function removeMedia(id: string) {
  const before = store.current()
  if (!before) return
  const free = (line: MontageLine): MontageLine =>
    line.mediaId === id ? { ...line, mediaId: null, sound: "voice" } : line
  const { media, lines, openings, card } = before
  editMontage(
    () => ({
      media: media.filter((item) => item.id !== id),
      lines: lines.map(free),
      openings: openings.map(free),
      card: card.mediaId === id ? { ...card, mediaId: null } : card,
    }),
    {
      text: "It was taken out of the montage.",
      undo: () => editMontage(() => ({ media, lines, openings, card })),
    }
  )
}

/** Takes the rhythm from another ad from now on; it still has to be watched. */
export async function addSample(file: string, seconds: number) {
  const files = await keepFiles([file])
  if (!files) return
  editMontage(() => ({
    sample: { file: files[0], seconds, idea: "", beats: [] },
  }))
}

export function removeSample() {
  const { sample } = store.current() ?? {}
  if (!sample) return
  editMontage(() => ({ sample: null }), {
    text: "The sample was taken out. Your lines stay.",
    undo: () => editMontage(() => ({ sample })),
  })
}

export async function addMusic(music: {
  file: string
  name: string
  volume: number
}) {
  const files = await keepFiles([music.file])
  if (files) editLook({ music: { ...music, file: files[0] } })
}
