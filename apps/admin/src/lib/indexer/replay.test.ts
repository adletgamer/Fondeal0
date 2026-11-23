import { describe, expect, it, vi } from 'vitest';
import { StellarIndexer, type IndexerConfig } from './ingest';
import type { DecodedEvent } from './events';

const config: IndexerConfig = {
  network: 'testnet',
  networkPassphrase: 'Test SDF Network ; September 2015',
  rpcUrl: 'https://example.invalid',
  startLedger: 1,
  contracts: {
    escrow: 'CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O',
    passport: 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE',
    score: 'CCVN4NAELHU7UTOEEANZ4XFOLLDIH5W3ZELNEN22DXY2X3OOCO44TM7R',
  },
};
const snapshot = {
  opportunity: {
    business: 'GBUSINESS',
    principal: '1000',
    collateralAmount: '1500',
    funded: '1000',
    repaid: '200',
    aprBps: 1000,
    termDays: 30,
    status: 'Defaulted',
    dueAt: 5000,
  },
};
function event(topic: string, ledger: number, value: Record<string, unknown>): DecodedEvent {
  return {
    id: `event-${ledger}`,
    network: 'testnet',
    contractId: config.contracts.escrow,
    txHash: `${ledger}`.padStart(64, '0'),
    position: `${ledger}`,
    ledger: BigInt(ledger),
    topic,
    subject: '1',
    value,
  };
}
function fixture() {
  const opportunities = new Map<string, Record<string, unknown>>();
  const positions = new Map<string, Record<string, unknown>>();
  const cash = new Map<string, Record<string, unknown>>();
  const table = (map: Map<string, Record<string, unknown>>) => ({
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => map.get(where.id) ?? null),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      map.set(data.id as string, { ...data });
    }),
    update: vi.fn(
      async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        map.set(where.id, { ...map.get(where.id), ...data });
      },
    ),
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
        map.set(where.id, {
          ...(map.get(where.id) ?? create),
          ...(map.has(where.id) ? update : {}),
        });
      },
    ),
  });
  return {
    opportunities,
    positions,
    cash,
    tx: {
      chainOpportunity: table(opportunities),
      chainPosition: table(positions),
      chainCashFlow: table(cash),
    },
  };
}

describe('escrow replay from immutable events', () => {
  const sequence = [
    event('created', 1, {
      business: 'GBUSINESS',
      principal: '1000',
      collateral_amount: '1500',
      apr_bps: 1000,
      term_days: 30,
    }),
    event('funded', 2, { investor: 'GINVESTOR', amount: '400' }),
    event('funded', 3, { investor: 'GINVESTOR', amount: '600' }),
    event('released', 4, { business: 'GBUSINESS', principal: '1000', due_at: 5000 }),
    event('repaid', 5, { amount: '200', final_payment: false }),
  ];
  async function apply(f: ReturnType<typeof fixture>, events: DecodedEvent[]) {
    const indexer = new StellarIndexer(config);
    const project = Reflect.get(indexer, 'projectEscrow').bind(indexer);
    for (const item of events) await project(f.tx, item, snapshot, true);
  }

  it('rebuilds funding and partial repayment without attributing the latest snapshot to old ledgers', async () => {
    const f = fixture();
    await apply(f, sequence);
    const loan = [...f.opportunities.values()][0]!;
    expect(loan).toMatchObject({
      fundedStroops: '1000',
      repaidStroops: '200',
      status: 'Active',
      lastLedger: 5n,
      lastTxHash: sequence[4]!.txHash,
    });
    expect([...f.positions.values()][0]).toMatchObject({
      contributedStroops: '1000',
      lastLedger: 3n,
    });
    expect(f.cash.size).toBe(5);
    const rebuilt = fixture();
    await apply(rebuilt, sequence);
    expect([...rebuilt.opportunities.values()]).toEqual([...f.opportunities.values()]);
    expect([...rebuilt.positions.values()]).toEqual([...f.positions.values()]);
  });

  it('preserves distinct final repayment and default outcomes', async () => {
    const repaid = fixture();
    await apply(repaid, [...sequence, event('repaid', 6, { amount: '900', final_payment: true })]);
    expect([...repaid.opportunities.values()][0]).toMatchObject({
      status: 'Repaid',
      repaidStroops: '1100',
    });
    const defaulted = fixture();
    await apply(defaulted, [
      ...sequence,
      event('defaulted', 6, { business: 'GBUSINESS', recovered: '100' }),
    ]);
    expect([...defaulted.opportunities.values()][0]).toMatchObject({
      status: 'Defaulted',
      repaidStroops: '200',
    });
  });

  it('fails closed on missing or out-of-order historical transitions', async () => {
    await expect(apply(fixture(), [sequence[1]!])).rejects.toThrow('ESCROW_CREATED_EVENT_MISSING');
    await expect(apply(fixture(), [sequence[0]!, sequence[3]!])).rejects.toThrow(
      'ESCROW_RELEASE_ORDER_INVALID',
    );
  });
});

describe('score and loan correlation', () => {
  const scored: DecodedEvent = {
    ...event('scored', 10, { score_before: 600, score_after: 610 }),
    contractId: config.contracts.score,
    subject: 'GBUSINESS',
  };
  const loanScored: DecodedEvent = {
    ...event('loan_scored', 11, {
      business: 'GBUSINESS',
      escrow: config.contracts.escrow,
      score_after: 610,
    }),
    contractId: config.contracts.score,
    txHash: scored.txHash,
    subject: '1',
  };
  async function correlate(order: DecodedEvent[]) {
    const rows = new Map<string, Record<string, unknown>>();
    const archive: Array<Record<string, unknown>> = [];
    const tx = {
      chainEvent: { findMany: async () => archive.filter((row) => row.topic === 'loan_scored') },
      chainScoreEvent: {
        findMany: async () =>
          [...rows.values()].filter(
            (row) =>
              row.txHash === scored.txHash &&
              row.business === 'GBUSINESS' &&
              row.scoreAfter === 610,
          ),
        upsert: async ({
          where,
          create,
        }: {
          where: { id: string };
          create: Record<string, unknown>;
        }) => {
          if (!rows.has(where.id)) rows.set(where.id, create);
        },
        updateMany: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = rows.get(where.id);
          if (row) rows.set(where.id, { ...row, ...data });
        },
      },
    };
    const indexer = new StellarIndexer(config);
    const project = Reflect.get(indexer, 'projectScore').bind(indexer);
    for (const item of order) {
      await project(tx, item);
      archive.push({
        topic: item.topic,
        payload: { subject: item.subject, value: item.value },
        txHash: item.txHash,
      });
    }
    return [...rows.values()][0];
  }
  it('links scored and loan_scored in both delivery orders', async () => {
    expect(await correlate([scored, loanScored])).toMatchObject({
      loanId: '1',
      escrowContract: config.contracts.escrow,
    });
    expect(await correlate([loanScored, scored])).toMatchObject({
      loanId: '1',
      escrowContract: config.contracts.escrow,
    });
  });
});

describe('credential observations', () => {
  it('decodes numeric Soroban status and marks an expired credential honestly', async () => {
    const credential = vi.fn(async () => undefined);
    const indexer = new StellarIndexer(config);
    const project = Reflect.get(indexer, 'projectPassport').bind(indexer);
    await project(
      { chainPassport: { upsert: vi.fn() }, chainCredential: { upsert: credential } },
      {
        ...event('credential_added', 12, { kind: 'KYB' }),
        contractId: config.contracts.passport,
        subject: 'GBUSINESS',
      },
      {
        passport: {
          passportId: 1,
          kybStatus: 'Accepted',
          status: 'Active',
          score: 600,
          riskBand: 'C',
          loansTotal: 0,
          loansRepaid: 0,
          onTimeStreak: 0,
          dataHash: 'abc',
        },
        credential: { status: 0, expires_at: Math.floor(Date.now() / 1000) - 1 },
        observedAt: new Date(),
      },
    );
    expect(credential).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ status: 'Expired' }) }),
    );
  });
});
