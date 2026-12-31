ALTER TABLE "elements" ADD COLUMN "voice" text;--> statement-breakpoint
UPDATE "elements" SET "voice" = "cast_voices"."voice" FROM (VALUES
  ('linh', 'cgSgspJ2msm6clMCkdW9'),
  ('minh', 'ErXwobaYiN019PkySvjV'),
  ('mai', 'EXAVITQu4vr4xnSDxMaL'),
  ('long', 'pNInz6obpgDQGcFmaJgB'),
  ('yuna', 'AZnzlk1XvdvUeBnXmlld'),
  ('kenji', 'TxGEqnHWrfWFTfGW9XjX'),
  ('emma', '21m00Tcm4TlvDq8ikWAM'),
  ('marcus', 'VR6AewLTigWG4xSOukaG')
) AS "cast_voices" ("id", "voice") WHERE "elements"."cast" = "cast_voices"."id";
