import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendAdminMail } from './mail';

const noWait = async () => {};

beforeEach(() => {
  vi.stubEnv('ADMIN_RESEND_API_KEY', 're_test');
  vi.stubEnv('ADMIN_AUTH_FROM_EMAIL', 'admin@example.com');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('admin mail delivery', () => {
  it('retries 5xx with the same idempotency key, then succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendAdminMail('a@example.com', 'S', 'https://admin.example.com/activate?token=x', noWait);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const keys = fetchMock.mock.calls.map((c) => c[1].headers['Idempotency-Key']);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[0]).not.toContain('token');
  });

  it('does not retry a permanent 4xx and reports only the status', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendAdminMail('a@example.com', 'S', 'https://x.test/a', noWait)).rejects.toThrow(
      'Admin mail delivery failed (HTTP 403)',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after bounded retries on network errors', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendAdminMail('a@example.com', 'S', 'https://x.test/a', noWait)).rejects.toThrow(
      'HTTP network',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
