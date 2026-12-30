"use client"

import { useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import type { GenerationKind, GenerationSettings } from "@/lib/generation"
import {
  CAPTIONS_TOOL,
  RETOUCH_PATH,
  SOUND_TOOL,
  editPath,
  type EditTool,
} from "@/lib/retouch"
import { selectPreset } from "@/lib/video-draft"

/** The kinds that have a form, and where it is. */
const FORMS = {
  video: "/video",
  "video-edit": "/video/edit",
  image: "/image",
  audio: "/audio",
  music: "/audio/music",
  "sound-effect": "/audio/effects",
  "image-retouch": RETOUCH_PATH,
  "video-retouch": RETOUCH_PATH,
  soundtrack: RETOUCH_PATH,
  captions: RETOUCH_PATH,
  cinema: "/studios/cinema",
  lipsync: "/studios/lipsync",
  marketing: "/studios/marketing",
  product: "/studios/product",
} as const satisfies Partial<Record<GenerationKind, string>>

export type FormKind = keyof typeof FORMS

export function hasForm(kind: GenerationKind): kind is FormKind {
  return Object.hasOwn(FORMS, kind)
}

/** What a form of one kind can be filled with beforehand. */
export type DraftSettings<Kind extends FormKind = FormKind> = Partial<
  Extract<GenerationSettings, { kind: Kind }>
>

type Draft = { id: number; orgId: string | null; settings: object }

const BLANK: Draft = { id: 0, orgId: null, settings: {} }

/**
 * What each form should open with: a result to work from, or the settings of
 * something to make again. Like the video preset it lives outside React,
 * because the button and the form are on different routes.
 */
const drafts = new Map<FormKind, Draft>()
const listeners = new Set<() => void>()
let lastId = 0

/** Fills a form for its next visit, and returns the address to go to. */
export function openDraft<Kind extends FormKind>(
  kind: Kind,
  orgId: string | null,
  settings: DraftSettings<Kind>
) {
  if ("preset" in settings && settings.preset) selectPreset(settings.preset)
  drafts.set(kind, { id: ++lastId, orgId, settings })
  listeners.forEach((listener) => listener())
  if (FORMS[kind] !== RETOUCH_PATH) return FORMS[kind]

  // The editing room is told in its address what is open there. Without a
  // file it asks for one.
  const { source, tool } = settings as { source?: string; tool?: EditTool }
  if (kind === "soundtrack") return editPath(source, SOUND_TOOL.id)
  return editPath(source, kind === "captions" ? CAPTIONS_TOOL.id : tool)
}

/** Called once a generation starts: the form is not filled a second time. */
export function finishDraft(kind: GenerationKind) {
  const draft = hasForm(kind) ? drafts.get(kind) : undefined
  // The same object, so a form still on screen keeps what is in it.
  if (draft) draft.settings = {}
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * What a form starts from. Use `id` as the form's key: a new draft then
 * replaces the form, which reads `settings` once as it mounts. A draft points
 * at an organization's files, so it is only for that organization.
 */
export function useDraft<Kind extends FormKind>(kind: Kind) {
  const { orgId } = useAuth()
  const draft = useSyncExternalStore(
    subscribe,
    () => drafts.get(kind) ?? BLANK,
    () => BLANK
  )
  const { id, settings } = draft.orgId === orgId ? draft : BLANK
  return { id, settings: settings as DraftSettings<Kind> }
}
