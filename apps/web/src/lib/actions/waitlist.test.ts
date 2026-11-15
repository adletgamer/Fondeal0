import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  headers: new Map<string, string>(),
  count: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  after: vi.fn(),
  deliver: vi.fn(),
}));

vi.mock('next/server', () => ({ after: state.after }));
vi.mock('@/lib/waitlist-email/deliver', () => ({ deliverWelcomeEmail: state.deliver }));

vi.mock('next/headers', () => ({
  headers: async () => ({ get: (name: string) => state.headers.get(name) ?? null }),
}));
vi.mock('@/lib/auth/session', () => ({ describeError: (error: unknown) => String(error) }));
// Only the waitlist table exists on this mock: touching UserWallet,
// Business or KybSubmission would throw and fail the test.
vi.mock('@fondealo/database', () => ({
  prisma: {
    waitlistEntry: { count: state.count, findUnique: state.findUnique, create: state.create },
  },
}));

const { joinWaitlist } = await import('./waitlist');

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const valid = {
  fullName: '  Ana   María ',
  email: '  Ana@Startup.PE ',
  profile: 'StartupPreSeed',
  country: 'Peru',
  companyName: 'Kallpa Labs',
  consent: 'on',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  state.headers = new Map([['x-forwarded-for', '203.0.113.7, 10.0.0.1']]);
  state.count.mockResolvedValue(0);
  state.findUnique.mockResolvedValue(null);
  state.create.mockResolvedValue({ welcomeEmail: { id: 'mail-1' } });
});

describe('joinWaitlist', () => {
  it('stores one minimal entry with a normalized email and the consent version', async () => {
    expect(await joinWaitlist(null, form(valid))).toEqual({ ok: true, name: 'Ana' });
    expect(state.create).toHaveBeenCalledTimes(1);
    const { data } = state.create.mock.calls[0]![0];
    expect(data).toMatchObject({
      email: 'ana@startup.pe',
      fullName: 'Ana María',
      locale: 'es',
      profile: 'StartupPreSeed',
      country: 'Peru',
      companyName: 'Kallpa Labs',
      interviewOptIn: false,
      consentVersion: 'waitlist-v3',
      ipHash: null,
      welcomeEmail: { create: {} },
    });
    expect(data.consentAt).toBeInstanceOf(Date);
    expect(Object.keys(data).sort()).toEqual(
      [
        'companyName',
        'consentAt',
        'consentVersion',
        'country',
        'email',
        'fullName',
        'interviewOptIn',
        'ipHash',
        'locale',
        'profile',
        'welcomeEmail',
      ].sort(),
    );
  });

  it('never records an interview opt-in (consent v3) and drops an empty company name', async () => {
    await joinWaitlist(null, form({ ...valid, companyName: '   ', interviewOptIn: 'on' }));
    expect(state.create.mock.calls[0]![0].data).toMatchObject({
      companyName: null,
      interviewOptIn: false,
    });
  });

  it.each([
    [{ ...valid, fullName: '' }, 'fullName'],
    [{ ...valid, fullName: '   ' }, 'fullName'],
    [{ ...valid, fullName: 'A' }, 'fullName'],
    [{ ...valid, fullName: 'Ana'.repeat(40) }, 'fullName'],
    [{ ...valid, fullName: 'R2D2' }, 'fullName'],
    [{ ...valid, fullName: 'https://spam.example' }, 'fullName'],
    [{ ...valid, fullName: '<script>' }, 'fullName'],
    [{ ...valid, email: 'ana.startup.pe' }, 'email'],
    [{ ...valid, email: `${'a'.repeat(250)}@x.pe` }, 'email'],
    [{ ...valid, email: '' }, 'email'],
    [{ ...valid, profile: 'Investor' }, 'profile'],
    [{ ...valid, country: 'Atlantis' }, 'country'],
    [{ ...valid, companyName: 'x'.repeat(121) }, 'companyName'],
    [Object.fromEntries(Object.entries(valid).filter(([k]) => k !== 'consent')), 'consent'],
  ])(
    'rejects invalid input per field without touching the database (%#)',
    async (fields, field) => {
      const result = await joinWaitlist(null, form(fields as Record<string, string>));
      expect(result.ok).toBe(false);
      expect(result.ok === false && result.fieldErrors?.[field as 'email']).toBeTruthy();
      expect(state.findUnique).not.toHaveBeenCalled();
      expect(state.create).not.toHaveBeenCalled();
    },
  );

  it('answers a known address exactly like a new one and never overwrites it', async () => {
    state.findUnique.mockResolvedValue({ id: 'existing' });
    expect(await joinWaitlist(null, form({ ...valid, profile: 'Funder' }))).toEqual({
      ok: true,
      name: 'Ana',
    });
    expect(state.create).not.toHaveBeenCalled();
    // No unsolicited resend to an address someone else may have typed.
    expect(state.after).not.toHaveBeenCalled();
  });

  it('treats a concurrent duplicate (unique violation) as success', async () => {
    state.create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    expect(await joinWaitlist(null, form(valid))).toMatchObject({ ok: true });
  });

  it('silently accepts a filled honeypot without writing anything', async () => {
    expect(await joinWaitlist(null, form({ ...valid, website: 'http://spam' }))).toMatchObject({
      ok: true,
    });
    expect(state.findUnique).not.toHaveBeenCalled();
    expect(state.create).not.toHaveBeenCalled();
  });

  it('stores only an HMAC of the first forwarded IP when a secret is configured', async () => {
    vi.stubEnv('WAITLIST_IP_SECRET', 'test-secret');
    await joinWaitlist(null, form(valid));
    const expected = createHmac('sha256', 'test-secret').update('203.0.113.7').digest('hex');
    expect(state.create.mock.calls[0]![0].data.ipHash).toBe(expected);
    expect(JSON.stringify(state.create.mock.calls[0]![0])).not.toContain('203.0.113.7');
  });

  it('rate-limits repeated entries from the same hashed IP', async () => {
    vi.stubEnv('WAITLIST_IP_SECRET', 'test-secret');
    state.count.mockResolvedValue(5);
    const result = await joinWaitlist(null, form(valid));
    expect(result).toMatchObject({ ok: false });
    expect(state.create).not.toHaveBeenCalled();
  });

  it('skips rate limiting (and stores no IP data) without a secret', async () => {
    await joinWaitlist(null, form(valid));
    expect(state.count).not.toHaveBeenCalled();
  });

  it('answers in English and stores the English consent version for locale=en', async () => {
    const bad = await joinWaitlist(null, form({ ...valid, email: 'nope', locale: 'en' }));
    expect(bad).toMatchObject({ ok: false, error: 'Check the highlighted fields.' });
    expect(bad.ok === false && bad.fieldErrors?.email).toMatch(/Check your email/);
    await joinWaitlist(null, form({ ...valid, locale: 'en' }));
    expect(state.create.mock.calls[0]![0].data).toMatchObject({
      consentVersion: 'waitlist-v3-en',
      locale: 'en',
    });
    const noName = await joinWaitlist(null, form({ ...valid, fullName: '', locale: 'en' }));
    expect(noName.ok === false && noName.fieldErrors?.fullName).toBe('Enter your name.');
  });

  it('fails visibly, without leaking details, when the database is down', async () => {
    state.findUnique.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const result = await joinWaitlist(null, form(valid));
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain('ECONNREFUSED');
  });

  it.each([
    ['José Ñúñez', 'José'],
    ['Zoë O’Brien-Smith', 'Zoë'],
    ['María Fernanda de la Cruz', 'María'],
    ['Jean-Luc Picard Jr.', 'Jean-Luc'],
    ['Đặng Thị Hồng', 'Đặng'],
    ['山田 太郎', '山田'],
  ])('keeps accents, apostrophes and non-Latin scripts: %s', async (fullName, first) => {
    expect(await joinWaitlist(null, form({ ...valid, fullName }))).toEqual({
      ok: true,
      name: first,
    });
    expect(state.create.mock.calls[0]![0].data.fullName).toBe(fullName.normalize('NFC'));
  });

  it('normalizes a decomposed name to NFC', async () => {
    await joinWaitlist(null, form({ ...valid, fullName: 'José' }));
    expect(state.create.mock.calls[0]![0].data.fullName).toBe('José');
  });

  it('queues exactly one welcome email for a new entry, sent after the response', async () => {
    await joinWaitlist(null, form(valid));
    expect(state.after).toHaveBeenCalledTimes(1);
    expect(state.deliver).not.toHaveBeenCalled();
    await state.after.mock.calls[0]![0]();
    expect(state.deliver).toHaveBeenCalledWith('mail-1');
  });

  it('keeps the registration when the email worker throws', async () => {
    state.deliver.mockRejectedValue(new Error('provider down'));
    expect(await joinWaitlist(null, form(valid))).toMatchObject({ ok: true });
    await expect(state.after.mock.calls[0]![0]()).resolves.toBeUndefined();
  });

  it('does not queue an email for a honeypot, invalid input or a concurrent duplicate', async () => {
    await joinWaitlist(null, form({ ...valid, website: 'x' }));
    await joinWaitlist(null, form({ ...valid, consent: '' }));
    state.create.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    await joinWaitlist(null, form(valid));
    expect(state.after).not.toHaveBeenCalled();
  });

  it('handles concurrent submissions of the same address as one entry', async () => {
    state.create
      .mockResolvedValueOnce({ welcomeEmail: { id: 'mail-1' } })
      .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    const results = await Promise.all([
      joinWaitlist(null, form(valid)),
      joinWaitlist(null, form(valid)),
    ]);
    expect(results).toEqual([
      { ok: true, name: 'Ana' },
      { ok: true, name: 'Ana' },
    ]);
    expect(state.after).toHaveBeenCalledTimes(1);
  });

  it('never creates anything but a waitlist entry', async () => {
    await joinWaitlist(null, form(valid));
    const { data } = state.create.mock.calls[0]![0];
    expect(JSON.stringify(data)).not.toMatch(/business|kyb|passport|wallet/i);
  });
});

describe('joinWaitlist from the Business Readiness Check', () => {
  const answers = {
    identity: 'organized',
    evidence: 'partial',
    finance: 'not_yet',
    provenance: 'partial',
    presentation: 'not_yet',
    maintenance: 'organized',
  };
  const diagnostic = {
    ...valid,
    readinessVersion: 'brc-v1',
    readinessSegment: 'Startup',
    readinessStage: 'PreSeed',
    readinessAnswers: JSON.stringify(answers),
    utmSource: 'linkedin',
    utmMedium: 'organic',
    utmCampaign: 'brc_launch',
    landingPath: '/diagnostico-empresarial',
  };

  it('stores the answers with a band recomputed on the server, plus attribution', async () => {
    expect(await joinWaitlist(null, form(diagnostic))).toEqual({ ok: true, name: 'Ana' });
    const { data } = state.create.mock.calls[0]![0];
    expect(data).toMatchObject({
      readinessSegment: 'Startup',
      readinessStartupStage: 'PreSeed',
      readinessAnswers: answers,
      readinessBand: 'Consolidating',
      readinessVersion: 'brc-v1',
      utmSource: 'linkedin',
      utmMedium: 'organic',
      utmCampaign: 'brc_launch',
      landingPath: '/diagnostico-empresarial',
      interviewOptIn: false,
      consentVersion: 'waitlist-v3',
    });
    expect(data).not.toHaveProperty('utmContent');
  });

  it('ignores a band sent by the browser', async () => {
    await joinWaitlist(null, form({ ...diagnostic, readinessBand: 'Structured' }));
    expect(state.create.mock.calls[0]![0].data.readinessBand).toBe('Consolidating');
  });

  it.each([
    [
      'tampered answers',
      { readinessAnswers: JSON.stringify({ ...answers, finance: 'excellent' }) },
    ],
    ['a missing answer', { readinessAnswers: JSON.stringify({ ...answers, finance: undefined }) }],
    ['broken JSON', { readinessAnswers: '{not json' }],
    ['oversized answers', { readinessAnswers: 'x'.repeat(1001) }],
    ['an invalid segment', { readinessSegment: 'Investor' }],
    ['a stale version', { readinessVersion: 'brc-v0' }],
    ['a startup without stage', { readinessStage: '' }],
  ])('rejects %s without writing', async (_label, patch) => {
    const result = await joinWaitlist(null, form({ ...diagnostic, ...patch }));
    expect(result).toMatchObject({ ok: false, fieldErrors: { readiness: expect.any(String) } });
    expect(state.create).not.toHaveBeenCalled();
  });

  it('still requires consent', async () => {
    const { consent: _consent, ...withoutConsent } = diagnostic;
    const result = await joinWaitlist(null, form(withoutConsent));
    expect(result).toMatchObject({ ok: false, fieldErrors: { consent: expect.any(String) } });
    expect(state.create).not.toHaveBeenCalled();
  });

  it('drops unsafe attribution labels instead of rejecting the lead', async () => {
    await joinWaitlist(
      null,
      form({ ...diagnostic, utmCampaign: 'ana@startup.pe', landingPath: '//evil' }),
    );
    const { data } = state.create.mock.calls[0]![0];
    expect(data).not.toHaveProperty('utmCampaign');
    expect(data).not.toHaveProperty('landingPath');
    expect(data.utmSource).toBe('linkedin');
  });

  it('never overwrites or links an existing address', async () => {
    state.findUnique.mockResolvedValue({ id: 'existing' });
    expect(await joinWaitlist(null, form(diagnostic))).toEqual({ ok: true, name: 'Ana' });
    expect(state.create).not.toHaveBeenCalled();
  });

  it('honours the honeypot and the rate limit', async () => {
    expect(await joinWaitlist(null, form({ ...diagnostic, website: 'x' }))).toMatchObject({
      ok: true,
    });
    vi.stubEnv('WAITLIST_IP_SECRET', 's'.repeat(32));
    state.count.mockResolvedValue(5);
    expect(await joinWaitlist(null, form(diagnostic))).toMatchObject({ ok: false });
    expect(state.create).not.toHaveBeenCalled();
  });

  it('reports a database failure without claiming success', async () => {
    state.create.mockRejectedValue(new Error('ECONNREFUSED'));
    expect(await joinWaitlist(null, form(diagnostic))).toMatchObject({ ok: false });
  });

  it('writes only to the waitlist: no Business, KYB, wallet or Passport fields', async () => {
    await joinWaitlist(
      null,
      form({ ...diagnostic, readinessSegment: 'Business', readinessStage: '' }),
    );
    const keys = Object.keys(state.create.mock.calls[0]![0].data);
    expect(keys.filter((k) => /business|kyb|passport|wallet|stellar|address/i.test(k))).toEqual([]);
    expect(state.create.mock.calls[0]![0].data.readinessSegment).toBe('Business');
  });
});
