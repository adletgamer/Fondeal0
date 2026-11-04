import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Contract, xdr, type rpc } from '@stellar/stellar-sdk';

const state = vi.hoisted(() => {
  const events = new Map<string, Record<string, unknown>>();
  let checkpoint: Record<string, unknown> | null = null;
  const chainEvent = {
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => events.get(where.id) ?? null),
    upsert: vi.fn(
      async ({
        where,
        create,
        update,
      }: {
        where: { id: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const row = events.get(where.id) ?? create;
        events.set(where.id, { ...row, ...(events.has(where.id) ? update : {}) });
      },
    ),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: { status: string } }) => {
      events.set(where.id, { ...events.get(where.id), status: data.status });
    }),
    count: vi.fn(async () => 0),
    findMany: vi.fn(async () => [...events.values()]),
  };
  const chainCheckpoint = {
    upsert: vi.fn(async ({ create, update }: { create: object; update: object }) => {
      checkpoint = { ...(checkpoint ?? create), ...(checkpoint ? update : {}) };
    }),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        if (!checkpoint) return { count: 0 };
        if (typeof where.auditOffset === 'number' && checkpoint.auditOffset !== where.auditOffset)
          return { count: 0 };
        if (where.leaseOwner && checkpoint.leaseOwner !== where.leaseOwner) return { count: 0 };
        if (where.leaseUntil && (checkpoint.leaseUntil as Date)?.getTime() <= Date.now())
          return { count: 0 };
        checkpoint = { ...checkpoint, ...data };
        return { count: 1 };
      },
    ),
    findUniqueOrThrow: vi.fn(async () => checkpoint),
  };
  const projectionDelete = vi.fn();
  const auditRows = Array.from({ length: 12 }, (_, n) => ({
    id: `loan-${n}`,
    network: 'testnet',
    contractId: 'escrow',
    opportunityId: String(n),
    principalStroops: '100',
    collateralStroops: '50',
    fundedStroops: '0',
    repaidStroops: '0',
    status: 'Open',
  }));
  const auditRead = vi.fn();
  const chainOpportunity = {
    deleteMany: vi.fn(),
    count: vi.fn(async () => auditRows.length),
    findMany: vi.fn(async ({ skip = 0, take = 20 }: { skip?: number; take?: number }) =>
      auditRows.slice(skip, skip + take),
    ),
  };
  return {
    events,
    chainEvent,
    chainCheckpoint,
    projectionDelete,
    auditRead,
    prisma: {
      chainEvent,
      chainCheckpoint,
      chainCashFlow: { deleteMany: vi.fn() },
      chainPosition: { deleteMany: vi.fn() },
      chainOpportunity,
      chainMismatchAlert: { upsert: vi.fn(), updateMany: vi.fn() },
      chainCredential: { deleteMany: vi.fn() },
      chainPassport: { deleteMany: vi.fn() },
      chainScoreEvent: { deleteMany: vi.fn() },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          chainEvent,
          chainCheckpoint,
          chainCashFlow: { deleteMany: projectionDelete },
          chainPosition: { deleteMany: projectionDelete },
          chainOpportunity: { ...chainOpportunity, deleteMany: projectionDelete },
          chainCredential: { deleteMany: projectionDelete },
          chainPassport: { deleteMany: projectionDelete },
          chainScoreEvent: { deleteMany: projectionDelete },
        }),
      ),
    },
    reset: () => {
      events.clear();
      checkpoint = null;
    },
    transferLease: () => {
      checkpoint = {
        ...checkpoint,
        leaseOwner: 'worker-b',
        leaseUntil: new Date(Date.now() + 90_000),
        nextLedger: 5549001n,
      };
    },
    checkpoint: () => checkpoint,
  };
});

vi.mock('@fondealo/database', () => ({ prisma: state.prisma }));
const { StellarIndexer, HistoryGapError } = await import('./ingest');

const escrow = 'CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O';
const config = {
  network: 'testnet',
  networkPassphrase: 'Test SDF Network ; September 2015',
  rpcUrl: 'https://example.invalid',
  startLedger: 5548000,
  contracts: {
    passport: 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE',
    score: 'CCVN4NAELHU7UTOEEANZ4XFOLLDIH5W3ZELNEN22DXY2X3OOCO44TM7R',
    escrow,
  },
};
const event: rpc.Api.EventResponse = {
  id: '0023833318986350591-0000000001',
  type: 'contract',
  ledger: 5548900,
  ledgerClosedAt: '2026-11-04T04:40:00Z',
  transactionIndex: 0,
  operationIndex: 0,
  inSuccessfulContractCall: true,
  txHash: 'a'.repeat(64),
  contractId: new Contract(escrow),
  topic: [xdr.ScVal.scvSymbol('pause_changed')],
  value: xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol('paused'),
      val: xdr.ScVal.scvBool(true),
    }),
  ]),
};

beforeEach(() => {
  vi.clearAllMocks();
  state.reset();
});

describe('indexer checkpoints and duplicate events', () => {
  it('commits one event once, then safely replays the same page', async () => {
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'server', {
      getHealth: async () => ({ oldestLedger: 5547000, latestLedger: 5549000 }),
      getEvents: async () => ({
        events: [event],
        cursor: event.id,
        oldestLedger: 5547000,
        latestLedger: 5549000,
      }),
    });
    await indexer.ingestContract('escrow');
    await indexer.ingestContract('escrow');
    expect(state.events.size).toBe(1);
    expect(state.chainEvent.update).toHaveBeenCalledTimes(1);
    expect(state.chainCheckpoint.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ leaseOwner: expect.any(String) }),
        data: expect.objectContaining({ nextLedger: 5549001n }),
      }),
    );
  });

  it('stops on a retention gap before claiming a false projection', async () => {
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'server', {
      getHealth: async () => ({ oldestLedger: 5548500, latestLedger: 5549000 }),
    });
    await expect(indexer.ingestContract('escrow')).rejects.toBeInstanceOf(HistoryGapError);
    expect(state.chainEvent.upsert).not.toHaveBeenCalled();
  });

  it('rejects an expired worker after another worker claims the checkpoint', async () => {
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'server', {
      getHealth: async () => ({ oldestLedger: 5547000, latestLedger: 5549000 }),
      getEvents: async () => {
        state.transferLease();
        return { events: [event], cursor: event.id, oldestLedger: 5547000, latestLedger: 5549000 };
      },
    });
    await expect(indexer.ingestContract('escrow')).rejects.toThrow('INDEXER_LEASE_LOST');
    expect(state.events.size).toBe(0);
    expect(state.checkpoint()?.leaseOwner).toBe('worker-b');
    expect(state.checkpoint()?.nextLedger).toBe(5549001n);
  });

  it('archives a malformed or unknown event before stopping the checkpoint', async () => {
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'server', {
      getHealth: async () => ({ oldestLedger: 5547000, latestLedger: 5549000 }),
      getEvents: async () => ({
        events: [{ ...event, topic: [xdr.ScVal.scvSymbol('unexpected_event')] }],
        cursor: event.id,
        oldestLedger: 5547000,
        latestLedger: 5549000,
      }),
    });
    await expect(indexer.ingestContract('escrow')).rejects.toThrow('EVENT_TOPIC_UNKNOWN');
    expect([...state.events.values()][0]).toMatchObject({
      status: 'DeadLetter',
      errorCode: 'EVENT_TOPIC_UNKNOWN',
    });
    expect(state.checkpoint()?.nextLedger).toBe(BigInt(config.startLedger));
  });

  it('rotates a bounded audit window across more than the five newest loans', async () => {
    await state.chainCheckpoint.upsert({ create: { auditOffset: 0 }, update: {} });
    state.auditRead.mockResolvedValue({
      principal: '100',
      collateralAmount: '50',
      funded: '0',
      repaid: '0',
      status: 'Open',
    });
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'escrow', { getOpportunity: state.auditRead });
    await indexer.auditRecent(5);
    await indexer.auditRecent(5);
    await indexer.auditRecent(5);
    expect(state.auditRead.mock.calls.map((call) => call[0])).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
      '0',
      '1',
      '2',
    ]);
  });

  it('rebuilds from the durable archive without deleting raw events', async () => {
    const indexer = new StellarIndexer(config);
    Reflect.set(indexer, 'server', {
      getHealth: async () => ({ oldestLedger: 5547000, latestLedger: 5549000 }),
      getEvents: async () => ({
        events: [event],
        cursor: event.id,
        oldestLedger: 5547000,
        latestLedger: 5549000,
      }),
    });
    await indexer.ingestContract('escrow');
    expect(await indexer.rebuildFromArchive()).toBe(1);
    expect(state.events.size).toBe(1);
    expect(state.projectionDelete).toHaveBeenCalledTimes(6);
    expect(state.projectionDelete).toHaveBeenCalledWith({
      where: {
        network: 'testnet',
        contractId: { in: Object.values(config.contracts) },
      },
    });
  });
});
