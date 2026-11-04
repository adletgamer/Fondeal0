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
    updateMany: vi.fn(async () => ({ count: 1 })),
    findUniqueOrThrow: vi.fn(async () => checkpoint),
  };
  const projectionDelete = vi.fn();
  return {
    events,
    chainEvent,
    chainCheckpoint,
    projectionDelete,
    prisma: {
      chainEvent,
      chainCheckpoint,
      chainCashFlow: { deleteMany: vi.fn() },
      chainPosition: { deleteMany: vi.fn() },
      chainOpportunity: { deleteMany: vi.fn() },
      chainCredential: { deleteMany: vi.fn() },
      chainPassport: { deleteMany: vi.fn() },
      chainScoreEvent: { deleteMany: vi.fn() },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          chainEvent,
          chainCheckpoint,
          chainCashFlow: { deleteMany: projectionDelete },
          chainPosition: { deleteMany: projectionDelete },
          chainOpportunity: { deleteMany: projectionDelete },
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
    expect(state.chainCheckpoint.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ nextLedger: 5549001n }),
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
