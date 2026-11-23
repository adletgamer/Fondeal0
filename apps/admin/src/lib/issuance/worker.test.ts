import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PassportIssuance } from '@fondealo/database';
import { PassportSimulationRejectedError } from '@fondealo/sdk/passport';

const state = vi.hoisted(() => ({
  business: vi.fn(),
  eligibility: vi.fn(),
  transition: vi.fn(),
  defer: vi.fn(),
  projection: vi.fn(),
  update: vi.fn(),
  event: vi.fn(),
}));
vi.mock('@fondealo/database', () => ({
  prisma: {
    business: { findUnique: state.business },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        passportIssuance: { updateMany: state.update },
        passportProjection: { upsert: state.projection },
        passportIssuanceEvent: { create: state.event },
      }),
  },
}));
vi.mock('./outbox', () => ({
  currentEligibility: state.eligibility,
  transition: state.transition,
  defer: state.defer,
}));
vi.mock('@fondealo/sdk/stellar-tx', () => ({ transactionHashHex: vi.fn() }));
const { processIssuance } = await import('./worker');

const valid = {
  ok: true,
  submissionHash: '0x' + 'a'.repeat(64),
  credentialHash: '0x' + 'b'.repeat(64),
  expiresAt: 1_800_000_000,
};
const passport = {
  status: 'Active',
  kybStatus: 'Accepted',
  score: 500,
  riskBand: 'C',
  loansTotal: 0,
  loansRepaid: 0,
  onTimeStreak: 0,
  issuedAt: 1_700_000_000,
  updatedAt: 1_700_000_000,
};
function row(status: PassportIssuance['status']): PassportIssuance {
  return {
    id: 'issuance-1',
    businessId: 'business-1',
    kybDecisionId: 'decision-1',
    underwritingDecisionId: 'risk-1',
    status,
    contractId: 'CVALID',
    networkPassphrase: 'testnet',
    transactionHash: 'hash',
    signedXdr: 'signed',
    leaseOwner: 'worker-1',
    leaseUntil: new Date(Date.now() + 300_000),
    retryCount: 0,
  } as PassportIssuance;
}
const chain = {
  config: { contractId: 'CVALID', networkPassphrase: 'testnet', issuerAddress: 'GISSUER' },
  passport: { exists: vi.fn(), prepareIssue: vi.fn() },
  assertIssuer: vi.fn(),
  transactionStatus: vi.fn(),
  verifiedState: vi.fn(),
  submit: vi.fn(),
};
const signer = { signHash: vi.fn() };
const deps = { chain, signer } as unknown as Parameters<typeof processIssuance>[1];

beforeEach(() => {
  vi.resetAllMocks();
  state.business.mockResolvedValue({ stellarAddress: 'GBUSINESS' });
  state.eligibility.mockResolvedValue(valid);
  state.update.mockResolvedValue({ count: 1 });
  chain.verifiedState.mockResolvedValue(null);
});

describe('issuance recovery and reconciliation', () => {
  it('never projects a passport merely because a transaction was submitted', async () => {
    chain.transactionStatus.mockResolvedValue('NOT_FOUND');
    chain.submit.mockRejectedValue(new Error('RPC timeout'));
    await processIssuance(row('Submitted'), deps);
    expect(chain.submit).toHaveBeenCalledWith('signed', 'hash');
    expect(state.defer).toHaveBeenCalledWith(
      expect.anything(),
      'RPC_NOT_YET_CONFIRMED',
      expect.any(Number),
    );
    expect(state.projection).not.toHaveBeenCalled();
    expect(signer.signHash).not.toHaveBeenCalled();
  });
  it('treats a lost response as confirmed when the chain contains matching state', async () => {
    chain.transactionStatus.mockResolvedValue('NOT_FOUND');
    chain.verifiedState.mockResolvedValue(passport);
    await processIssuance(row('Submitted'), deps);
    expect(state.transition).toHaveBeenCalledWith(
      expect.anything(),
      'Confirmed',
      'ONCHAIN_STATE_RECOVERED',
    );
    expect(chain.submit).not.toHaveBeenCalled();
  });
  it('requires a chain read before writing the Passport projection', async () => {
    await processIssuance(row('Confirmed'), deps);
    expect(state.defer).toHaveBeenCalledWith(expect.anything(), 'CHAIN_READ_NOT_RECONCILED');
    expect(state.projection).not.toHaveBeenCalled();
    chain.verifiedState.mockResolvedValue(passport);
    await processIssuance(row('Confirmed'), deps);
    expect(state.projection).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ kybStatus: 'Accepted' }) }),
    );
    expect(state.event).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ toStatus: 'Reconciled' }) }),
    );
  });
  it('refuses to sign after an approval expires', async () => {
    state.eligibility.mockResolvedValue({
      ok: false,
      code: 'UNDERWRITING_EXPIRED_OR_UNATTRIBUTED',
    });
    await processIssuance(row('ReadyToSign'), deps);
    expect(state.transition).toHaveBeenCalledWith(
      expect.anything(),
      'ManualReview',
      'UNDERWRITING_EXPIRED_OR_UNATTRIBUTED',
    );
    expect(chain.passport.prepareIssue).not.toHaveBeenCalled();
    expect(signer.signHash).not.toHaveBeenCalled();
  });
  it('records a definite simulation rejection without signing or submission', async () => {
    chain.passport.exists.mockResolvedValue(false);
    chain.passport.prepareIssue.mockRejectedValue(new PassportSimulationRejectedError());
    await processIssuance(row('ReadyToSign'), deps);
    expect(state.transition).toHaveBeenCalledWith(
      expect.anything(),
      'Failed',
      'SIMULATION_REJECTED',
    );
    expect(signer.signHash).not.toHaveBeenCalled();
    expect(chain.submit).not.toHaveBeenCalled();
  });
});
