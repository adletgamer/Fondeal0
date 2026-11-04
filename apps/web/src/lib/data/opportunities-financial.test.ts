import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  alerts: vi.fn(),
  rows: vi.fn(),
  count: vi.fn(),
  checkpoint: vi.fn(),
  direct: vi.fn(),
  cash: vi.fn(),
}));
vi.mock('@fondealo/database', () => ({
  prisma: {
    chainCheckpoint: { findUnique: state.checkpoint },
    chainOpportunity: { findMany: state.rows, count: state.count },
    chainMismatchAlert: { count: state.alerts },
    chainCashFlow: { findMany: state.cash },
    business: { findMany: vi.fn(async () => []) },
    opportunity: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock('@fondealo/sdk/escrow', () => ({
  EscrowClient: class {
    getOpportunity = state.direct;
  },
}));
const { getMarketOpportunities, getTransactionHistory } = await import('./opportunities');

const row = {
  id: 'testnet|escrow|1',
  network: 'testnet',
  contractId: 'CESCROW',
  opportunityId: '1',
  business: 'GBUSINESS',
  principalStroops: '1000',
  collateralStroops: '500',
  fundedStroops: '200',
  repaidStroops: '0',
  aprBps: 1000,
  termDays: 30,
  status: 'Open',
  dueAt: 0n,
  lastLedger: 10n,
};
const chain = {
  business: 'GBUSINESS',
  principal: '1000',
  collateralAmount: '500',
  funded: '200',
  repaid: '0',
  aprBps: 1000,
  termDays: 30,
  status: 'Open',
  dueAt: 0,
};
beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID = 'CESCROW';
  process.env.NEXT_PUBLIC_STELLAR_NETWORK = 'testnet';
  state.checkpoint.mockResolvedValue({ updatedAt: new Date() });
  state.rows.mockResolvedValue([row]);
  state.count.mockResolvedValue(1);
  state.alerts.mockResolvedValue(0);
  state.direct.mockResolvedValue(chain);
});

describe('financial provenance', () => {
  it('blocks an open mismatch even if a direct read is available', async () => {
    state.alerts.mockResolvedValue(1);
    expect((await getMarketOpportunities()).source).toBe('unavailable');
    expect(state.direct).not.toHaveBeenCalled();
  });
  it('blocks a stale projection and filters before pagination', async () => {
    state.direct.mockResolvedValue({ ...chain, funded: '300' });
    expect((await getMarketOpportunities()).source).toBe('unavailable');
    expect(state.rows).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: { in: ['Open', 'Funded', 'Active'] } }),
        take: 20,
      }),
    );
  });
  it('returns a bounded verified page', async () => {
    const result = await getMarketOpportunities(0);
    expect(result.source).toBe('indexed');
    expect(result.opportunities).toHaveLength(1);
    expect(result.hasMore).toBe(false);
  });
  it('distinguishes a failed history query from an empty history', async () => {
    state.cash.mockRejectedValue(new Error('DB_DOWN'));
    expect(await getTransactionHistory('1')).toBeNull();
    state.cash.mockResolvedValue([]);
    expect(await getTransactionHistory('1')).toEqual([]);
  });
  it('does not present a stale history projection as empty', async () => {
    state.checkpoint.mockResolvedValue({ updatedAt: new Date(Date.now() - 10 * 60_000) });
    expect(await getTransactionHistory('1')).toBeNull();
    expect(state.cash).not.toHaveBeenCalled();
  });
});
