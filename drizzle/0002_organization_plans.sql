CREATE TABLE "organization_plans" (
	"org_id" text PRIMARY KEY NOT NULL,
	"plan" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_by" text NOT NULL
);
