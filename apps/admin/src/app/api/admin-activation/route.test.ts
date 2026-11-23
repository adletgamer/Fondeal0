import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateInvitation } from '@/lib/auth/invitations';
import * as rateLimitModule from '@/lib/auth/security-rate-limit';
import { activationRateKey } from '@/lib/auth/activation-rate-key';
import { POST } from './route';

vi.mock('@/lib/auth/invitations', () => ({ activateInvitation: vi.fn() }));
vi.mock('@/lib/auth/security-rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof rateLimitModule>();
  return { ...actual, consumeAdminRateLimit: vi.fn() };
});

const request = (origin = 'http://localhost:3001', headers: Record<string, string> = {}) =>
  new Request('http://localhost:3001/api/admin-activation', {
    method: 'POST',
    headers: { origin, ...headers },
    body: JSON.stringify({ token: 'A'.repeat(64), password: 'synthetic-password-2026' }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('ADMIN_AUTH_URL', 'http://localhost:3001');
  vi.stubEnv('ADMIN_AUTH_SECRET', 'synthetic-admin-auth-secret-32-characters');
  vi.stubEnv('VERCEL', undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe('activation limits', () => {
  it('rejects a foreign origin before consuming the rate limit', async () => {
    expect((await POST(request('https://attacker.example'))).status).toBe(403);
    expect(rateLimitModule.consumeAdminRateLimit).not.toHaveBeenCalled();
  });

  it('returns 429 before token use when the shared counter is exhausted', async () => {
    vi.mocked(rateLimitModule.consumeAdminRateLimit).mockRejectedValueOnce(
      new rateLimitModule.AdminRateLimitExceeded(),
    );
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(activateInvitation).not.toHaveBeenCalled();
  });

  it('checks global and client counters before activation', async () => {
    vi.mocked(activateInvitation).mockResolvedValue(true);
    expect((await POST(request())).status).toBe(200);
    expect(rateLimitModule.consumeAdminRateLimit).toHaveBeenNthCalledWith(
      1,
      'fdo:activation:global',
      100,
      60000,
    );
    expect(rateLimitModule.consumeAdminRateLimit).toHaveBeenNthCalledWith(
      2,
      'fdo:activation:local',
      5,
      60000,
    );
  });

  it('ignores a caller-supplied IP locally and hashes a Vercel edge IP', () => {
    const forwarded = request('http://localhost:3001', { 'x-forwarded-for': '192.0.2.1' });
    expect(activationRateKey(forwarded)).toBe('fdo:activation:local');
    vi.stubEnv('VERCEL', '1');
    const key = activationRateKey(forwarded);
    expect(key).toMatch(/^fdo:activation:ip:[a-f0-9]{64}$/);
    expect(key).not.toContain('192.0.2.1');
  });
});
