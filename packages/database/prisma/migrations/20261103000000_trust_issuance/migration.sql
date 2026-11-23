-- CreateEnum
CREATE TYPE "PassportIssuanceStatus" AS ENUM ('Pending', 'Approved', 'ReadyToSign', 'Submitted', 'Confirmed', 'Reconciled', 'Failed', 'Retrying', 'ManualReview');

-- AlterTable
ALTER TABLE "UnderwritingDecision" ADD COLUMN     "maxAprBps" INTEGER;

-- CreateTable
CREATE TABLE "PassportIssuance" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kybDecisionId" TEXT NOT NULL,
    "underwritingDecisionId" TEXT NOT NULL,
    "status" "PassportIssuanceStatus" NOT NULL DEFAULT 'Pending',
    "contractId" TEXT,
    "networkPassphrase" TEXT,
    "transactionHash" TEXT,
    "signedXdr" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportIssuance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportIssuanceEvent" (
    "id" TEXT NOT NULL,
    "issuanceId" TEXT NOT NULL,
    "fromStatus" "PassportIssuanceStatus",
    "toStatus" "PassportIssuanceStatus" NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "txHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportIssuanceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PassportIssuance_businessId_key" ON "PassportIssuance"("businessId");

-- CreateIndex
CREATE INDEX "PassportIssuance_status_nextAttemptAt_idx" ON "PassportIssuance"("status", "nextAttemptAt");

-- CreateIndex
-- CreateIndex
CREATE INDEX "PassportIssuanceEvent_issuanceId_createdAt_idx" ON "PassportIssuanceEvent"("issuanceId", "createdAt");

-- AddForeignKey
ALTER TABLE "PassportIssuance" ADD CONSTRAINT "PassportIssuance_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassportIssuance" ADD CONSTRAINT "PassportIssuance_kybDecisionId_fkey" FOREIGN KEY ("kybDecisionId") REFERENCES "KybDecision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassportIssuance" ADD CONSTRAINT "PassportIssuance_underwritingDecisionId_fkey" FOREIGN KEY ("underwritingDecisionId") REFERENCES "UnderwritingDecision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassportIssuanceEvent" ADD CONSTRAINT "PassportIssuanceEvent_issuanceId_fkey" FOREIGN KEY ("issuanceId") REFERENCES "PassportIssuance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The authorization limits are never negative; historical decisions remain nullable.
ALTER TABLE "UnderwritingDecision" ADD CONSTRAINT "UnderwritingDecision_max_apr_bps" CHECK ("maxAprBps" IS NULL OR "maxAprBps" BETWEEN 0 AND 6000);

-- Transaction identity is atomic: hash and signed envelope must be persisted together.
ALTER TABLE "PassportIssuance" ADD CONSTRAINT "PassportIssuance_transaction_pair" CHECK (("transactionHash" IS NULL) = ("signedXdr" IS NULL));
ALTER TABLE "PassportIssuance" ADD CONSTRAINT "PassportIssuance_retry_nonnegative" CHECK ("retryCount" >= 0);
CREATE UNIQUE INDEX "PassportIssuance_transactionHash_key" ON "PassportIssuance"("transactionHash");

CREATE TRIGGER "PassportIssuanceEvent_append_only"
  BEFORE UPDATE OR DELETE ON "PassportIssuanceEvent"
  FOR EACH ROW EXECUTE FUNCTION "fdo_reject_mutation"();
