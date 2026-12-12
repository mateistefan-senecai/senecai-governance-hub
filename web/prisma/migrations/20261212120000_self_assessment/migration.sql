-- Company users assess obligations themselves (decided 12 Dec 2026). Their
-- assessment is a self-assessment until a reviewer confirms it; the flag
-- tells the two apart. Existing assessments were all made by reviewers.
ALTER TABLE "SystemObligation" ADD COLUMN "selfAssessed" BOOLEAN NOT NULL DEFAULT false;
