CREATE TABLE "montages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" text NOT NULL,
	"title" text NOT NULL,
	"brief" text NOT NULL,
	"product" jsonb,
	"media" jsonb NOT NULL,
	"lines" jsonb NOT NULL,
	"openings" jsonb NOT NULL,
	"card" jsonb NOT NULL,
	"look" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "montage_id" uuid;--> statement-breakpoint
CREATE INDEX "montages_org_updated_idx" ON "montages" USING btree ("org_id","updated_at");--> statement-breakpoint
ALTER TABLE "generations" ADD CONSTRAINT "generations_montage_id_montages_id_fk" FOREIGN KEY ("montage_id") REFERENCES "public"."montages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generations_montage_idx" ON "generations" USING btree ("montage_id");