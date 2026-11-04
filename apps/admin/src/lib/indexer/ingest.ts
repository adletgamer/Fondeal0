import type { Prisma } from '@fondealo/database';
import { prisma } from '@fondealo/database';
import { EscrowClient } from '@fondealo/sdk/escrow';
import { PassportClient } from '@fondealo/sdk/passport';
import { rpc } from '@stellar/stellar-sdk';
import { createHash, randomUUID } from 'node:crypto';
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

const LEASE_MS = 90_000;
const TOPICS: Record<ContractKind, ReadonlySet<string>> = {
  escrow: new Set([
    'authorization_granted',
    'authorization_revoked',
    'created',
    'funded',
    'released',
    'repaid',
    'defaulted',
    'cancelled',
    'reputation_not_reported',
    'reputation_reported',
    'pause_changed',
    'role_changed',
    'admin_proposed',
  ]),
  passport: new Set([
    'issued',
    'kyb_updated',
    'reputation_updated',
    'metadata_updated',
    'status_changed',
    'credential_added',
    'credential_revoked',
    'role_changed',
    'admin_proposed',
  ]),
  score: new Set(['scored', 'loan_scored', 'role_changed', 'admin_proposed']),
};

function positive(value: unknown, name: string): bigint {
  const number = BigInt(requiredAmount(value, name));
  if (number <= 0n) throw new Error(`EVENT_${name}_INVALID`);
  return number;
}

function scoreValue(value: unknown): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value)))
    throw new Error('EVENT_SCORE_INVALID');
  const score = Number(value);
  if (!Number.isSafeInteger(score) || score < 0 || score > 1000)
    throw new Error('EVENT_SCORE_INVALID');
  return score;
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
    await prisma.chainCredential.updateMany({
      where: {
        network: this.config.network,
        contractId: this.config.contracts.passport,
        status: 'Active',
        expiresAt: { lte: BigInt(Math.floor(Date.now() / 1000)) },
      },
      data: { status: 'Expired' },
    });
    const result = {} as Record<ContractKind, number>;
    for (const kind of ['passport', 'score', 'escrow'] as const)
      result[kind] = await this.ingestContract(kind);
    return result;
  }

  /** Contract reads detect stale or corrupted projections without rewriting them silently. */
  async auditRecent(limit = 10): Promise<number> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20)
      throw new Error('AUDIT_LIMIT_INVALID');
    const key = {
      network_contractId: {
        network: this.config.network,
        contractId: this.config.contracts.escrow,
      },
    };
    const checkpoint = await prisma.chainCheckpoint.findUniqueOrThrow({ where: key });
    const total = await prisma.chainOpportunity.count({
      where: { network: this.config.network, contractId: this.config.contracts.escrow },
    });
    if (total === 0) return 0;
    const offset = checkpoint.auditOffset % total;
    const advanced = await prisma.chainCheckpoint.updateMany({
      where: {
        network: this.config.network,
        contractId: this.config.contracts.escrow,
        auditOffset: checkpoint.auditOffset,
      },
      data: { auditOffset: (offset + limit) % total },
    });
    if (advanced.count !== 1) return 0; // Another auditor claimed this window.
    const query = {
      where: {
        network: this.config.network,
        contractId: this.config.contracts.escrow,
      },
      orderBy: { opportunityId: 'asc' as const },
    };
    const rows = await prisma.chainOpportunity.findMany({
      ...query,
      skip: offset,
      take: limit,
    });
    if (rows.length < Math.min(limit, total))
      rows.push(
        ...(await prisma.chainOpportunity.findMany({
          ...query,
          take: Math.min(limit, total) - rows.length,
        })),
      );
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

  /** Rebuild read models atomically from immutable events; current reads provide only static v2 fields. */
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
        if (!TOPICS[kind].has(event.topic)) throw new Error('ARCHIVE_TOPIC_UNKNOWN');
        prepared.push({ event, kind, snapshot: await this.readSnapshot(event, kind) });
      }
      await prisma.$transaction(
        async (tx) => {
          for (const contractId of contractIds) await this.fence(tx, contractId, owner, 300_000);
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
      data: { leaseOwner: owner, leaseUntil: new Date(Date.now() + LEASE_MS) },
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
        let event: DecodedEvent;
        try {
          event = decodeEvent(raw, this.config.network, contractId);
          if (!TOPICS[kind].has(event.topic)) throw new Error('EVENT_TOPIC_UNKNOWN');
        } catch (error) {
          await this.recordDecodeFailure(raw, contractId, owner, error);
          throw error;
        }
        await this.process(event, kind, owner);
        count += 1;
      }
      // Advance only after all events and projections have committed.
      const resumeLedger =
        response.events.length === 100
          ? BigInt(response.events[response.events.length - 1]!.ledger)
          : BigInt(response.latestLedger + 1);
      const committed = await prisma.chainCheckpoint.updateMany({
        where: this.owned(contractId, owner),
        data: {
          nextLedger: resumeLedger,
          cursor: response.cursor,
          leaseUntil: new Date(Date.now() + LEASE_MS),
        },
      });
      if (committed.count !== 1) throw new Error('INDEXER_LEASE_LOST');
      return count;
    } finally {
      await prisma.chainCheckpoint.updateMany({
        where: { network: this.config.network, contractId, leaseOwner: owner },
        data: { leaseOwner: null, leaseUntil: null },
      });
    }
  }

  private owned(contractId: string, owner: string) {
    return {
      network: this.config.network,
      contractId,
      leaseOwner: owner,
      leaseUntil: { gt: new Date() },
    };
  }

  private async fence(
    tx: Prisma.TransactionClient,
    contractId: string,
    owner: string,
    duration = LEASE_MS,
  ) {
    const result = await tx.chainCheckpoint.updateMany({
      where: this.owned(contractId, owner),
      data: { leaseUntil: new Date(Date.now() + duration) },
    });
    if (result.count !== 1) throw new Error('INDEXER_LEASE_LOST');
  }

  private async recordDecodeFailure(
    raw: rpc.Api.EventResponse,
    contractId: string,
    owner: string,
    error: unknown,
  ) {
    const position =
      typeof raw.id === 'string' && raw.id
        ? raw.id
        : `malformed-${createHash('sha256').update(`${raw.txHash}|${raw.ledger}|${raw.transactionIndex}|${raw.operationIndex}`).digest('hex')}`;
    const txHash =
      typeof raw.txHash === 'string' && /^[a-f0-9]{64}$/i.test(raw.txHash)
        ? raw.txHash
        : '0'.repeat(64);
    const id = `${this.config.network}|${contractId}|${txHash}|${position}`;
    await prisma.$transaction(async (tx) => {
      await this.fence(tx, contractId, owner);
      await tx.chainEvent.upsert({
        where: { id },
        create: {
          id,
          network: this.config.network,
          contractId,
          txHash,
          eventPosition: position,
          ledger: Number.isSafeInteger(raw.ledger) && raw.ledger >= 0 ? BigInt(raw.ledger) : 0n,
          topic: 'decode_error',
          payload: { rawEventId: raw.id ?? null },
          status: 'DeadLetter',
          attempts: 1,
          errorCode: error instanceof Error ? error.message.slice(0, 120) : 'EVENT_DECODE_FAILED',
        },
        update: {
          status: 'DeadLetter',
          attempts: { increment: 1 },
          errorCode: error instanceof Error ? error.message.slice(0, 120) : 'EVENT_DECODE_FAILED',
        },
      });
    });
  }

  private async process(event: DecodedEvent, kind: ContractKind, owner: string): Promise<void> {
    const existing = await prisma.chainEvent.findUnique({ where: { id: event.id } });
    if (existing?.status === 'Processed') return;
    try {
      const snapshot = await this.readSnapshot(event, kind);
      await prisma.$transaction(async (tx) => {
        await this.fence(tx, event.contractId, owner);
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
      if (error instanceof Error && error.message === 'INDEXER_LEASE_LOST') throw error;
      const code = error instanceof Error ? error.message.slice(0, 120) : 'UNKNOWN';
      await prisma.$transaction(async (tx) => {
        await this.fence(tx, event.contractId, owner);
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
            status: 'DeadLetter',
            attempts: 1,
            errorCode: code,
          },
          update: { status: 'DeadLetter', attempts: { increment: 1 }, errorCode: code },
        });
      });
      throw error;
    }
  }

  private async readSnapshot(event: DecodedEvent, kind: ContractKind) {
    if (
      kind === 'escrow' &&
      (event.topic === 'created' || (event.topic === 'released' && event.value['due_at'] == null))
    ) {
      const opportunityId = event.subject;
      const opportunity = await this.escrow.getOpportunity(opportunityId);
      if (!opportunity) throw new Error('ESCROW_STATE_MISSING');
      return { opportunity };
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
      const credential = ['credential_added', 'credential_revoked'].includes(event.topic)
        ? await this.passport.getCredential(
            event.subject,
            requiredText(event.value['kind'], 'KIND'),
          )
        : null;
      return { passport, credential, observedAt: new Date() };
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
    const id = `${event.network}|${event.contractId}|${loanId}`;
    if (
      ![
        'created',
        'funded',
        'released',
        'repaid',
        'defaulted',
        'cancelled',
        'reputation_not_reported',
        'reputation_reported',
      ].includes(event.topic)
    )
      return;
    const prior = await tx.chainOpportunity.findUnique({ where: { id } });
    if (event.topic === 'created') {
      if (prior) throw new Error('ESCROW_DUPLICATE_CREATED');
      const o = snapshot.opportunity;
      const business = requiredText(event.value['business'], 'BUSINESS');
      const principal = positive(event.value['principal'], 'PRINCIPAL');
      const collateral = positive(event.value['collateral_amount'], 'COLLATERAL');
      if (
        !o ||
        o.business !== business ||
        BigInt(o.principal) !== principal ||
        BigInt(o.collateralAmount) !== collateral
      )
        throw new Error('ESCROW_STATIC_STATE_MISMATCH');
      const aprBps = event.value['apr_bps'] == null ? o.aprBps : Number(event.value['apr_bps']);
      const termDays =
        event.value['term_days'] == null ? o.termDays : Number(event.value['term_days']);
      if (
        !Number.isSafeInteger(aprBps) ||
        !Number.isSafeInteger(termDays) ||
        aprBps < 0 ||
        termDays <= 0 ||
        aprBps !== o.aprBps ||
        termDays !== o.termDays
      )
        throw new Error('ESCROW_STATIC_TERMS_MISMATCH');
      await tx.chainOpportunity.create({
        data: {
          id,
          network: event.network,
          contractId: event.contractId,
          opportunityId: loanId,
          business,
          principalStroops: principal.toString(),
          collateralStroops: collateral.toString(),
          fundedStroops: '0',
          repaidStroops: '0',
          aprBps,
          termDays,
          status: 'Open',
          dueAt: 0n,
          lastLedger: event.ledger,
          lastTxHash: event.txHash,
        },
      });
    } else if (['funded', 'released', 'repaid', 'defaulted', 'cancelled'].includes(event.topic)) {
      if (!prior) throw new Error('ESCROW_CREATED_EVENT_MISSING');
      const data: Prisma.ChainOpportunityUpdateInput = {
        lastLedger: event.ledger,
        lastTxHash: event.txHash,
      };
      if (event.topic === 'funded') {
        if (prior.status !== 'Open') throw new Error('ESCROW_FUNDING_ORDER_INVALID');
        const amount = positive(event.value['amount'], 'AMOUNT');
        const funded = BigInt(prior.fundedStroops) + amount;
        if (funded > BigInt(prior.principalStroops)) throw new Error('ESCROW_OVERFUNDED');
        data.fundedStroops = funded.toString();
        data.status = funded === BigInt(prior.principalStroops) ? 'Funded' : 'Open';
        const investor = requiredText(event.value['investor'], 'INVESTOR');
        const positionId = `${id}|${investor}`;
        const position = await tx.chainPosition.findUnique({ where: { id: positionId } });
        await tx.chainPosition.upsert({
          where: { id: positionId },
          create: {
            id: positionId,
            network: event.network,
            contractId: event.contractId,
            opportunityId: loanId,
            investor,
            contributedStroops: amount.toString(),
            lastLedger: event.ledger,
            lastTxHash: event.txHash,
          },
          update: {
            contributedStroops: (BigInt(position?.contributedStroops ?? '0') + amount).toString(),
            lastLedger: event.ledger,
            lastTxHash: event.txHash,
          },
        });
      } else if (event.topic === 'released') {
        if (
          prior.status !== 'Funded' ||
          requiredText(event.value['business'], 'BUSINESS') !== prior.business ||
          positive(event.value['principal'], 'PRINCIPAL') !== BigInt(prior.principalStroops)
        )
          throw new Error('ESCROW_RELEASE_ORDER_INVALID');
        const dueAt =
          event.value['due_at'] == null ? snapshot.opportunity?.dueAt : event.value['due_at'];
        if (dueAt == null || !/^\d+$/.test(String(dueAt)) || BigInt(String(dueAt)) <= 0n)
          throw new Error('ESCROW_DUE_AT_UNAVAILABLE');
        data.dueAt = BigInt(String(dueAt));
        data.status = 'Active';
      } else if (event.topic === 'repaid') {
        if (prior.status !== 'Active') throw new Error('ESCROW_REPAYMENT_ORDER_INVALID');
        data.repaidStroops = (
          BigInt(prior.repaidStroops) + positive(event.value['amount'], 'AMOUNT')
        ).toString();
        if (typeof event.value['final_payment'] !== 'boolean')
          throw new Error('ESCROW_REPAYMENT_FINAL_INVALID');
        data.status = event.value['final_payment'] ? 'Repaid' : 'Active';
      } else {
        const expected = event.topic === 'defaulted' ? 'Active' : 'Open';
        if (
          prior.status !== expected ||
          requiredText(event.value['business'], 'BUSINESS') !== prior.business
        )
          throw new Error('ESCROW_TERMINAL_ORDER_INVALID');
        data.status = event.topic === 'defaulted' ? 'Defaulted' : 'Cancelled';
      }
      await tx.chainOpportunity.update({ where: { id }, data });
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
      observedAt: snapshot.observedAt ?? new Date(),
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
      const raw = snapshot.credential;
      const expiry = raw?.['expires_at'];
      const expiresAt = expiry == null ? null : BigInt(String(expiry));
      const tag =
        Array.isArray(raw?.['status']) && raw['status'].length === 1
          ? raw['status'][0]
          : raw?.['status'];
      const rawStatus =
        tag === 0 || tag === 'Active'
          ? 'Active'
          : tag === 1 || tag === 'Revoked'
            ? 'Revoked'
            : null;
      if (raw && rawStatus === null) throw new Error('CREDENTIAL_STATUS_UNKNOWN');
      const credentialStatus =
        event.topic === 'credential_revoked' || rawStatus === 'Revoked'
          ? 'Revoked'
          : expiresAt != null && expiresAt <= BigInt(Math.floor(Date.now() / 1000))
            ? 'Expired'
            : rawStatus === 'Active'
              ? 'Active'
              : 'Unknown';
      if (!raw && event.topic === 'credential_added') throw new Error('CREDENTIAL_STATE_MISSING');
      await tx.chainCredential.upsert({
        where: { id: credentialId },
        create: {
          id: credentialId,
          network: event.network,
          contractId: event.contractId,
          business: event.subject,
          kind,
          status: credentialStatus,
          expiresAt,
          observedAt: snapshot.observedAt ?? new Date(),
          lastLedger: event.ledger,
          lastTxHash: event.txHash,
        },
        update: {
          status: credentialStatus,
          expiresAt,
          observedAt: snapshot.observedAt ?? new Date(),
          lastLedger: event.ledger,
          lastTxHash: event.txHash,
        },
      });
    }
  }

  private async projectScore(tx: Prisma.TransactionClient, event: DecodedEvent): Promise<void> {
    if (event.topic === 'scored') {
      const matching = await tx.chainEvent.findMany({
        where: {
          network: event.network,
          contractId: event.contractId,
          txHash: event.txHash,
          topic: 'loan_scored',
          status: 'Processed',
        },
      });
      const loan = matching.filter((row) => {
        const payload = row.payload as { value?: Record<string, unknown> };
        return (
          payload.value?.['business'] === event.subject &&
          scoreValue(payload.value?.['score_after']) === scoreValue(event.value['score_after'])
        );
      });
      if (loan.length > 1) throw new Error('SCORE_CORRELATION_AMBIGUOUS');
      await tx.chainScoreEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          network: event.network,
          contractId: event.contractId,
          business: event.subject,
          loanId: loan[0] ? (loan[0].payload as { subject: string }).subject : null,
          escrowContract: loan[0]
            ? requiredText(
                (loan[0].payload as { value: Record<string, unknown> }).value['escrow'],
                'ESCROW',
              )
            : null,
          scoreBefore: scoreValue(event.value['score_before']),
          scoreAfter: scoreValue(event.value['score_after']),
          ledger: event.ledger,
          txHash: event.txHash,
        },
        update: {},
      });
    }
    if (event.topic === 'loan_scored') {
      const candidates = await tx.chainScoreEvent.findMany({
        where: {
          network: event.network,
          contractId: event.contractId,
          txHash: event.txHash,
          business: requiredText(event.value['business'], 'BUSINESS'),
          scoreAfter: scoreValue(event.value['score_after']),
        },
      });
      if (candidates.length > 1) throw new Error('SCORE_CORRELATION_AMBIGUOUS');
      if (candidates.length === 0) return; // scored may arrive later; it looks up this archived event.
      await tx.chainScoreEvent.updateMany({
        where: {
          id: candidates[0]!.id,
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
