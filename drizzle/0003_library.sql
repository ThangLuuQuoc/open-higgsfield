CREATE TABLE "favorites" (
	"user_id" text NOT NULL,
	"generation_id" uuid NOT NULL,
	"output" integer NOT NULL,
	CONSTRAINT "favorites_generation_id_user_id_output_pk" PRIMARY KEY("generation_id","user_id","output")
);
--> statement-breakpoint
CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "folder_id" uuid;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_generation_id_generations_id_fk" FOREIGN KEY ("generation_id") REFERENCES "public"."generations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "folders_org_name_idx" ON "folders" USING btree ("org_id",lower("name"));--> statement-breakpoint
ALTER TABLE "generations" ADD CONSTRAINT "generations_folder_id_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generations_org_created_idx" ON "generations" USING btree ("org_id","created_at","id");--> statement-breakpoint
CREATE INDEX "generations_folder_idx" ON "generations" USING btree ("folder_id");