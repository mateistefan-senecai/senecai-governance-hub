-- Pilot feedback (Dec 2026): the inventory separates who uses a system from who
-- is affected by it (with "other" in free text), and keeps a link to the product.
-- Descriptive fields: no classification rule reads them.
ALTER TABLE "AiSystem" ADD COLUMN "usedBy" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "AiSystem" ADD COLUMN "usedByOther" TEXT;
ALTER TABLE "AiSystem" ADD COLUMN "affectedOther" TEXT;
ALTER TABLE "AiSystem" ADD COLUMN "productUrl" TEXT;
