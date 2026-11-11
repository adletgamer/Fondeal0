import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  session: null as null | {
    privyUserId: string;
    stellarAddress: string;
    role: 'Business' | 'Investor';
  },
  findFirst: vi.fn(),
  auditCreate: vi.fn(),
}));

vi.mock('@/lib/auth/session', () => ({ getSession: async () => state.session }));
vi.mock('@fondealo/database', () => ({
  prisma: {
    kybSubmission: { findFirst: state.findFirst },
    verificationAuditEvent: { create: state.auditCreate },
  },
}));
const { startRepresentativeKyc } = await import('./representative-kyc');

const ENV = {
  DIDIT_API_KEY: 'k',
  DIDIT_KYC_WORKFLOW_ID: '00000000-0000-4000-8000-000000000001',
  DIDIT_WEBHOOK_SECRET: 's',
};
const SESSION = {
  session_id: '11111111-1111-4111-8111-111111111111',
  url: 'https://verify.didit.me/session/abc',
  status: 'Not Started',
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  state.session = { privyUserId: 'privy-1', stellarAddress: 'GOWNER', role: 'Business' };
  state.findFirst.mockResolvedValue({ id: 'sub-1', businessId: 'biz-1' });
  state.auditCreate.mockResolvedValue({});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('startRepresentativeKyc', () => {
  it('opens a Didit session for the caller’s open application and records it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(SESSION), { status: 201 })),
    );
    expect(await startRepresentativeKyc()).toEqual({ ok: true, url: SESSION.url });
    expect(state.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { business: { stellarAddress: 'GOWNER' }, status: 'Processing' },
      }),
    );
    expect(state.auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kybSubmissionId: 'sub-1',
        action: 'ProviderSessionStarted',
        metadata: { provider: 'didit', sessionId: SESSION.session_id },
      }),
    });
  });

  it('fails closed without configuration, a business session or an open application', async () => {
    vi.stubEnv('DIDIT_WEBHOOK_SECRET', '');
    expect(await startRepresentativeKyc()).toMatchObject({ ok: false });
    vi.stubEnv('DIDIT_WEBHOOK_SECRET', 's');
    state.session = { privyUserId: 'i', stellarAddress: 'GINV', role: 'Investor' };
    expect(await startRepresentativeKyc()).toMatchObject({ ok: false });
    state.session = { privyUserId: 'privy-1', stellarAddress: 'GOWNER', role: 'Business' };
    state.findFirst.mockResolvedValue(null);
    expect(await startRepresentativeKyc()).toMatchObject({ ok: false });
    expect(state.auditCreate).not.toHaveBeenCalled();
  });

  it('records a provider outage and returns no verification link', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 502 })),
    );
    const result = await startRepresentativeKyc();
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('no respondió') });
    expect(state.auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'ProviderSessionFailed',
        metadata: { provider: 'didit', code: 'PROVIDER_ERROR', retryable: true },
      }),
    });
  });
});
