-- Data entry (Dec 2026): a system can be saved with only its name and
-- completed later. Its choice fields stay empty until then; whether a record
-- is complete is computed (src/lib/inventory-completeness.ts), not stored.
ALTER TABLE "AiSystem" ALTER COLUMN "origin" DROP NOT NULL;
ALTER TABLE "AiSystem" ALTER COLUMN "useType" DROP NOT NULL;
ALTER TABLE "AiSystem" ALTER COLUMN "autonomy" DROP NOT NULL;
ALTER TABLE "AiSystem" ALTER COLUMN "stage" DROP NOT NULL;
