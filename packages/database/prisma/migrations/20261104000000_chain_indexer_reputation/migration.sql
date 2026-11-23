-- CreateTable
CREATE TABLE "ChainCheckpoint" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "nextLedger" BIGINT NOT NULL,
    "cursor" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainEvent" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "txHash" TEXT NOT NULL,
    "eventPosition" TEXT NOT NULL,
    "ledger" BIGINT NOT NULL,
    "topic" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "ChainEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainOpportunity" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "principalStroops" TEXT NOT NULL,
    "collateralStroops" TEXT NOT NULL,
    "fundedStroops" TEXT NOT NULL DEFAULT '0',
    "repaidStroops" TEXT NOT NULL DEFAULT '0',
    "aprBps" INTEGER NOT NULL,
    "termDays" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "dueAt" BIGINT NOT NULL DEFAULT 0,
    "lastLedger" BIGINT NOT NULL,
    "lastTxHash" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainPosition" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "investor" TEXT NOT NULL,
    "contributedStroops" TEXT NOT NULL DEFAULT '0',
    "lastLedger" BIGINT NOT NULL,
    "lastTxHash" TEXT NOT NULL,

    CONSTRAINT "ChainPosition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainCashFlow" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "actor" TEXT,
    "amountStroops" TEXT NOT NULL,
    "ledger" BIGINT NOT NULL,
    "txHash" TEXT NOT NULL,

    CONSTRAINT "ChainCashFlow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainPassport" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "passportId" TEXT NOT NULL,
    "kybStatus" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "riskBand" TEXT NOT NULL,
    "loansTotal" INTEGER NOT NULL,
    "loansRepaid" INTEGER NOT NULL,
    "onTimeStreak" INTEGER NOT NULL,
    "dataHash" TEXT NOT NULL,
    "lastLedger" BIGINT NOT NULL,
    "lastTxHash" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainPassport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainCredential" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lastLedger" BIGINT NOT NULL,
    "lastTxHash" TEXT NOT NULL,

    CONSTRAINT "ChainCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainScoreEvent" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "loanId" TEXT,
    "escrowContract" TEXT,
    "scoreBefore" INTEGER,
    "scoreAfter" INTEGER NOT NULL,
    "ledger" BIGINT NOT NULL,
    "txHash" TEXT NOT NULL,

    CONSTRAINT "ChainScoreEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainMismatchAlert" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "projected" TEXT NOT NULL,
    "onchain" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainMismatchAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReputationReconciliation" (
    "id" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "escrowContract" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "business" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "settlementTx" TEXT NOT NULL,
    "retryTx" TEXT,
    "signedXdr" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastErrorCode" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReputationReconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChainCheckpoint_network_contractId_key" ON "ChainCheckpoint"("network", "contractId");

-- CreateIndex
CREATE INDEX "ChainEvent_status_ledger_idx" ON "ChainEvent"("status", "ledger");

-- CreateIndex
CREATE INDEX "ChainEvent_network_contractId_ledger_idx" ON "ChainEvent"("network", "contractId", "ledger");

-- CreateIndex
CREATE UNIQUE INDEX "ChainEvent_network_contractId_txHash_eventPosition_key" ON "ChainEvent"("network", "contractId", "txHash", "eventPosition");

-- CreateIndex
CREATE INDEX "ChainOpportunity_network_status_idx" ON "ChainOpportunity"("network", "status");

-- CreateIndex
CREATE INDEX "ChainOpportunity_business_idx" ON "ChainOpportunity"("business");

-- CreateIndex
CREATE UNIQUE INDEX "ChainOpportunity_network_contractId_opportunityId_key" ON "ChainOpportunity"("network", "contractId", "opportunityId");

-- CreateIndex
CREATE INDEX "ChainPosition_network_investor_idx" ON "ChainPosition"("network", "investor");

-- CreateIndex
CREATE UNIQUE INDEX "ChainPosition_network_contractId_opportunityId_investor_key" ON "ChainPosition"("network", "contractId", "opportunityId", "investor");

-- CreateIndex
CREATE INDEX "ChainCashFlow_network_contractId_opportunityId_ledger_idx" ON "ChainCashFlow"("network", "contractId", "opportunityId", "ledger");

-- CreateIndex
CREATE INDEX "ChainCashFlow_network_actor_idx" ON "ChainCashFlow"("network", "actor");

-- CreateIndex
CREATE UNIQUE INDEX "ChainPassport_network_contractId_business_key" ON "ChainPassport"("network", "contractId", "business");

-- CreateIndex
CREATE UNIQUE INDEX "ChainCredential_network_contractId_business_kind_key" ON "ChainCredential"("network", "contractId", "business", "kind");

-- CreateIndex
CREATE INDEX "ChainScoreEvent_network_business_ledger_idx" ON "ChainScoreEvent"("network", "business", "ledger");

-- CreateIndex
CREATE INDEX "ChainMismatchAlert_status_lastSeenAt_idx" ON "ChainMismatchAlert"("status", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChainMismatchAlert_network_contractId_subject_field_key" ON "ChainMismatchAlert"("network", "contractId", "subject", "field");

-- CreateIndex
CREATE INDEX "ReputationReconciliation_status_nextAttemptAt_idx" ON "ReputationReconciliation"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReputationReconciliation_network_escrowContract_loanId_key" ON "ReputationReconciliation"("network", "escrowContract", "loanId");

ALTER TABLE "ChainEvent" ADD CONSTRAINT "ChainEvent_status_valid"
  CHECK ("status" IN ('Pending', 'Processed', 'DeadLetter') AND "attempts" >= 0);
ALTER TABLE "ChainCashFlow" ADD CONSTRAINT "ChainCashFlow_amount_integer"
  CHECK ("amountStroops" ~ '^[0-9]+$');
ALTER TABLE "ChainScoreEvent" ADD CONSTRAINT "ChainScoreEvent_score_bounds"
  CHECK ("scoreAfter" BETWEEN 0 AND 1000 AND ("scoreBefore" IS NULL OR "scoreBefore" BETWEEN 0 AND 1000));
ALTER TABLE "ReputationReconciliation" ADD CONSTRAINT "ReputationReconciliation_state_valid"
  CHECK ("status" IN ('Pending', 'Reported', 'ReconciliationRequired', 'Retrying', 'Reconciled', 'ManualReview')
    AND "attempts" >= 0 AND (("retryTx" IS NULL) = ("signedXdr" IS NULL)));

CREATE FUNCTION fdo_chain_event_identity_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
    OR NEW."network" IS DISTINCT FROM OLD."network"
    OR NEW."contractId" IS DISTINCT FROM OLD."contractId"
    OR NEW."txHash" IS DISTINCT FROM OLD."txHash"
    OR NEW."eventPosition" IS DISTINCT FROM OLD."eventPosition"
    OR NEW."ledger" IS DISTINCT FROM OLD."ledger"
    OR NEW."topic" IS DISTINCT FROM OLD."topic"
    OR NEW."payload" IS DISTINCT FROM OLD."payload" THEN
    RAISE EXCEPTION 'chain event identity and payload are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ChainEvent_identity_immutable" BEFORE UPDATE ON "ChainEvent"
  FOR EACH ROW EXECUTE FUNCTION fdo_chain_event_identity_immutable();
