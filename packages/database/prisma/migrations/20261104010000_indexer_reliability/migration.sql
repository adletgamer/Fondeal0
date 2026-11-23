-- Additive only. The previous WS-03 migration is already present in one Neon branch.
ALTER TABLE "ChainPassport" ADD COLUMN "observedAt" TIMESTAMP(3);
ALTER TABLE "ChainCheckpoint" ADD COLUMN "auditOffset" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ChainCredential" ADD COLUMN "expiresAt" BIGINT;
ALTER TABLE "ChainCredential" ADD COLUMN "observedAt" TIMESTAMP(3);
CREATE INDEX "ChainCredential_status_expiresAt_idx" ON "ChainCredential"("status", "expiresAt");
