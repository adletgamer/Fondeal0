-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "ResearchContact" (
    "id" TEXT NOT NULL,
    "participantRef" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "fullName" TEXT,
    "preferredChannel" TEXT,
    "doNotContact" BOOLEAN NOT NULL DEFAULT false,
    "retentionUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResearchContact_participantRef_key" ON "ResearchContact"("participantRef");

-- CreateIndex
CREATE INDEX "ResearchContact_retentionUntil_idx" ON "ResearchContact"("retentionUntil");

-- CreateIndex
CREATE INDEX "ResearchContact_doNotContact_idx" ON "ResearchContact"("doNotContact");
