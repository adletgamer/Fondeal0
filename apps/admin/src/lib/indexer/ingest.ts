import type { Prisma } from '@fondealo/database';
import { prisma } from '@fondealo/database';
import { EscrowClient } from '@fondealo/sdk/escrow';
import { PassportClient } from '@fondealo/sdk/passport';
import { rpc } from '@stellar/stellar-sdk';
import { randomUUID } from 'node:crypto';
import {
  decodeEvent,
  jsonSafe,
  requiredAmount,
  requiredText,
  type ContractKind,
  type DecodedEvent,
} from './events';

export interface IndexerConfig {
  network: string;
  networkPassphrase: string;
  rpcUrl: string;
  contracts: Record<ContractKind, string>;
  startLedger: number;
}

export class HistoryGapError extends Error {
  constructor(
    readonly requested: number,
    readonly oldest: number,
  ) {
    super(`HISTORY_GAP: requested ledger ${requested}, RPC oldest ${oldest}`);
  }
}

/** A single event stream services all three contracts; each keeps an independent checkpoint. */
export class StellarIndexer {
  private readonly server: rpc.Server;
  private readonly escrow: EscrowClient;
  private readonly passport: PassportClient;

  constructor(readonly config: IndexerConfig) {
    if (
      !config.rpcUrl.startsWith('https://') ||
      !config.networkPassphrase ||
      Object.values(config.contracts).some((id) => !/^C[A-Z2-7]{55}$/.test(id)) ||
      !Number.isSafeInteger(config.startLedger) ||
      config.startLedger < 1
    )
      throw new Error('INDEXER_CONFIG_INVALID');
    this.server = new rpc.Server(config.rpcUrl);
    const transport = { rpcUrl: config.rpcUrl, networkPassphrase: config.networkPassphrase };
    this.escrow = new EscrowClient(config.contracts.escrow, transport);
    this.passport = new PassportClient(config.contracts.passport, transport);
  }

  async runOnce(): Promise<Record<ContractKind, number>> {
    const network = await this.server.getNetwork();
    if (network.passphrase !== this.config.networkPassphrase)
      throw new Error('INDEXER_NETWORK_MISMATCH');
    const result = {} as Record<ContractKind, number>;
    for (const kind of ['passport', 'score', 'escrow'] as const)
      result[kind] = await this.ingestContract(kind);
    return result;
  }

  /** Contract reads detect stale or corrupted projections without rewriting them silently. */
  async auditRecent(limit = 10): Promise<number> {
    const rows = await prisma.chainOpportunity.findMany({
      where: {
        network: this.config.network,
        contractId: this.config.contracts.escrow,
      },
      orderBy: { lastLedger: 'desc' },
      take: limit,
    });
    let mismatches = 0;
    for (const row of rows) {
      const current = await this.escrow.getOpportunity(row.opportunityId);
      const fields: Record<string, [string, string]> = {
        principal: [row.principalStroops, current?.principal ?? 'missing'],
        collateral: [row.collateralStroops, current?.collateralAmount ?? 'missing'],
        funded: [row.fundedStroops, current?.funded ?? 'missing'],
        repaid: [row.repaidStroops, current?.repaid ?? 'missing'],
        status: [row.status, current?.status ?? 'missing'],
      };
      for (const [field, [projected, onchain]] of Object.entries(fields)) {
        const id = `${row.id}|${field}`;
        if (projected !== onchain) {
          mismatches += 1;
          await prisma.chainMismatchAlert.upsert({
            where: { id },
            create: {
              id,
              network: row.network,
              contractId: row.contractId,
              subject: row.opportunityId,
              field,
              projected,
              onchain,
            },
            update: { projected, onchain, status: 'Open' },
          });
          console.error('[stellar-indexer] projection mismatch', {
            contractId: row.contractId,
            loanId: row.opportunityId,
            field,
          });
        } else {
          await prisma.chainMismatchAlert.updateMany({
            where: { id, status: 'Open' },
            data: { status: 'Resolved' },
          });
        }
      }
    }
    return mismatches;
  }

  /** Rebuild read models atomically from the durable event archive plus current contract reads. */
  async rebuildFromArchive(): Promise<number> {
    const contractIds = Object.values(this.config.contracts);
    const owner = randomUUID();
    await prisma.$transaction(async (tx) => {
      for (const contractId of contractIds) {
        const claimed = await tx.chainCheckpoint.updateMany({
          where: {
            network: this.config.network,
            contractId,
            OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
          },
          data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 300_000) },
        });
        if (claimed.count !== 1) throw new Error('INDEXER_BUSY_OR_UNINITIALIZED');
      }
    });
    try {
      const deadLetters = await prisma.chainEvent.count({
        where: {
          network: this.config.network,
          contractId: { in: contractIds },
          status: { not: 'Processed' },
        },
      });
      if (deadLetters > 0) throw new Error('ARCHIVE_HAS_UNPROCESSED_EVENTS');
      const events = await prisma.chainEvent.findMany({
        where: {
          network: this.config.network,
          contractId: { in: contractIds },
          status: 'Processed',
        },
        orderBy: [{ ledger: 'asc' }, { eventPosition: 'asc' }],
        take: 10_001,
      });
      if (events.length > 10_000) throw new Error('REBUILD_BATCH_LIMIT_EXCEEDED');
      const prepared: Array<{
        event: DecodedEvent;
        kind: ContractKind;
        snapshot: Awaited<ReturnType<StellarIndexer['readSnapshot']>>;
      }> = [];
      for (const row of events) {
        const payload = row.payload as { subject?: string; value?: Record<string, unknown> };
        if (typeof payload.subject !== 'string' || !payload.value)
          throw new Error('ARCHIVE_EVENT_INVALID');
        const event: DecodedEvent = {
          id: row.id,
          network: row.network,
          contractId: row.contractId,
          txHash: row.txHash,
          position: row.eventPosition,
          ledger: row.ledger,
          topic: row.topic,
          subject: payload.subject,
          value: payload.value,
        };
        const kind = Object.entries(this.config.contracts).find(
          ([, id]) => id === row.contractId,
        )?.[0] as ContractKind | undefined;
        if (!kind) throw new Error('ARCHIVE_CONTRACT_MISMATCH');
        prepared.push({ event, kind, snapshot: await this.readSnapshot(event, kind) });
      }
      await prisma.$transaction(
        async (tx) => {
          // A network may host multiple deployment generations. Rebuild only
          // the configured contract set and leave other projections intact.
          const filter = {
            network: this.config.network,
            contractId: { in: contractIds },
          };
          await tx.chainCashFlow.deleteMany({ where: filter });
          await tx.chainPosition.deleteMany({ where: filter });
          await tx.chainOpportunity.deleteMany({ where: filter });
          await tx.chainCredential.deleteMany({ where: filter });
          await tx.chainPassport.deleteMany({ where: filter });
          await tx.chainScoreEvent.deleteMany({ where: filter });
          for (const item of prepared)
            await this.project(tx, item.event, item.kind, item.snapshot, true);
        },
        { timeout: 120_000 },
      );
      return prepared.length;
    } finally {
      await prisma.chainCheckpoint.updateMany({
        where: { network: this.config.network, contractId: { in: contractIds }, leaseOwner: owner },
        data: { leaseOwner: null, leaseUntil: null },
      });
    }
  }

  async ingestContract(kind: ContractKind): Promise<number> {
    const contractId = this.config.contracts[kind];
    const where = { network_contractId: { network: this.config.network, contractId } };
    await prisma.chainCheckpoint.upsert({
      where,
      create: {
        network: this.config.network,
        contractId,
        nextLedger: BigInt(this.config.startLedger),
      },
      update: {},
    });
    const owner = randomUUID();
    const claimed = await prisma.chainCheckpoint.updateMany({
      where: {
        network: this.config.network,
        contractId,
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
      },
      data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + 90_000) },
    });
    if (claimed.count === 0) return 0;
    try {
      const checkpoint = await prisma.chainCheckpoint.findUniqueOrThrow({ where });
      const nextLedger = checkpoint ? Number(checkpoint.nextLedger) : this.config.startLedger;
      const health = await this.server.getHealth();
      if (nextLedger < health.oldestLedger)
        throw new HistoryGapError(nextLedger, health.oldestLedger);
      if (nextLedger > health.latestLedger) return 0;
      const filters: rpc.Api.EventFilter[] = [{ type: 'contract', contractIds: [contractId] }];
      const response = checkpoint?.cursor
        ? await this.server.getEvents({ filters, cursor: checkpoint.cursor, limit: 100 })
        : await this.server.getEvents({ filters, startLedger: nextLedger, limit: 100 });
      if (nextLedger < response.oldestLedger)
        throw new HistoryGapError(nextLedger, response.oldestLedger);
      let count = 0;
      for (const raw of response.events) {
        const event = decodeEvent(raw, this.config.network, contractId);
        await this.process(event, kind);
        count += 1;
      }
      // Advance only after all events and projections have committed.
      const resumeLedger =
        response.events.length === 100
          ? BigInt(response.events[response.events.length - 1]!.ledger)
          : BigInt(response.latestLedger + 1);
      await prisma.chainCheckpoint.upsert({
        where,
        create: {
          network: this.config.network,
          contractId,
          nextLedger: resumeLedger,
          cursor: response.cursor,
        },
        update: { nextLedger: resumeLedger, cursor: response.cursor },
      });
      return count;
    } finally {
      await prisma.chainCheckpoint.updateMany({
        where: { network: this.config.network, contractId, leaseOwner: owner },
        data: { leaseOwner: null, leaseUntil: null },
      });
    }
  }

  private async process(event: DecodedEvent, kind: ContractKind): Promise<void> {
    const existing = await prisma.chainEvent.findUnique({ where: { id: event.id } });
    if (existing?.status === 'Processed') return;
    try {
      const snapshot = await this.readSnapshot(event, kind);
      await prisma.$transaction(async (tx) => {
        await tx.chainEvent.upsert({
          where: { id: event.id },
          create: {
            id: event.id,
            network: event.network,
            contractId: event.contractId,
            txHash: event.txHash,
            eventPosition: event.position,
            ledger: event.ledger,
            topic: event.topic,
            payload: jsonSafe({ subject: event.subject, value: event.value }),
            status: 'Pending',
          },
          update: { attempts: { increment: 1 }, status: 'Pending', errorCode: null },
        });
        await this.project(tx, event, kind, snapshot);
        await tx.chainEvent.update({
          where: { id: event.id },
          data: { status: 'Processed', processedAt: new Date() },
        });
      });
    } catch (error) {
      const code = error instanceof Error ? error.message.slice(0, 120) : 'UNKNOWN';
      await prisma.chainEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          network: event.network,
          contractId: event.contractId,
          txHash: event.txHash,
          eventPosition: event.position,
          ledger: event.ledger,
          topic: event.topic,
          payload: jsonSafe({ subject: event.subject, value: event.value }),
          status: 'DeadLetter',
          attempts: 1,
          errorCode: code,
        },
        update: { status: 'DeadLetter', attempts: { increment: 1 }, errorCode: code },
      });
      throw error;
    }
  }

  private async readSnapshot(event: DecodedEvent, kind: ContractKind) {
    if (
      kind === 'escrow' &&
      ['created', 'funded', 'released', 'repaid', 'defaulted', 'cancelled'].includes(event.topic)
    ) {
      const opportunityId = event.subject;
      const opportunity = await this.escrow.getOpportunity(opportunityId);
      if (!opportunity) throw new Error('ESCROW_STATE_MISSING');
      const position =
        event.topic === 'funded'
          ? await this.escrow.getPosition(
              opportunityId,
              requiredText(event.value['investor'], 'INVESTOR'),
            )
          : null;
      return { opportunity, position };
    }
    if (
      kind === 'passport' &&
      event.subject &&
      [
        'issued',
        'kyb_updated',
        'reputation_updated',
        'status_changed',
        'credential_added',
        'credential_revoked',
      ].includes(event.topic)
    ) {
      const passport = await this.passport.get(event.subject);
      if (!passport) throw new Error('PASSPORT_STATE_MISSING');
      return { passport };
    }
    return {};
  }

  private async project(
    tx: Prisma.TransactionClient,
    event: DecodedEvent,
    kind: ContractKind,
    snapshot: Awaited<ReturnType<StellarIndexer['readSnapshot']>>,
    replay = false,
  ): Promise<void> {
    if (kind === 'escrow') await this.projectEscrow(tx, event, snapshot, replay);
    if (kind === 'passport') await this.projectPassport(tx, event, snapshot);
    if (kind === 'score') await this.projectScore(tx, event);
  }

  private async projectEscrow(
    tx: Prisma.TransactionClient,
    event: DecodedEvent,
    snapshot: Awaited<ReturnType<StellarIndexer['readSnapshot']>>,
    replay: boolean,
  ): Promise<void> {
    const loanId = event.subject;
    if (snapshot.opportunity) {
      const o = snapshot.opportunity;
      const id = `${event.network}|${event.contractId}|${loanId}`;
      const data = {
        business: o.business,
        principalStroops: o.principal,
        collateralStroops: o.collateralAmount,
        fundedStroops: o.funded,
        repaidStroops: o.repaid,
        aprBps: o.aprBps,
        termDays: o.termDays,
        status: o.status,
        dueAt: BigInt(o.dueAt),
        lastLedger: event.ledger,
        lastTxHash: event.txHash,
      };
      await tx.chainOpportunity.upsert({
        where: { id },
        create: {
          id,
          network: event.network,
          contractId: event.contractId,
          opportunityId: loanId,
          ...data,
        },
        update: data,
      });
      if (snapshot.position) {
        const p = snapshot.position;
        const positionId = `${id}|${p.investor}`;
        await tx.chainPosition.upsert({
          where: { id: positionId },
          create: {
            id: positionId,
            network: event.network,
            contractId: event.contractId,
            opportunityId: loanId,
            investor: p.investor,
            contributedStroops: p.amount,
            lastLedger: event.ledger,
            lastTxHash: event.txHash,
          },
          update: {
            contributedStroops: p.amount,
            lastLedger: event.ledger,
            lastTxHash: event.txHash,
          },
        });
      }
    }
    if (
      ['created', 'funded', 'released', 'repaid', 'defaulted', 'cancelled'].includes(event.topic)
    ) {
      const amount =
        event.topic === 'funded' || event.topic === 'repaid'
          ? requiredAmount(event.value['amount'], 'AMOUNT')
          : event.topic === 'released'
            ? requiredAmount(event.value['principal'], 'PRINCIPAL')
            : event.topic === 'defaulted'
              ? requiredAmount(event.value['recovered'], 'RECOVERED')
              : '0';
      await tx.chainCashFlow.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          network: event.network,
          contractId: event.contractId,
          opportunityId: loanId,
          kind: event.topic,
          actor:
            event.topic === 'funded' ? requiredText(event.value['investor'], 'INVESTOR') : null,
          amountStroops: amount,
          ledger: event.ledger,
          txHash: event.txHash,
        },
        update: {},
      });
    }
    if (
      !replay &&
      ((event.topic === 'repaid' && event.value['final_payment'] === true) ||
        event.topic === 'defaulted')
    ) {
      const id = `${event.network}|${event.contractId}|${loanId}`;
      const business =
        event.topic === 'defaulted'
          ? requiredText(event.value['business'], 'BUSINESS')
          : (await tx.chainOpportunity.findUniqueOrThrow({ where: { id } })).business;
      await tx.reputationReconciliation.upsert({
        where: { id },
        create: {
          id,
          network: event.network,
          escrowContract: event.contractId,
          loanId,
          business,
          outcome: event.topic === 'defaulted' ? 'Defaulted' : 'Repaid',
          settlementTx: event.txHash,
          status: 'Pending',
        },
        update: {
          outcome: event.topic === 'defaulted' ? 'Defaulted' : 'Repaid',
          settlementTx: event.txHash,
        },
      });
    }
    if (
      !replay &&
      (event.topic === 'reputation_not_reported' || event.topic === 'reputation_reported')
    ) {
      const id = `${event.network}|${event.contractId}|${loanId}`;
      const status = event.topic === 'reputation_reported' ? 'Reported' : 'ReconciliationRequired';
      await tx.reputationReconciliation.upsert({
        where: { id },
        create: {
          id,
          network: event.network,
          escrowContract: event.contractId,
          loanId,
          business: requiredText(event.value['business'], 'BUSINESS'),
          outcome: event.value['defaulted'] === true ? 'Defaulted' : 'Unknown',
          settlementTx: event.txHash,
          status,
        },
        update: { status },
      });
    }
  }

  private async projectPassport(
    tx: Prisma.TransactionClient,
    event: DecodedEvent,
    snapshot: Awaited<ReturnType<StellarIndexer['readSnapshot']>>,
  ): Promise<void> {
    const p = snapshot.passport;
    if (!p) return;
    const id = `${event.network}|${event.contractId}|${event.subject}`;
    const data = {
      passportId: String(p.passportId),
      kybStatus: p.kybStatus,
      status: p.status ?? 'Unknown',
      score: p.score,
      riskBand: p.riskBand,
      loansTotal: p.loansTotal,
      loansRepaid: p.loansRepaid,
      onTimeStreak: p.onTimeStreak,
      dataHash: p.dataHash,
      lastLedger: event.ledger,
      lastTxHash: event.txHash,
    };
    await tx.chainPassport.upsert({
      where: { id },
      create: {
        id,
        network: event.network,
        contractId: event.contractId,
        business: event.subject,
        ...data,
      },
      update: data,
    });
    if (event.topic === 'credential_added' || event.topic === 'credential_revoked') {
      const kind = requiredText(event.value['kind'], 'KIND');
      const credentialId = `${id}|${kind}`;
      await tx.chainCredential.upsert({
        where: { id: credentialId },
        create: {
          id: credentialId,
          network: event.network,
          contractId: event.contractId,
          business: event.subject,
          kind,
          status: event.topic === 'credential_added' ? 'Active' : 'Revoked',
          lastLedger: event.ledger,
          lastTxHash: event.txHash,
        },
        update: {
          status: event.topic === 'credential_added' ? 'Active' : 'Revoked',
          lastLedger: event.ledger,
          lastTxHash: event.txHash,
        },
      });
    }
  }

  private async projectScore(tx: Prisma.TransactionClient, event: DecodedEvent): Promise<void> {
    if (event.topic === 'scored') {
      await tx.chainScoreEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          network: event.network,
          contractId: event.contractId,
          business: event.subject,
          scoreBefore: Number(event.value['score_before']),
          scoreAfter: Number(event.value['score_after']),
          ledger: event.ledger,
          txHash: event.txHash,
        },
        update: {},
      });
    }
    if (event.topic === 'loan_scored') {
      await tx.chainScoreEvent.updateMany({
        where: {
          network: event.network,
          contractId: event.contractId,
          txHash: event.txHash,
          business: requiredText(event.value['business'], 'BUSINESS'),
          loanId: null,
        },
        data: {
          loanId: event.subject,
          escrowContract: requiredText(event.value['escrow'], 'ESCROW'),
        },
      });
    }
  }
}
