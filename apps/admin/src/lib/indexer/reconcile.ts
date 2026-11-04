import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { prisma, type ReputationReconciliation } from '@fondealo/database';
import { EscrowClient } from '@fondealo/sdk/escrow';
import { PassportClient } from '@fondealo/sdk/passport';
import { ScoreClient } from '@fondealo/sdk/score';
import { rpc, TransactionBuilder, type Transaction } from '@stellar/stellar-sdk';
import { attachVerifiedIssuerSignature, type IssuerSigningService } from '../issuance/signing';

export interface ReconciliationConfig {
  network: string;
  networkPassphrase: string;
  rpcUrl: string;
  escrowContractId: string;
  scoreContractId: string;
  passportContractId: string;
  keeperAddress: string;
}

export class ReputationWorker {
  private readonly escrow: EscrowClient;
  private readonly score: ScoreClient;
  private readonly passport: PassportClient;
  private readonly server: rpc.Server;
  private retryAbiReady = false;

  constructor(
    readonly config: ReconciliationConfig,
    readonly signer: IssuerSigningService,
  ) {
    if (!config.rpcUrl.startsWith('https://') || !config.keeperAddress || !config.networkPassphrase)
      throw new Error('RECONCILIATION_CONFIG_INVALID');
    const transport = { rpcUrl: config.rpcUrl, networkPassphrase: config.networkPassphrase };
    this.escrow = new EscrowClient(config.escrowContractId, transport);
    this.score = new ScoreClient(config.scoreContractId, transport);
    this.passport = new PassportClient(config.passportContractId, transport);
    this.server = new rpc.Server(config.rpcUrl);
  }

  async runOnce(limit = 5): Promise<number> {
    if ((await this.escrow.getKeeper()) !== this.config.keeperAddress)
      throw new Error('KEEPER_ROLE_MISMATCH');
    const [escrowMethods, scoreMethods] = await Promise.all([
      this.server.getContractMethods(this.config.escrowContractId),
      this.server.getContractMethods(this.config.scoreContractId),
    ]);
    this.retryAbiReady =
      escrowMethods.some((m) => m.name === 'retry_reputation') &&
      escrowMethods.some((m) => m.name === 'get_reputation') &&
      scoreMethods.some((m) => m.name === 'was_loan_reported');
    const rows = await prisma.reputationReconciliation.findMany({
      where: {
        network: this.config.network,
        escrowContract: this.config.escrowContractId,
        status: { in: ['Pending', 'Reported', 'ReconciliationRequired', 'Retrying'] },
        nextAttemptAt: { lte: new Date() },
      },
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    let processed = 0;
    for (const row of rows) {
      const owner = randomUUID();
      const claimed = await prisma.reputationReconciliation.updateMany({
        where: {
          id: row.id,
          status: row.status,
          updatedAt: row.updatedAt,
          nextAttemptAt: { lte: new Date() },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
        },
        data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 90_000) },
      });
      if (claimed.count === 0) continue;
      try {
        await this.process(row, owner);
      } catch (error) {
        const code = error instanceof Error ? error.message.slice(0, 120) : 'UNKNOWN';
        console.error('[reputation] retry required', { loanId: row.loanId, code });
        if (code !== 'RECONCILIATION_LEASE_LOST')
          await this.write(row.id, owner, {
            status: 'Retrying',
            attempts: { increment: 1 },
            lastErrorCode: code,
            nextAttemptAt: new Date(Date.now() + Math.min(3_600_000, 60_000 * (row.attempts + 1))),
          });
      } finally {
        await prisma.reputationReconciliation.updateMany({
          where: { id: row.id, leaseOwner: owner },
          data: { leaseOwner: null, leaseUntil: null },
        });
      }
      processed += 1;
    }
    return processed;
  }

  private async write(
    id: string,
    owner: string,
    data: Parameters<typeof prisma.reputationReconciliation.updateMany>[0]['data'],
  ): Promise<void> {
    const updated = await prisma.reputationReconciliation.updateMany({
      where: { id, leaseOwner: owner, leaseUntil: { gt: new Date() } },
      data: { ...data, leaseUntil: new Date(Date.now() + 90_000) },
    });
    if (updated.count !== 1) throw new Error('RECONCILIATION_LEASE_LOST');
  }

  private async process(row: ReputationReconciliation, owner: string): Promise<void> {
    if (!this.retryAbiReady) {
      await this.manualReview(row.id, owner, 'ESCROW_ABI_NOT_RETRYABLE');
      return;
    }
    const outcome = await this.escrow.getReputation(row.loanId);
    if (!outcome || outcome['business'] !== row.business || !outcome['settled_at']) {
      await this.manualReview(row.id, owner, 'SETTLEMENT_OUTCOME_MISMATCH');
      return;
    }
    const onchainOutcome = outcome['defaulted'] === true ? 'Defaulted' : 'Repaid';
    if (row.outcome !== 'Unknown' && row.outcome !== onchainOutcome) {
      await this.manualReview(row.id, owner, 'SETTLEMENT_OUTCOME_MISMATCH');
      return;
    }
    const marker = await this.score.wasLoanReported(this.config.escrowContractId, row.loanId);
    if (marker !== (outcome['reported'] === true)) {
      await this.manualReview(row.id, owner, 'SCORE_ESCROW_MISMATCH');
      return;
    }
    if (marker) {
      const passport = await this.passport.get(row.business);
      if (!passport) {
        await this.manualReview(row.id, owner, 'PASSPORT_MISSING_AFTER_REPORT');
        return;
      }
      await this.write(row.id, owner, {
        status: 'Reconciled',
        outcome: onchainOutcome,
        lastErrorCode: null,
      });
      return;
    }
    const passport = await this.passport.get(row.business);
    if (!passport || passport.status === 'Revoked') {
      await this.manualReview(row.id, owner, 'PASSPORT_NOT_RETRYABLE');
      return;
    }
    if (passport.status === 'Frozen') {
      await this.write(row.id, owner, {
        status: 'ReconciliationRequired',
        lastErrorCode: 'PASSPORT_FROZEN',
        nextAttemptAt: new Date(Date.now() + 3_600_000),
      });
      return;
    }
    if (row.retryTx && row.signedXdr) {
      const status = await this.server.getTransaction(row.retryTx);
      if (status.status === 'SUCCESS') {
        await this.verifyAfterRetry(row, owner);
        return;
      }
      if (status.status === 'NOT_FOUND' && Date.now() - row.updatedAt.getTime() < 120_000) return; // Uncertain RPC result: allow it to confirm before preparing another tx.
    }
    const unsigned = await this.escrow.retryReputation(row.loanId, this.config.keeperAddress);
    await this.write(row.id, owner, {}); // Fence again before requesting a signature.
    const tx = TransactionBuilder.fromXDR(
      unsigned.xdr,
      this.config.networkPassphrase,
    ) as Transaction;
    const hash = Buffer.from(tx.hash()).toString('hex');
    const signature = await this.signer.signHash(
      hash,
      this.config.keeperAddress,
      this.config.networkPassphrase,
    );
    const signed = attachVerifiedIssuerSignature(
      unsigned.xdr,
      signature,
      this.config.keeperAddress,
      this.config.networkPassphrase,
    );
    await this.write(row.id, owner, {
      status: 'Retrying',
      outcome: onchainOutcome,
      retryTx: signed.hash,
      signedXdr: signed.signedXdr,
      attempts: { increment: 1 },
      nextAttemptAt: new Date(Date.now() + 120_000),
    });
    const sent = await this.server.sendTransaction(
      TransactionBuilder.fromXDR(signed.signedXdr, this.config.networkPassphrase) as Transaction,
    );
    if (sent.status === 'ERROR' || sent.hash !== signed.hash)
      throw new Error('REPUTATION_TX_REJECTED');
    await this.verifyAfterRetry(row, owner);
  }

  private async verifyAfterRetry(row: ReputationReconciliation, owner: string): Promise<void> {
    const outcome = await this.escrow.getReputation(row.loanId);
    const marker = await this.score.wasLoanReported(this.config.escrowContractId, row.loanId);
    if (outcome?.['reported'] === true && marker && (await this.passport.get(row.business))) {
      await this.write(row.id, owner, { status: 'Reconciled', lastErrorCode: null });
    } else {
      await this.write(row.id, owner, {
        status: 'Retrying',
        nextAttemptAt: new Date(Date.now() + 120_000),
        lastErrorCode: 'AWAITING_CHAIN_CONFIRMATION',
      });
    }
  }

  private async manualReview(id: string, owner: string, code: string): Promise<void> {
    console.error('[reputation] manual review required', { id, code });
    await this.write(id, owner, {
      status: 'ManualReview',
      lastErrorCode: code,
    });
  }
}
