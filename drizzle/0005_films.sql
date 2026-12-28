CREATE TABLE "films" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" text NOT NULL,
	"title" text NOT NULL,
	"script" text NOT NULL,
	"look" jsonb NOT NULL,
	"shots" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "film_id" uuid;--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "shot_id" uuid;--> statement-breakpoint
CREATE INDEX "films_org_updated_idx" ON "films" USING btree ("org_id","updated_at");--> statement-breakpoint
ALTER TABLE "generations" ADD CONSTRAINT "generations_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generations_film_idx" ON "generations" USING btree ("film_id");