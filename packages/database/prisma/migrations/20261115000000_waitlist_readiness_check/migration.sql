-- Additive: Business Readiness Check answers and campaign attribution on the
-- existing early-access waitlist. Every new column is nullable; no existing
-- column or row is changed. No KYB, Business, wallet or Passport data.

-- CreateEnum
CREATE TYPE "ReadinessSegment" AS ENUM ('Startup', 'Business');

-- CreateEnum
CREATE TYPE "ReadinessStartupStage" AS ENUM ('PreIncorporation', 'PreSeed', 'Revenue');

-- CreateEnum
CREATE TYPE "ReadinessBand" AS ENUM ('ToOrganize', 'Consolidating', 'Structured');

-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN "readinessSegment" "ReadinessSegment",
ADD COLUMN "readinessStartupStage" "ReadinessStartupStage",
ADD COLUMN "readinessAnswers" JSONB,
ADD COLUMN "readinessBand" "ReadinessBand",
ADD COLUMN "readinessVersion" TEXT,
ADD COLUMN "utmSource" TEXT,
ADD COLUMN "utmMedium" TEXT,
ADD COLUMN "utmCampaign" TEXT,
ADD COLUMN "utmContent" TEXT,
ADD COLUMN "utmTerm" TEXT,
ADD COLUMN "landingPath" TEXT;

-- CreateIndex
CREATE INDEX "WaitlistEntry_utmCampaign_idx" ON "WaitlistEntry"("utmCampaign");
