import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@fondealo/database', () => ({ prisma: {} }));
const { handleDiditWebhook } = await import('./didit-webhook');
import type { DiditCheckRepository } from './didit-webhook';
import { canonicalJson, type DiditConfig } from '@/lib/providers/didit';

const config: DiditConfig = {
  apiKey: 'k',
  workflowId: 'w',
  webhookSecret: 'whsec_test',
  environment: 'sandbox',
};
const NOW = 1774970000;

function signed(body: Record<string, unknown>, secret = config.webhookSecret, ts = NOW) {
  const rawBody = JSON.stringify(body);
  const sig = createHmac('sha256', secret).update(canonicalJson(body)).digest('hex');
  return { rawBody, headers: new Headers({ 'x-timestamp': String(ts), 'x-signature-v2': sig }) };
}

const event = (status: string, eventId = 'evt-1') => ({
  event_id: eventId,
  webhook_type: 'status.updated',
  session_id: 'sess-1',
  status,
  vendor_data: 'sub-1',
  environment: 'sandbox',
  created_at: NOW,
});

/** In-memory stand-in for the Prisma repository, with the same uniqueness rule. */
function memoryRepo(knownSessions = ['sess-1']) {
  const rows = new Map<string, { result: string; submissionId: string }>();
  const repo: DiditCheckRepository = {
    async record({ submissionId, sessionId, eventId, check }) {
      if (!knownSessions.includes(sessionId)) return 'unknown-session';
      const key = `didit:${eventId}`;
      if (rows.has(key)) return 'duplicate';
      rows.set(key, { result: check.result, submissionId });
      return 'created';
    },
  };
  return { repo, rows };
}

const run = (
  body: Record<string, unknown>,
  repo: DiditCheckRepository,
  opts: { secret?: string; ts?: number } = {},
) => handleDiditWebhook({ ...signed(body, opts.secret, opts.ts), config, repo, nowSeconds: NOW });

describe('Didit webhook', () => {
  it('success: an approved session is stored as provider evidence, not as a KYB approval', async () => {
    const { repo, rows } = memoryRepo();
    expect(await run(event('Approved'), repo)).toEqual({
      status: 200,
      body: { ok: true, duplicate: false },
    });
    expect([...rows.values()]).toEqual([{ result: 'ProviderPass', submissionId: 'sub-1' }]);
  });

  it('rejection: a declined session is stored as a provider failure', async () => {
    const { repo, rows } = memoryRepo();
    await run(event('Declined'), repo);
    expect([...rows.values()][0]?.result).toBe('ProviderFail');
  });

  it('duplicate webhook: a retried event is acknowledged once and stored once', async () => {
    const { repo, rows } = memoryRepo();
    await run(event('Approved'), repo);
    expect(await run(event('Approved'), repo)).toEqual({
      status: 200,
      body: { ok: true, duplicate: true },
    });
    expect(rows.size).toBe(1);
  });

  it('provider failure: an abandoned or expired session is stored as unavailable', async () => {
    const { repo, rows } = memoryRepo();
    await run(event('Abandoned', 'evt-a'), repo);
    await run(event('Expired', 'evt-b'), repo);
    expect([...rows.values()].map((r) => r.result)).toEqual(['Unavailable', 'Unavailable']);
  });

  it('storage failure: answers 503 so Didit retries, and nothing is approved', async () => {
    const repo: DiditCheckRepository = { record: vi.fn().mockRejectedValue(new Error('db down')) };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await run(event('Approved'), repo)).status).toBe(503);
    spy.mockRestore();
  });

  it('rejects unsigned, wrongly signed and replayed deliveries before storage', async () => {
    const repo: DiditCheckRepository = { record: vi.fn() };
    expect((await run(event('Approved'), repo, { secret: 'attacker' })).status).toBe(401);
    expect((await run(event('Approved'), repo, { ts: NOW - 301 })).status).toBe(401);
    expect(
      (
        await handleDiditWebhook({
          rawBody: JSON.stringify(event('Approved')),
          headers: new Headers({ 'x-timestamp': String(NOW) }),
          config,
          repo,
          nowSeconds: NOW,
        })
      ).status,
    ).toBe(401);
    expect(repo.record).not.toHaveBeenCalled();
  });

  it('refuses to work unconfigured and ignores sessions Fondealo did not start', async () => {
    const { repo } = memoryRepo([]);
    expect(
      (
        await handleDiditWebhook({
          ...signed(event('Approved')),
          config: null,
          repo,
          nowSeconds: NOW,
        })
      ).status,
    ).toBe(503);
    expect(await run(event('Approved'), repo)).toEqual({
      status: 200,
      body: { ignored: 'UNKNOWN_SESSION' },
    });
  });

  it('acknowledges progress events without storing them', async () => {
    const { repo, rows } = memoryRepo();
    expect(await run(event('In Progress'), repo)).toEqual({
      status: 200,
      body: { ignored: 'NON_TERMINAL_STATUS' },
    });
    expect(rows.size).toBe(0);
  });
});
