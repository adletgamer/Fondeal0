import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@fondealo/database', () => ({ prisma: {} }));

const { welcomeEmail } = await import('./template');
const {
  deliverWelcomeEmail,
  processDueWelcomeEmails,
  resendSender,
  MAX_ATTEMPTS,
  RETRY_DELAYS_MS,
} = await import('./deliver');
const { verifyResendSignature, statusFromEvent } = await import('./webhook');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('welcome email template', () => {
  it('greets by first name with the founder copy and the legal note', () => {
    const mail = welcomeEmail('María José Ñañez', 'es');
    expect(mail.subject).toBe('Bienvenido a Fondealo, María. Esto recién comienza.');
    expect(mail.text).toContain('Hola, María:');
    expect(mail.text).toContain('Soy Alejandra, parte del equipo fundador de Fondealo.');
    expect(mail.text).toContain('Tu registro ya fue recibido.');
    expect(mail.text).toContain('no constituye una solicitud de financiamiento');
    expect(mail.html).toContain('href="https://fondealo.xyz"');
    expect(mail.html).toContain('lang="es"');
  });

  it('has an English version', () => {
    const mail = welcomeEmail('Ana Pérez', 'en');
    expect(mail.subject).toBe('Welcome to Fondealo, Ana. This is just the beginning.');
    expect(mail.text).toContain('Hi Ana,');
    expect(mail.html).toContain('lang="en"');
  });

  it('escapes the name in HTML', () => {
    const mail = welcomeEmail('<b>x</b>&"\'', 'es');
    expect(mail.html).not.toContain('<b>x</b>');
    expect(mail.html).toContain('&lt;b&gt;x&lt;/b&gt;&amp;&quot;&#39;');
  });

  it('makes no financial or verification promises', () => {
    const all = `${welcomeEmail('Ana', 'es').text} ${welcomeEmail('Ana', 'en').text}`.toLowerCase();
    for (const claim of ['garantiz', 'aprobad', 'retorno', 'guarantee', 'approved', 'verified']) {
      expect(all).not.toContain(claim);
    }
  });
});

describe('Resend sender', () => {
  const email = {
    to: 'ana@example.com',
    subject: 'S',
    html: '<p>h</p>',
    text: 't',
    idempotencyKey: 'waitlist-welcome/m1',
  };
  beforeEach(() => {
    vi.stubEnv('WAITLIST_RESEND_API_KEY', 're_test_key');
    vi.stubEnv('WAITLIST_EMAIL_FROM', 'Alejandra | Fondealo <alejandracatacora@fondealo.xyz>');
    vi.stubEnv('WAITLIST_EMAIL_REPLY_TO', 'alejandracatacora@fondealo.xyz');
  });

  it('sends from the founder with reply-to and an idempotency key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: 'msg_1' }));
    expect(await resendSender(fetchMock)(email)).toEqual({ ok: true, providerMessageId: 'msg_1' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers['Idempotency-Key']).toBe('waitlist-welcome/m1');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      from: 'Alejandra | Fondealo <alejandracatacora@fondealo.xyz>',
      reply_to: 'alejandracatacora@fondealo.xyz',
      to: ['ana@example.com'],
    });
  });

  it.each([
    [429, true],
    [500, true],
    [503, true],
    [400, false],
    [401, false],
    [403, false],
    [422, false],
  ])('classifies HTTP %i as retryable=%s', async (status, retryable) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status }));
    expect(await resendSender(fetchMock)(email)).toEqual({
      ok: false,
      retryable,
      reason: `http-${status}`,
    });
  });

  it('retries timeouts and network errors', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    expect(await resendSender(vi.fn().mockRejectedValue(timeout))(email)).toMatchObject({
      retryable: true,
      reason: 'timeout',
    });
    expect(await resendSender(vi.fn().mockRejectedValue(new Error('x')))(email)).toMatchObject({
      retryable: true,
      reason: 'network',
    });
  });

  it('keeps the email pending, without calling out, until it is configured', async () => {
    vi.stubEnv('WAITLIST_RESEND_API_KEY', '');
    const fetchMock = vi.fn();
    expect(await resendSender(fetchMock)(email)).toMatchObject({ retryable: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never logs the key or the recipient', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await resendSender(vi.fn().mockResolvedValue(new Response('{}', { status: 500 })))(email);
    const printed = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    expect(printed).not.toContain('re_test_key');
    expect(printed).not.toContain('ana@example.com');
  });
});

/** In-memory outbox with the same claim semantics as the Prisma calls. */
function fakeDb(row: Record<string, unknown>) {
  const state = { ...row } as Record<string, unknown> & {
    status: string;
    attempts: number;
    nextAttemptAt: Date | null;
    lockedUntil: Date | null;
  };
  const due = (at: Date) =>
    state.status === 'Pending' &&
    !!state.nextAttemptAt &&
    state.nextAttemptAt <= at &&
    (!state.lockedUntil || state.lockedUntil < at);
  const db = {
    waitlistEmail: {
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { nextAttemptAt: { lte: Date } };
          data: { lockedUntil: Date };
        }) => {
          if (!due(where.nextAttemptAt.lte)) return { count: 0 };
          state.lockedUntil = data.lockedUntil;
          state.attempts += 1;
          return { count: 1 };
        },
      ),
      findUnique: vi.fn(async () => ({ ...state })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) =>
        Object.assign(state, data),
      ),
      findMany: vi.fn(async ({ where }: { where: { nextAttemptAt: { lte: Date } } }) =>
        due(where.nextAttemptAt.lte) ? [{ id: state.id }] : [],
      ),
    },
  };
  return { db: db as never, state };
}

const base = (over: Record<string, unknown> = {}) => ({
  id: 'm1',
  status: 'Pending',
  attempts: 0,
  nextAttemptAt: new Date('2026-11-08T10:00:00Z'),
  lockedUntil: null,
  entry: { email: 'ana@example.com', fullName: 'Ana Pérez', locale: 'es', unsubscribedAt: null },
  ...over,
});

describe('welcome email outbox', () => {
  const now = () => new Date('2026-11-08T10:00:01Z');

  it('marks a provider acceptance as Sent, never as Delivered', async () => {
    const { db, state } = fakeDb(base());
    const send = vi.fn().mockResolvedValue({ ok: true, providerMessageId: 'msg_1' });
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('sent');
    expect(state).toMatchObject({ status: 'Sent', providerMessageId: 'msg_1', lockedUntil: null });
    expect(send.mock.calls[0]![0]).toMatchObject({
      to: 'ana@example.com',
      idempotencyKey: 'waitlist-welcome/m1',
    });
  });

  it('sends a row once even if called twice', async () => {
    const { db } = fakeDb(base());
    const send = vi.fn().mockResolvedValue({ ok: true, providerMessageId: 'msg_1' });
    await deliverWelcomeEmail('m1', { db, send, now });
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('skipped');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('skips a row another worker holds', async () => {
    const { db } = fakeDb(base({ lockedUntil: new Date('2026-11-08T10:00:30Z') }));
    const send = vi.fn();
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('skipped');
    expect(send).not.toHaveBeenCalled();
  });

  it('reschedules a retryable failure with backoff and the same idempotency key', async () => {
    const { db, state } = fakeDb(base());
    const send = vi.fn().mockResolvedValue({ ok: false, retryable: true, reason: 'http-503' });
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('retry');
    expect(state).toMatchObject({ status: 'Pending', lastError: 'http-503', attempts: 1 });
    expect(state.nextAttemptAt!.getTime() - now().getTime()).toBe(RETRY_DELAYS_MS[0]);

    const later = () => new Date(state.nextAttemptAt!.getTime() + 1);
    send.mockResolvedValue({ ok: true, providerMessageId: 'msg_2' });
    expect(await deliverWelcomeEmail('m1', { db, send, now: later })).toBe('sent');
    expect(send.mock.calls.map((c) => c[0].idempotencyKey)).toEqual([
      'waitlist-welcome/m1',
      'waitlist-welcome/m1',
    ]);
  });

  it('gives up after the last attempt', async () => {
    const { db, state } = fakeDb(base({ attempts: MAX_ATTEMPTS - 1 }));
    const send = vi.fn().mockResolvedValue({ ok: false, retryable: true, reason: 'http-500' });
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('failed');
    expect(state).toMatchObject({ status: 'Failed', nextAttemptAt: null });
  });

  it('fails a permanent error at once', async () => {
    const { db, state } = fakeDb(base());
    const send = vi.fn().mockResolvedValue({ ok: false, retryable: false, reason: 'http-422' });
    expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('failed');
    expect(state).toMatchObject({ status: 'Failed', lastError: 'http-422' });
  });

  it('does not email an entry without a name or that unsubscribed', async () => {
    for (const entry of [
      { email: 'a@x.pe', fullName: null, locale: 'es', unsubscribedAt: null },
      { email: 'a@x.pe', fullName: 'Ana', locale: 'es', unsubscribedAt: new Date() },
    ]) {
      const { db, state } = fakeDb(base({ entry }));
      const send = vi.fn();
      expect(await deliverWelcomeEmail('m1', { db, send, now })).toBe('failed');
      expect(send).not.toHaveBeenCalled();
      expect(state.lastError).toBe('not-eligible');
    }
  });

  it('the cron sends only due rows', async () => {
    const { db } = fakeDb(base({ nextAttemptAt: new Date('2026-11-08T11:00:00Z') }));
    const send = vi.fn();
    expect(await processDueWelcomeEmails(20, { db, send, now })).toEqual({
      sent: 0,
      retry: 0,
      failed: 0,
      skipped: 0,
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('Resend webhook', () => {
  const key = Buffer.from('super-secret-key-material');
  const secret = `whsec_${key.toString('base64')}`;
  const body = JSON.stringify({ type: 'email.delivered', data: { email_id: 'msg_1' } });
  const sign = (id: string, ts: string, payload: string) =>
    createHmac('sha256', key).update(`${id}.${ts}.${payload}`).digest('base64');
  const nowMs = 1_794_150_000_000;
  const ts = String(nowMs / 1000);

  it('accepts a valid signature', () => {
    const signature = `v1,${sign('msg-a', ts, body)}`;
    expect(
      verifyResendSignature({ id: 'msg-a', timestamp: ts, signature, body }, secret, nowMs),
    ).toBe(true);
  });

  it('rejects tampering, wrong secrets, missing headers and stale timestamps', () => {
    const signature = `v1,${sign('msg-a', ts, body)}`;
    const ok = { id: 'msg-a', timestamp: ts, signature, body };
    expect(
      verifyResendSignature({ ...ok, body: body.replace('delivered', 'bounced') }, secret, nowMs),
    ).toBe(false);
    expect(
      verifyResendSignature(ok, `whsec_${Buffer.from('other').toString('base64')}`, nowMs),
    ).toBe(false);
    expect(verifyResendSignature({ ...ok, signature: null }, secret, nowMs)).toBe(false);
    expect(verifyResendSignature(ok, secret, nowMs + 10 * 60_000)).toBe(false);
  });

  it('maps only delivery and bounce events', () => {
    expect(statusFromEvent('email.delivered')).toEqual({
      status: 'Delivered',
      field: 'deliveredAt',
    });
    expect(statusFromEvent('email.bounced')).toEqual({ status: 'Bounced', field: 'bouncedAt' });
    expect(statusFromEvent('email.sent')).toBeNull();
    expect(statusFromEvent('email.opened')).toBeNull();
  });
});
