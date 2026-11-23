-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TeamRole" AS ENUM ('Owner', 'ResearchLead', 'Researcher', 'Viewer');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('Active', 'Suspended', 'Revoked');

-- CreateEnum
CREATE TYPE "ParticipantSegment" AS ENUM ('Startup', 'Business', 'Partner');

-- CreateEnum
CREATE TYPE "ParticipantStatus" AS ENUM ('Identified', 'Qualified', 'Contacted', 'Responded', 'Scheduled', 'Completed', 'Declined', 'Ineligible', 'NoResponse', 'Cancelled');

-- CreateEnum
CREATE TYPE "StudyStatus" AS ENUM ('Planning', 'Active', 'Paused', 'Completed', 'Archived');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('Incorporated', 'PreIncorporation', 'InTransition', 'Unknown');

-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('Pending', 'Granted', 'Declined', 'Withdrawn');

-- CreateEnum
CREATE TYPE "InterviewStatus" AS ENUM ('Scheduled', 'Completed', 'Cancelled', 'NoShow');

-- CreateEnum
CREATE TYPE "EvidenceType" AS ENUM ('DirectQuote', 'ReportedExperience', 'ObservedBehavior', 'MarketFact', 'ResearcherInference', 'Hypothesis', 'ValidatedFinding', 'ContradictoryEvidence');

-- CreateEnum
CREATE TYPE "FindingStatus" AS ENUM ('Draft', 'Submitted', 'InReview', 'Accepted', 'NeedsMoreEvidence', 'Rejected');

-- CreateEnum
CREATE TYPE "SprintTrack" AS ENUM ('Instaward', 'Engineering');

-- CreateEnum
CREATE TYPE "SprintTaskStatus" AS ENUM ('Planned', 'InProgress', 'Blocked', 'Completed');

-- CreateEnum
CREATE TYPE "RiskSeverity" AS ENUM ('Critical', 'High', 'Medium', 'Low');

-- CreateEnum
CREATE TYPE "RiskStatus" AS ENUM ('Open', 'Mitigating', 'Resolved');

-- CreateTable
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "privyUserId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "roles" "TeamRole"[],
    "status" "MemberStatus" NOT NULL DEFAULT 'Active',
    "invitedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "roles" "TeamRole"[],
    "tokenHash" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchStudy" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "status" "StudyStatus" NOT NULL DEFAULT 'Planning',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchStudy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchParticipant" (
    "id" TEXT NOT NULL,
    "participantCode" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "segment" "ParticipantSegment" NOT NULL,
    "companyLabel" TEXT,
    "businessStage" TEXT,
    "registrationStatus" "RegistrationStatus" NOT NULL DEFAULT 'Unknown',
    "researchTrigger" TEXT,
    "recruitmentSource" TEXT,
    "status" "ParticipantStatus" NOT NULL DEFAULT 'Identified',
    "assignedToMemberId" TEXT,
    "createdByMemberId" TEXT NOT NULL,
    "contactRef" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruitmentActivity" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "actorMemberId" TEXT NOT NULL,
    "fromStatus" "ParticipantStatus",
    "toStatus" "ParticipantStatus" NOT NULL,
    "note" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecruitmentActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "status" "ConsentStatus" NOT NULL,
    "notesConsent" BOOLEAN NOT NULL DEFAULT false,
    "recordingConsent" BOOLEAN NOT NULL DEFAULT false,
    "consentVersion" TEXT NOT NULL,
    "obtainedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "obtainedByMemberId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewSession" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "status" "InterviewStatus" NOT NULL DEFAULT 'Scheduled',
    "activeSessionKey" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationMin" INTEGER,
    "summary" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchEvidence" (
    "id" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "participantId" TEXT,
    "sessionId" TEXT,
    "type" "EvidenceType" NOT NULL,
    "content" TEXT NOT NULL,
    "sourceReference" TEXT,
    "occurredAt" TIMESTAMP(3),
    "authorMemberId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResearchEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchFinding" (
    "id" TEXT NOT NULL,
    "studyId" TEXT NOT NULL,
    "participantId" TEXT,
    "title" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "hypothesis" TEXT,
    "status" "FindingStatus" NOT NULL DEFAULT 'Draft',
    "contradictory" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchFindingEvidence" (
    "findingId" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResearchFindingEvidence_pkey" PRIMARY KEY ("findingId","evidenceId")
);

-- CreateTable
CREATE TABLE "FindingReview" (
    "id" TEXT NOT NULL,
    "findingId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "fromStatus" "FindingStatus" NOT NULL,
    "toStatus" "FindingStatus" NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FindingReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamAuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamActionWindow" (
    "memberId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TeamActionWindow_pkey" PRIMARY KEY ("memberId","action","windowStart")
);

-- CreateTable
CREATE TABLE "SprintTask" (
    "id" TEXT NOT NULL,
    "taskKey" TEXT NOT NULL,
    "track" "SprintTrack" NOT NULL,
    "week" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "SprintTaskStatus" NOT NULL DEFAULT 'Planned',
    "ownerId" TEXT,
    "requiredEvidence" TEXT NOT NULL,
    "completionCriterion" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "evidenceApprovedAt" TIMESTAMP(3),
    "evidenceApprovedById" TEXT,
    "createdById" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SprintTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationRecord" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "week" TEXT NOT NULL DEFAULT 'Week 01',
    "platform" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "registeredById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamRisk" (
    "id" TEXT NOT NULL,
    "track" "SprintTrack" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "RiskSeverity" NOT NULL,
    "status" "RiskStatus" NOT NULL DEFAULT 'Open',
    "nextAction" TEXT NOT NULL,
    "ownerId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamRisk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TeamMember_privyUserId_key" ON "TeamMember"("privyUserId");

-- CreateIndex
CREATE INDEX "TeamMember_status_idx" ON "TeamMember"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TeamInvitation_tokenHash_key" ON "TeamInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "TeamInvitation_email_expiresAt_idx" ON "TeamInvitation"("email", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchStudy_slug_key" ON "ResearchStudy"("slug");

-- CreateIndex
CREATE INDEX "ResearchStudy_status_startsAt_idx" ON "ResearchStudy"("status", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchParticipant_participantCode_key" ON "ResearchParticipant"("participantCode");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchParticipant_contactRef_key" ON "ResearchParticipant"("contactRef");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchParticipant_idempotencyKey_key" ON "ResearchParticipant"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ResearchParticipant_studyId_segment_status_idx" ON "ResearchParticipant"("studyId", "segment", "status");

-- CreateIndex
CREATE INDEX "ResearchParticipant_assignedToMemberId_status_idx" ON "ResearchParticipant"("assignedToMemberId", "status");

-- CreateIndex
CREATE INDEX "ResearchParticipant_studyId_createdAt_idx" ON "ResearchParticipant"("studyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RecruitmentActivity_idempotencyKey_key" ON "RecruitmentActivity"("idempotencyKey");

-- CreateIndex
CREATE INDEX "RecruitmentActivity_participantId_createdAt_idx" ON "RecruitmentActivity"("participantId", "createdAt");

-- CreateIndex
CREATE INDEX "ConsentRecord_participantId_createdAt_idx" ON "ConsentRecord"("participantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewSession_activeSessionKey_key" ON "InterviewSession"("activeSessionKey");

-- CreateIndex
CREATE INDEX "InterviewSession_studyId_status_scheduledAt_idx" ON "InterviewSession"("studyId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "InterviewSession_participantId_createdAt_idx" ON "InterviewSession"("participantId", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchEvidence_studyId_type_createdAt_idx" ON "ResearchEvidence"("studyId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchEvidence_participantId_createdAt_idx" ON "ResearchEvidence"("participantId", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchFinding_studyId_status_createdAt_idx" ON "ResearchFinding"("studyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchFindingEvidence_evidenceId_idx" ON "ResearchFindingEvidence"("evidenceId");

-- CreateIndex
CREATE INDEX "FindingReview_findingId_createdAt_idx" ON "FindingReview"("findingId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamAuditEvent_actorId_createdAt_idx" ON "TeamAuditEvent"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamAuditEvent_entityType_entityId_createdAt_idx" ON "TeamAuditEvent"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamActionWindow_windowStart_idx" ON "TeamActionWindow"("windowStart");

-- CreateIndex
CREATE UNIQUE INDEX "SprintTask_taskKey_key" ON "SprintTask"("taskKey");

-- CreateIndex
CREATE INDEX "SprintTask_week_track_status_idx" ON "SprintTask"("week", "track", "status");

-- CreateIndex
CREATE INDEX "SprintTask_ownerId_status_idx" ON "SprintTask"("ownerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PublicationRecord_url_key" ON "PublicationRecord"("url");

-- CreateIndex
CREATE INDEX "PublicationRecord_publishedAt_idx" ON "PublicationRecord"("publishedAt");

-- CreateIndex
CREATE INDEX "TeamRisk_track_status_severity_idx" ON "TeamRisk"("track", "status", "severity");

-- AddForeignKey
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamInvitation" ADD CONSTRAINT "TeamInvitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchParticipant" ADD CONSTRAINT "ResearchParticipant_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ResearchStudy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchParticipant" ADD CONSTRAINT "ResearchParticipant_assignedToMemberId_fkey" FOREIGN KEY ("assignedToMemberId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchParticipant" ADD CONSTRAINT "ResearchParticipant_createdByMemberId_fkey" FOREIGN KEY ("createdByMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "ResearchParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentActivity" ADD CONSTRAINT "RecruitmentActivity_actorMemberId_fkey" FOREIGN KEY ("actorMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "ResearchParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_obtainedByMemberId_fkey" FOREIGN KEY ("obtainedByMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewSession" ADD CONSTRAINT "InterviewSession_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "ResearchParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewSession" ADD CONSTRAINT "InterviewSession_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ResearchStudy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewSession" ADD CONSTRAINT "InterviewSession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchEvidence" ADD CONSTRAINT "ResearchEvidence_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ResearchStudy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchEvidence" ADD CONSTRAINT "ResearchEvidence_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "ResearchParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchEvidence" ADD CONSTRAINT "ResearchEvidence_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "InterviewSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchEvidence" ADD CONSTRAINT "ResearchEvidence_authorMemberId_fkey" FOREIGN KEY ("authorMemberId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "ResearchStudy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "ResearchParticipant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFindingEvidence" ADD CONSTRAINT "ResearchFindingEvidence_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "ResearchFinding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFindingEvidence" ADD CONSTRAINT "ResearchFindingEvidence_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "ResearchEvidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FindingReview" ADD CONSTRAINT "FindingReview_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "ResearchFinding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FindingReview" ADD CONSTRAINT "FindingReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamAuditEvent" ADD CONSTRAINT "TeamAuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamActionWindow" ADD CONSTRAINT "TeamActionWindow_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprintTask" ADD CONSTRAINT "SprintTask_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprintTask" ADD CONSTRAINT "SprintTask_evidenceApprovedById_fkey" FOREIGN KEY ("evidenceApprovedById") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SprintTask" ADD CONSTRAINT "SprintTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationRecord" ADD CONSTRAINT "PublicationRecord_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRisk" ADD CONSTRAINT "TeamRisk_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "TeamMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRisk" ADD CONSTRAINT "TeamRisk_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "TeamMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
