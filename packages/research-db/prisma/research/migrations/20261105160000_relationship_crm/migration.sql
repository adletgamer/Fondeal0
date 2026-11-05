-- CreateEnum
CREATE TYPE "CrmLeadSegment" AS ENUM ('Business', 'Investor', 'Partner', 'Community');

-- CreateEnum
CREATE TYPE "CrmLeadStage" AS ENUM ('Identified', 'Contacted', 'Discovery', 'Qualified', 'Onboarding', 'Registered', 'KybInProgress', 'Active', 'ClosedLost', 'Disqualified');

-- CreateEnum
CREATE TYPE "CrmActivityType" AS ENUM ('Call', 'Email', 'Meeting', 'Note', 'FollowUp', 'StageChanged');

-- CreateTable
CREATE TABLE "CrmLead" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "segment" "CrmLeadSegment" NOT NULL,
    "stage" "CrmLeadStage" NOT NULL DEFAULT 'Identified',
    "countryCode" TEXT NOT NULL DEFAULT 'PE',
    "businessStage" TEXT,
    "source" TEXT,
    "website" TEXT,
    "notes" TEXT,
    "nextAction" TEXT,
    "nextActionAt" TIMESTAMP(3),
    "contactRef" TEXT,
    "linkedBusinessRef" TEXT,
    "assignedToMemberId" TEXT,
    "createdByMemberId" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmLeadActivity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "actorMemberId" TEXT NOT NULL,
    "type" "CrmActivityType" NOT NULL,
    "summary" TEXT NOT NULL,
    "fromStage" "CrmLeadStage",
    "toStage" "CrmLeadStage",
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduledFor" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmLeadActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CrmLead_contactRef_key" ON "CrmLead"("contactRef");

-- CreateIndex
CREATE UNIQUE INDEX "CrmLead_linkedBusinessRef_key" ON "CrmLead"("linkedBusinessRef");

-- CreateIndex
CREATE INDEX "CrmLead_segment_stage_archivedAt_idx" ON "CrmLead"("segment", "stage", "archivedAt");

-- CreateIndex
CREATE INDEX "CrmLead_countryCode_stage_idx" ON "CrmLead"("countryCode", "stage");

-- CreateIndex
CREATE INDEX "CrmLead_assignedToMemberId_stage_archivedAt_idx" ON "CrmLead"("assignedToMemberId", "stage", "archivedAt");

-- CreateIndex
CREATE INDEX "CrmLead_nextActionAt_archivedAt_idx" ON "CrmLead"("nextActionAt", "archivedAt");

-- CreateIndex
CREATE INDEX "CrmLead_createdAt_idx" ON "CrmLead"("createdAt");

-- CreateIndex
CREATE INDEX "CrmLeadActivity_leadId_occurredAt_idx" ON "CrmLeadActivity"("leadId", "occurredAt");

-- CreateIndex
CREATE INDEX "CrmLeadActivity_type_occurredAt_idx" ON "CrmLeadActivity"("type", "occurredAt");

-- CreateIndex
CREATE INDEX "CrmLeadActivity_actorMemberId_occurredAt_idx" ON "CrmLeadActivity"("actorMemberId", "occurredAt");

-- AddForeignKey
ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_assignedToMemberId_fkey" FOREIGN KEY ("assignedToMemberId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_createdByMemberId_fkey" FOREIGN KEY ("createdByMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmLeadActivity" ADD CONSTRAINT "CrmLeadActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CrmLead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmLeadActivity" ADD CONSTRAINT "CrmLeadActivity_actorMemberId_fkey" FOREIGN KEY ("actorMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
