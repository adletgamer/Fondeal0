import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  canonicalJson,
  createDiditSession,
  diditConfig,
  normalizeDiditEvent,
  verifyDiditSignature,
  type DiditConfig,
} from './didit';

const config: DiditConfig = {
  apiKey: 'test-key',
  workflowId: '00000000-0000-4000-8000-000000000001',
  webhookSecret: 'whsec_test',
  environment: 'sandbox',
};

// Pretty-printed, unsorted bytes as transmitted; signatures were computed
// independently in Python following Didit's documented algorithm (sorted
// keys, compact separators, Unicode kept, whole floats written as integers).
const FIXTURE_RAW =
  '{\n  "event_id": "evt-1",\n  "webhook_type": "status.updated",\n  "session_id": "11111111-1111-4111-8111-111111111111",\n  "status": "Approved",\n  "vendor_data": "sub-1",\n  "environment": "sandbox",\n  "created_at": 1774969994,\n  "metadata": {\n    "zeta": 1,\n    "alpha": "Peñalosa ñ"\n  },\n  "decision": {\n    "status": "Approved",\n    "score": 98.0,\n    "liveness_checks": [\n      {\n        "b": 2,\n        "a": 1\n      }\n    ]\n  }\n}';
const FIXTURE_V2 = 'c39b84187a88c0afef3db30eef8d0cf585b744a68f142a114471383f9203d368';
const FIXTURE_RAW_SIG = 'e24a29caa179500c2ac96a89818201c4830e978355e8a2162b3f654958ea3023';
const NOW = 1774970000;

const headers = (h: Record<string, string>) => new Headers({ 'x-timestamp': String(NOW), ...h });

describe('Didit configuration', () => {
  it('is unavailable unless key, workflow and webhook secret are all set', () => {
    expect(diditConfig({ DIDIT_API_KEY: 'k', DIDIT_KYC_WORKFLOW_ID: 'w' } as never)).toBeNull();
    expect(
      diditConfig({
        DIDIT_API_KEY: 'k',
        DIDIT_KYC_WORKFLOW_ID: 'w',
        DIDIT_WEBHOOK_SECRET: 's',
      } as never),
    ).toMatchObject({ environment: 'sandbox' });
  });
});

describe('Didit webhook signature', () => {
  it('matches Didit’s canonical V2 form computed outside JavaScript', () => {
    expect(
      verifyDiditSignature(
        FIXTURE_RAW,
        headers({ 'x-signature-v2': FIXTURE_V2 }),
        'whsec_test',
        NOW,
      ),
    ).toBe(true);
  });

  it('accepts the raw-bytes signature and the previous secret during rotation', () => {
    expect(
      verifyDiditSignature(
        FIXTURE_RAW,
        headers({ 'x-signature': FIXTURE_RAW_SIG }),
        'whsec_test',
        NOW,
      ),
    ).toBe(true);
    expect(
      verifyDiditSignature(
        FIXTURE_RAW,
        headers({ 'x-signature-v2-previous': FIXTURE_V2 }),
        'whsec_test',
        NOW,
      ),
    ).toBe(true);
  });

  it('rejects a wrong secret, a tampered body, a stale timestamp and the deprecated simple signature', () => {
    expect(
      verifyDiditSignature(FIXTURE_RAW, headers({ 'x-signature-v2': FIXTURE_V2 }), 'other', NOW),
    ).toBe(false);
    const tampered = FIXTURE_RAW.replace('"Approved"', '"Declined"');
    expect(
      verifyDiditSignature(
        tampered,
        headers({ 'x-signature': FIXTURE_RAW_SIG }),
        'whsec_test',
        NOW,
      ),
    ).toBe(false);
    expect(
      verifyDiditSignature(
        FIXTURE_RAW,
        headers({ 'x-signature-v2': FIXTURE_V2 }),
        'whsec_test',
        NOW + 301,
      ),
    ).toBe(false);
    const simple = createHmac('sha256', 'whsec_test').update('x').digest('hex');
    expect(
      verifyDiditSignature(
        FIXTURE_RAW,
        headers({ 'x-signature-simple': simple }),
        'whsec_test',
        NOW,
      ),
    ).toBe(false);
  });

  it('serializes like Didit: sorted keys, compact, Unicode and integers preserved', () => {
    expect(canonicalJson({ b: 98.0, a: ['ñ', { d: 1, c: null }] })).toBe(
      '{"a":["ñ",{"c":null,"d":1}],"b":98}',
    );
  });
});

describe('Didit session creation', () => {
  const ok = {
    session_id: '11111111-1111-4111-8111-111111111111',
    url: 'https://verify.didit.me/session/x',
    status: 'Not Started',
  };

  it('returns the hosted URL and sends only an opaque vendor id', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(ok), { status: 201 }));
    expect(await createDiditSession({ vendorData: 'sub-1' }, config, fetchImpl as never)).toEqual({
      ok: true,
      sessionId: ok.session_id,
      url: ok.url,
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://verification.didit.me/v3/session/');
    expect(JSON.parse(String(init.body))).toEqual({
      workflow_id: config.workflowId,
      vendor_data: 'sub-1',
      language: 'es',
    });
  });

  it('fails closed when not configured, without calling the provider', async () => {
    const fetchImpl = vi.fn();
    expect(await createDiditSession({ vendorData: 'sub-1' }, null, fetchImpl as never)).toEqual({
      ok: false,
      code: 'NOT_CONFIGURED',
      retryable: false,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('turns a timeout into a retryable failure', async () => {
    const hang = (_: string, init: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init.signal!.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
        ),
      );
    expect(await createDiditSession({ vendorData: 'sub-1' }, config, hang as never, 20)).toEqual({
      ok: false,
      code: 'PROVIDER_TIMEOUT',
      retryable: true,
    });
  });

  it('treats provider errors and malformed replies as failures, never as a session', async () => {
    const down = vi.fn(async () => new Response('{}', { status: 503 }));
    expect(await createDiditSession({ vendorData: 's' }, config, down as never)).toMatchObject({
      ok: false,
      code: 'PROVIDER_ERROR',
      retryable: true,
    });
    const badKey = vi.fn(async () => new Response('{}', { status: 401 }));
    expect(await createDiditSession({ vendorData: 's' }, config, badKey as never)).toMatchObject({
      code: 'PROVIDER_ERROR',
      retryable: false,
    });
    const odd = vi.fn(
      async () => new Response(JSON.stringify({ url: 'http://x' }), { status: 201 }),
    );
    expect(await createDiditSession({ vendorData: 's' }, config, odd as never)).toMatchObject({
      code: 'MALFORMED_RESPONSE',
    });
  });
});

describe('Didit event normalization', () => {
  const event = (status: string, extra: Record<string, unknown> = {}) => ({
    event_id: 'evt-1',
    webhook_type: 'status.updated',
    session_id: 'sess-1',
    status,
    vendor_data: 'sub-1',
    environment: 'sandbox',
    created_at: NOW,
    decision: { id_verifications: [{ first_name: 'Ana', document_number: '12345678' }] },
    ...extra,
  });

  it('maps terminal statuses to evidence and keeps no personal data', () => {
    const approved = normalizeDiditEvent(event('Approved'), config);
    expect(approved).toMatchObject({
      kind: 'check',
      check: { result: 'ProviderPass', sourceType: 'third-party' },
    });
    expect(JSON.stringify(approved)).not.toMatch(/Ana|12345678/);
    expect(normalizeDiditEvent(event('Declined'), config)).toMatchObject({
      check: { result: 'ProviderFail' },
    });
    expect(normalizeDiditEvent(event('In Review'), config)).toMatchObject({
      check: { result: 'NeedsReview' },
    });
    expect(normalizeDiditEvent(event('Abandoned'), config)).toMatchObject({
      check: { result: 'Unavailable', failureCode: 'DIDIT_ABANDONED' },
    });
  });

  it('ignores progress events, other environments and events without a case id', () => {
    expect(normalizeDiditEvent(event('In Progress'), config)).toEqual({
      kind: 'ignore',
      reason: 'NON_TERMINAL_STATUS',
    });
    expect(normalizeDiditEvent(event('Approved', { environment: 'live' }), config)).toEqual({
      kind: 'ignore',
      reason: 'ENVIRONMENT_MISMATCH',
    });
    expect(normalizeDiditEvent(event('Approved', { vendor_data: null }), config)).toEqual({
      kind: 'ignore',
      reason: 'NO_VENDOR_DATA',
    });
    expect(normalizeDiditEvent({ nope: true }, config)).toEqual({
      kind: 'ignore',
      reason: 'MALFORMED_EVENT',
    });
  });
});
