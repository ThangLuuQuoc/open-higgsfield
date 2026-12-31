import { sql } from "drizzle-orm"
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"

import type { ChatFile, Plan } from "@/lib/assistant"
import type { FilmLook, FilmShot } from "@/lib/film"
import type { GenerationKind, GenerationSettings } from "@/lib/generation"
import type { ElementType } from "@/lib/mentions"
import type {
  MontageCard,
  MontageLine,
  MontageLook,
  MontageMedia,
} from "@/lib/montage"
import type { Sample } from "@/lib/sample"
import type { ProductFacts } from "@/lib/product"
import type { PlanId } from "@/lib/plans"

/** One stored result of a generation: where it lives in the bucket. */
export type StoredOutput = {
  key: string
  contentType: string
  /** What a clip measures; clips from before this was kept have none. */
  size?: { width: number; height: number }
}

/** A folder of the organization's library. Every member sees the same ones. */
export const folders = pgTable(
  "folders",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    name: text().notNull(),
    /** The member who made it. */
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("folders_org_name_idx").on(
      table.orgId,
      sql`lower(${table.name})`
    ),
  ]
)

/**
 * A character, place or product the organization keeps, to bring into a prompt
 * with `@name`. Every member sees the same ones.
 */
export const elements = pgTable(
  "elements",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    type: text().$type<ElementType>().notNull(),
    name: text().notNull(),
    /**
     * The name as `handleOf` compares it. Kept, because Postgres lowers
     * accented letters differently from one database to the next.
     */
    handle: text().notNull(),
    description: text().notNull(),
    /** File keys of its pictures, the main one first. */
    images: jsonb().$type<string[]>().notNull(),
    /** The ready-made person it was saved from; an organization has each once. */
    cast: text(),
    /** The voice a character speaks with, one of `VOICES`. */
    voice: text(),
    /** The member who made it. */
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("elements_org_handle_idx").on(table.orgId, table.handle),
    uniqueIndex("elements_org_cast_idx").on(table.orgId, table.cast),
  ]
)

/**
 * A film of several shots: its script and the shots it is split into. What was
 * generated for it are generations that point here. Every member sees the same
 * ones.
 */
export const films = pgTable(
  "films",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    title: text().notNull(),
    script: text().notNull(),
    look: jsonb().$type<FilmLook>().notNull(),
    /** The shots, in the order they are shown. */
    shots: jsonb().$type<FilmShot[]>().notNull(),
    /** Goes up with every save; saving over a newer one is refused. */
    version: integer().notNull().default(1),
    /** The member who made it. */
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("films_org_updated_idx").on(table.orgId, table.updatedAt)]
)

/**
 * An ad cut from the shop's own clips and photos: the media, the script and
 * how it is put together. The videos built from it are generations that point
 * here. Every member sees the same ones.
 */
export const montages = pgTable(
  "montages",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    title: text().notNull(),
    brief: text().notNull(),
    /** What the product's page says, when it came from a link. */
    product: jsonb().$type<ProductFacts>(),
    /** An ad whose rhythm it follows; its file is one of the montage's too. */
    sample: jsonb().$type<Sample>(),
    /** Its own copies of the files; deleted with it. */
    media: jsonb().$type<MontageMedia[]>().notNull(),
    /** The script, in order. The first line is the opening. */
    lines: jsonb().$type<MontageLine[]>().notNull(),
    /** Other openings to try against the first. */
    openings: jsonb().$type<MontageLine[]>().notNull(),
    card: jsonb().$type<MontageCard>().notNull(),
    look: jsonb().$type<MontageLook>().notNull(),
    /** Goes up with every save; saving over a newer one is refused. */
    version: integer().notNull().default(1),
    /** The member who made it. */
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("montages_org_updated_idx").on(table.orgId, table.updatedAt),
  ]
)

/**
 * A conversation with the assistant. It is the member's own: others in the
 * organization do not see it, only what was made from it, in the library.
 */
export const chats = pgTable(
  "chats",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    userId: text().notNull(),
    title: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("chats_org_user_updated_idx").on(
      table.orgId,
      table.userId,
      table.updatedAt
    ),
  ]
)

/** What the member or the assistant said, and what came with it. */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    chatId: uuid()
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    /** Its place in the conversation, from 0. */
    position: integer().notNull(),
    role: text().$type<"user" | "assistant">().notNull(),
    text: text().notNull(),
    /** What was attached to it, or found by the assistant; the chat's own copies. */
    files: jsonb().$type<ChatFile[]>().notNull().default([]),
    /** What the assistant proposes to make. */
    plan: jsonb().$type<Plan>(),
    /** An answer is pending until its run ends. */
    status: text()
      .$type<"pending" | "completed" | "error">()
      .notNull()
      .default("completed"),
    error: text(),
    /** The Trigger.dev run writing it. */
    runId: text(),
    /** What the answer cost, by the words the model read and wrote. */
    credits: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Two messages sent at once cannot both be next.
    uniqueIndex("chat_messages_chat_position_idx").on(
      table.chatId,
      table.position
    ),
  ]
)

export type ChatMessageRow = typeof chatMessages.$inferSelect

/** One generation an organization asked for, from request to stored files. */
export const generations = pgTable(
  "generations",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Organization on the auth platform the generation belongs to, and that paid for it. */
    orgId: text().notNull(),
    /** User on the auth platform who started it. */
    userId: text().notNull(),
    kind: text().$type<GenerationKind>().notNull(),
    /** Everything the member chose, as validated by `parseGenerationSettings`. */
    settings: jsonb().$type<GenerationSettings>().notNull(),
    /** Credits charged when it started; refunded in full if it fails. */
    credits: integer().notNull(),
    /** The Trigger.dev run doing the work. */
    runId: text(),
    status: text()
      .$type<"pending" | "completed" | "error">()
      .notNull()
      .default("pending"),
    outputs: jsonb().$type<StoredOutput[]>().notNull().default([]),
    error: text(),
    /** The library folder it was put in; deleting the folder keeps it. */
    folderId: uuid().references(() => folders.id, { onDelete: "set null" }),
    /** The film it was made for; deleting the film keeps it. */
    filmId: uuid().references(() => films.id, { onDelete: "set null" }),
    /** Which shot of that film it is a take of. */
    shotId: uuid(),
    /** The montage it was made for; deleting the montage keeps it. */
    montageId: uuid().references(() => montages.id, { onDelete: "set null" }),
    /** The conversation it was planned in; deleting that keeps it. */
    chatId: uuid().references(() => chats.id, { onDelete: "set null" }),
    /** Which part of the plan it is. */
    planItemId: uuid(),
    /**
     * For something made out of one file: the key of the file its line of edits
     * began with, which may be gone by now…
     */
    origin: text(),
    /** …and the edit it was made from; null when that was the first file. */
    parentId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp({ withTimezone: true }),
    /**
     * Set when a member removes a generation that is still pending. The row
     * stays, hidden, until its run ends, so the run can still be refunded.
     */
    removedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index("generations_org_kind_created_idx").on(
      table.orgId,
      table.kind,
      table.createdAt
    ),
    // The library: every kind together, newest first.
    index("generations_org_created_idx").on(
      table.orgId,
      table.createdAt,
      table.id
    ),
    index("generations_folder_idx").on(table.folderId),
    index("generations_film_idx").on(table.filmId),
    index("generations_montage_idx").on(table.montageId),
    index("generations_chat_idx").on(table.chatId),
    // Each part of a plan is made, and paid for, once.
    uniqueIndex("generations_plan_item_idx").on(table.planItemId),
    index("generations_origin_idx").on(table.orgId, table.origin),
  ]
)

export type GenerationRow = typeof generations.$inferSelect

/** A result a member marked. Personal: another member's marks do not show. */
export const favorites = pgTable(
  "favorites",
  {
    userId: text().notNull(),
    generationId: uuid()
      .notNull()
      .references(() => generations.id, { onDelete: "cascade" }),
    /** Which of the generation's outputs, by position. */
    output: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.generationId, table.userId, table.output] }),
  ]
)

/**
 * The plan an organization is on; no row means none. A super-admin sets it
 * for now. Payments can write the same row later.
 */
export const organizationPlans = pgTable("organization_plans", {
  orgId: text().primaryKey(),
  plan: text().$type<PlanId>().notNull(),
  /** Months are counted from here; each one that begins adds its credits. */
  startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  /** The super-admin who set it. */
  assignedBy: text().notNull(),
})

/**
 * The organization's credit ledger. Append only: the balance is the sum of
 * `amount`, so every credit can be traced to a plan, a generation or
 * a refund.
 */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid().primaryKey().defaultRandom(),
    orgId: text().notNull(),
    /** The member behind the entry; null for plan grants. */
    userId: text(),
    type: text().$type<"grant" | "charge" | "refund">().notNull(),
    /** Positive for grants and refunds, negative for charges. */
    amount: integer().notNull(),
    description: text().notNull(),
    /** No foreign key: the entry outlives a deleted generation. */
    generationId: uuid(),
    /**
     * What the entry is for, such as one month of a plan. Unique, so asking
     * twice, or a retry, cannot apply it twice.
     */
    key: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("credit_ledger_key_idx").on(table.key),
    index("credit_ledger_org_created_idx").on(table.orgId, table.createdAt),
  ]
)

export type LedgerRow = typeof creditLedger.$inferSelect

/**
 * A public share link for one single generated output (image or video).
 * First feature that exposes a stored file without signing in: always has an
 * unguessable token, an expiration timestamp, and instant revocation.
 */
export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid().primaryKey().defaultRandom(),
    token: text().notNull(),
    orgId: text().notNull(),
    generationId: uuid()
      .notNull()
      .references(() => generations.id, { onDelete: "cascade" }),
    /** Which of the generation's outputs is shared, by position. */
    output: integer().notNull(),
    /** The member who created the link. */
    createdBy: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("share_links_token_idx").on(table.token),
    index("share_links_org_gen_output_idx").on(
      table.orgId,
      table.generationId,
      table.output
    ),
  ]
)

export type ShareLinkRow = typeof shareLinks.$inferSelect
