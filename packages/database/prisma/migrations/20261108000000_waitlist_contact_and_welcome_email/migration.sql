-- Additive: contact name, form language and a welcome-email outbox for the
-- early-access waitlist. Existing rows keep NULL names (never guessed); no
-- existing column or row is changed. Separate from Business, KYB and Passport.

-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN "fullName" TEXT,
ADD COLUMN "locale" TEXT;

-- CreateEnum
CREATE TYPE "WaitlistEmailStatus" AS ENUM ('Pending', 'Sent', 'Failed', 'Delivered', 'Bounced');

-- CreateTable
CREATE TABLE "WaitlistEmail" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "status" "WaitlistEmailStatus" NOT NULL DEFAULT 'Pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),
    "providerMessageId" TEXT,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "bouncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaitlistEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEmail_entryId_key" ON "WaitlistEmail"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEmail_providerMessageId_key" ON "WaitlistEmail"("providerMessageId");

-- CreateIndex
CREATE INDEX "WaitlistEmail_status_nextAttemptAt_idx" ON "WaitlistEmail"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "WaitlistEntry_createdAt_idx" ON "WaitlistEntry"("createdAt");

-- AddForeignKey
ALTER TABLE "WaitlistEmail" ADD CONSTRAINT "WaitlistEmail_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "WaitlistEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
