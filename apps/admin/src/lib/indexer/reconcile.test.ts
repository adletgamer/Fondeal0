import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  owner: 'worker-a',
  leaseUntil: new Date(Date.now() + 90_000),
  row: { status: 'Pending' } as Record<string, unknown>,
  staleClaim: false,
}));
vi.mock('@fondealo/database', () => ({
  prisma: {
    reputationReconciliation: {
      findMany: vi.fn(async () => {
        const selected = { ...state.row };
        if (state.staleClaim)
          state.row = { ...state.row, status: 'ManualReview', updatedAt: new Date() };
        return [selected];
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: {
            leaseOwner?: string;
            leaseUntil?: { gt: Date };
            status?: string;
            updatedAt?: Date;
          };
          data: Record<string, unknown>;
        }) => {
          if (
            where.leaseOwner &&
            (where.leaseOwner !== state.owner ||
              (where.leaseUntil && state.leaseUntil <= where.leaseUntil.gt))
          )
            return { count: 0 };
          if (where.status && where.status !== state.row.status) return { count: 0 };
          if (
            where.updatedAt &&
            (where.updatedAt as Date).getTime() !== (state.row.updatedAt as Date).getTime()
          )
            return { count: 0 };
          state.row = { ...state.row, ...data };
          if (typeof data.leaseOwner === 'string') state.owner = data.leaseOwner;
          if (data.leaseUntil instanceof Date) state.leaseUntil = data.leaseUntil;
          return { count: 1 };
        },
      ),
    },
  },
}));
const { ReputationWorker } = await import('./reconcile');
const worker = new ReputationWorker(
  {
    network: 'testnet',
    networkPassphrase: 'Test SDF Network ; September 2015',
    rpcUrl: 'https://example.invalid',
    escrowContractId: 'CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O',
    scoreContractId: 'CCVN4NAELHU7UTOEEANZ4XFOLLDIH5W3ZELNEN22DXY2X3OOCO44TM7R',
    passportContractId: 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE',
    keeperAddress: 'GKEEPER',
  },
  { signHash: vi.fn() } as never,
);

beforeEach(() => {
  state.owner = 'worker-a';
  state.leaseUntil = new Date(Date.now() + 90_000);
  state.row = { status: 'Pending' };
  state.staleClaim = false;
});

describe('reconciliation lease fencing', () => {
  it('rejects a stale worker after ownership passes to another worker', async () => {
    const write = Reflect.get(worker, 'write').bind(worker);
    state.owner = 'worker-b';
    await expect(write('loan-1', 'worker-a', { status: 'Reconciled' })).rejects.toThrow(
      'RECONCILIATION_LEASE_LOST',
    );
    expect(state.row.status).toBe('Pending');
  });
  it('rejects an expired lease even without an owner change', async () => {
    const write = Reflect.get(worker, 'write').bind(worker);
    state.leaseUntil = new Date(Date.now() - 1);
    await expect(write('loan-1', 'worker-a', { status: 'ManualReview' })).rejects.toThrow(
      'RECONCILIATION_LEASE_LOST',
    );
    expect(state.row.status).toBe('Pending');
  });
});

describe('reputation recovery from uncertain RPC outcomes', () => {
  const base = {
    id: 'loan-1',
    loanId: '1',
    business: 'GBUSINESS',
    outcome: 'Repaid',
    attempts: 0,
    updatedAt: new Date(0),
    retryTx: 'a'.repeat(64),
    signedXdr: 'signed',
    status: 'Retrying',
  };
  function setup(reported: boolean, getTransaction: () => Promise<unknown>, retryAbi = true) {
    state.row = { ...base };
    state.owner = 'worker-a';
    state.leaseUntil = new Date(Date.now() - 1);
    Reflect.set(worker, 'escrow', {
      getKeeper: async () => 'GKEEPER',
      getReputation: async () => ({
        business: 'GBUSINESS',
        settled_at: 1,
        defaulted: false,
        reported,
      }),
    });
    Reflect.set(worker, 'score', { wasLoanReported: async () => reported });
    Reflect.set(worker, 'passport', { get: async () => ({ status: 'Active' }) });
    Reflect.set(worker, 'server', {
      getContractMethods: async () =>
        retryAbi
          ? [
              { name: 'retry_reputation' },
              { name: 'get_reputation' },
              { name: 'was_loan_reported' },
            ]
          : [],
      getTransaction,
    });
  }
  it('retains a retry job after RPC timeout, then reconciles after a worker restart and delayed confirmation', async () => {
    setup(false, async () => {
      throw new Error('RPC_TIMEOUT');
    });
    expect(await worker.runOnce()).toBe(1);
    expect(state.row).toMatchObject({ status: 'Retrying', lastErrorCode: 'RPC_TIMEOUT' });
    setup(true, async () => ({ status: 'SUCCESS' }));
    expect(await worker.runOnce()).toBe(1);
    expect(state.row).toMatchObject({ status: 'Reconciled', lastErrorCode: null });
  });
  it('sends a v2 contract without retry ABI to manual review', async () => {
    setup(false, async () => ({ status: 'NOT_FOUND' }), false);
    expect(await worker.runOnce()).toBe(1);
    expect(state.row).toMatchObject({
      status: 'ManualReview',
      lastErrorCode: 'ESCROW_ABI_NOT_RETRYABLE',
    });
  });
  it('reconciles a confirmed transaction after its original RPC response was lost', async () => {
    setup(false, async () => ({ status: 'SUCCESS' }));
    const reads = vi
      .fn()
      .mockResolvedValueOnce({
        business: 'GBUSINESS',
        settled_at: 1,
        defaulted: false,
        reported: false,
      })
      .mockResolvedValueOnce({
        business: 'GBUSINESS',
        settled_at: 1,
        defaulted: false,
        reported: true,
      });
    Reflect.set(worker, 'escrow', { getKeeper: async () => 'GKEEPER', getReputation: reads });
    Reflect.set(worker, 'score', {
      wasLoanReported: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    expect(await worker.runOnce()).toBe(1);
    expect(state.row.status).toBe('Reconciled');
    expect(reads).toHaveBeenCalledTimes(2);
  });
  it('sends score and escrow disagreement to manual review without signing', async () => {
    setup(true, async () => ({ status: 'SUCCESS' }));
    Reflect.set(worker, 'score', { wasLoanReported: async () => false });
    expect(await worker.runOnce()).toBe(1);
    expect(state.row).toMatchObject({
      status: 'ManualReview',
      lastErrorCode: 'SCORE_ESCROW_MISMATCH',
    });
  });
  it('keeps a frozen Passport pending until reactivation', async () => {
    setup(false, async () => ({ status: 'NOT_FOUND' }));
    Reflect.set(worker, 'passport', { get: async () => ({ status: 'Frozen' }) });
    expect(await worker.runOnce()).toBe(1);
    expect(state.row).toMatchObject({
      status: 'ReconciliationRequired',
      lastErrorCode: 'PASSPORT_FROZEN',
    });
  });
  it('cannot reclaim a stale Pending row after another worker moved it to ManualReview', async () => {
    setup(false, async () => ({ status: 'NOT_FOUND' }));
    state.staleClaim = true;
    expect(await worker.runOnce()).toBe(0);
    expect(state.row.status).toBe('ManualReview');
  });
});
