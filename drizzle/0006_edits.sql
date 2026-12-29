ALTER TABLE "generations" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
CREATE INDEX "generations_origin_idx" ON "generations" USING btree ("org_id","origin");