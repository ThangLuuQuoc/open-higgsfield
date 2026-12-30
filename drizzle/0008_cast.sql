ALTER TABLE "elements" ADD COLUMN "cast" text;--> statement-breakpoint
CREATE UNIQUE INDEX "elements_org_cast_idx" ON "elements" USING btree ("org_id","cast");