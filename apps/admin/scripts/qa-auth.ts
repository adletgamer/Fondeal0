import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';

function totpFromURI(uri: string): string {
  const secret = new URL(uri).searchParams.get('secret');
  assert(secret);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secret.toUpperCase().replace(/=+$/, '')) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

let disconnect: (() => Promise<void>) | undefined;
try {
  const url = process.env.ADMIN_QA_DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error('QA requires an explicit isolated PostgreSQL URL');
  const host = new URL(url).hostname;
  if (['localhost', '127.0.0.1'].includes(host)) {
    process.env.DATABASE_URL = url;
    process.env.DATABASE_URL_UNPOOLED = url;
    process.env.ADMIN_AUTH_ENV = 'isolated-development';
  } else if (
    process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa' ||
    host !== process.env.ADMIN_QA_NEON_HOST ||
    !process.env.ADMIN_QA_NEON_BRANCH_ID?.startsWith('br-')
  ) {
    throw new Error('QA requires the pinned Neon QA branch');
  }
  process.env.ADMIN_AUTH_URL ??= 'http://localhost:3001';
  process.env.ADMIN_AUTH_SECRET ??= randomBytes(48).toString('base64url');
  process.env.ADMIN_RESEND_API_KEY = 'unused-in-isolated-qa';
  process.env.ADMIN_AUTH_FROM_EMAIL = 'qa@example.invalid';

  const [
    { prisma },
    { bootstrapOwners, activateInvitation },
    { getAdminAuth },
    { authenticatedAdmin, revokePersonSessions },
  ] = await Promise.all([
    import('@fondealo/database'),
    import('../src/lib/auth/invitations'),
    import('../src/lib/auth/server'),
    import('../src/lib/auth/session'),
  ]);
  disconnect = () => prisma.$disconnect();
  const emails: [string, string] = ['owner-a@example.invalid', 'owner-b@example.invalid'];
  const links = new Map<string, string>();
  await bootstrapOwners(emails, async (to, _subject, link) => {
    links.set(to, link);
  });
  const owners = await prisma.staffMember.findMany({ where: { roles: { has: 'Owner' } } });
  assert.equal(owners.length, 2);
  assert.equal(owners[0]!.personId, owners[1]!.personId);
  await assert.rejects(() => bootstrapOwners(emails, async () => {}), /already been bootstrapped/);

  const password = 'Local-QA-Only-Password-2026!';
  const token = new URL(links.get(emails[0])!).searchParams.get('token')!;
  assert(await activateInvitation(token, password));
  assert.equal(await activateInvitation(token, password), false);
  const secondToken = new URL(links.get(emails[1])!).searchParams.get('token')!;
  assert(await activateInvitation(secondToken, 'Second-Owner-QA-Password-2026!'));

  const auth = getAdminAuth();
  async function post(path: string, body: unknown, cookie = ''): Promise<Response> {
    return auth.handler(
      new Request(`http://localhost:3001/api/auth${path}`, {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3001',
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  }

  const missing = await post('/sign-in/email', { email: 'missing@example.invalid', password });
  assert.notEqual(missing.status, 200);
  const wrong = await post('/sign-in/email', { email: emails[0], password: 'wrong-password-2026' });
  assert.notEqual(wrong.status, 200);
  const first = await post('/sign-in/email', { email: emails[0], password });
  assert.equal(first.status, 200, await first.clone().text());
  const firstCookie = cookieHeader(first);
  assert(firstCookie);
  assert.equal(await authenticatedAdmin(new Headers({ cookie: firstCookie })), null);

  const enable = await post('/two-factor/enable', { password, method: 'totp' }, firstCookie);
  assert.equal(enable.status, 200, await enable.clone().text());
  const setup = (await enable.json()) as { totpURI: string; backupCodes: string[] };
  assert(setup.totpURI && setup.backupCodes.length > 0);
  const verify = await post(
    '/two-factor/verify-totp',
    { code: totpFromURI(setup.totpURI) },
    firstCookie,
  );
  assert.equal(verify.status, 200, await verify.clone().text());

  const challenged = await post('/sign-in/email', { email: emails[0], password });
  assert.equal(challenged.status, 200, await challenged.clone().text());
  const challenge = (await challenged.json()) as { twoFactorRedirect?: boolean };
  assert.equal(challenge.twoFactorRedirect, true);
  const challengeCookie = cookieHeader(challenged);
  const incorrectCode = String((Number(totpFromURI(setup.totpURI)) + 1) % 1_000_000).padStart(
    6,
    '0',
  );
  const invalidTotp = await post(
    '/two-factor/verify-totp',
    { code: incorrectCode },
    challengeCookie,
  );
  assert.notEqual(invalidTotp.status, 200);
  const trustedDevice = await post(
    '/two-factor/verify-totp',
    { code: totpFromURI(setup.totpURI), trustDevice: true },
    challengeCookie,
  );
  assert.equal(trustedDevice.status, 400);
  const completed = await post(
    '/two-factor/verify-totp',
    { code: totpFromURI(setup.totpURI), trustDevice: false },
    challengeCookie,
  );
  assert.equal(completed.status, 200, await completed.clone().text());
  const sessionCookie = cookieHeader(completed);
  assert((await authenticatedAdmin(new Headers({ cookie: sessionCookie })))?.staff.id);
  assert.equal(
    await authenticatedAdmin(new Headers({ cookie: 'fdo-admin.session_token=invalid' })),
    null,
  );

  const signOut = await post('/sign-out', {}, sessionCookie);
  assert.equal(signOut.status, 200, await signOut.clone().text());
  assert.equal(await authenticatedAdmin(new Headers({ cookie: sessionCookie })), null);

  await prisma.rateLimit.deleteMany();
  const backupChallenge = await post('/sign-in/email', { email: emails[0], password });
  const backup = await post(
    '/two-factor/verify-backup-code',
    { code: setup.backupCodes[0], trustDevice: false },
    cookieHeader(backupChallenge),
  );
  assert.equal(backup.status, 200, await backup.clone().text());
  const backupCookie = cookieHeader(backup);
  assert((await authenticatedAdmin(new Headers({ cookie: backupCookie })))?.staff.id);
  const replayChallenge = await post('/sign-in/email', { email: emails[0], password });
  const replay = await post(
    '/two-factor/verify-backup-code',
    { code: setup.backupCodes[0], trustDevice: false },
    cookieHeader(replayChallenge),
  );
  assert.notEqual(replay.status, 200);
  assert((await revokePersonSessions(owners[0]!.personId!)) > 0);
  assert.equal(await authenticatedAdmin(new Headers({ cookie: backupCookie })), null);

  await prisma.rateLimit.deleteMany();
  const expiryChallenge = await post('/sign-in/email', { email: emails[0], password });
  const expiryLogin = await post(
    '/two-factor/verify-totp',
    { code: totpFromURI(setup.totpURI), trustDevice: false },
    cookieHeader(expiryChallenge),
  );
  assert.equal(expiryLogin.status, 200, await expiryLogin.clone().text());
  const expiryCookie = cookieHeader(expiryLogin);
  await prisma.session.updateMany({
    where: { userId: owners[0]!.authUserId! },
    data: { expiresAt: new Date(0) },
  });
  assert.equal(await authenticatedAdmin(new Headers({ cookie: expiryCookie })), null);

  await prisma.rateLimit.deleteMany();
  const originalFetch = globalThis.fetch;
  let resetLink = '';
  globalThis.fetch = async (input, init) => {
    if (String(input) === 'https://api.resend.com/emails') {
      const mail = JSON.parse(String(init?.body)) as { text: string };
      resetLink = mail.text.trim().split('\n').at(-1)!;
      return Response.json({ id: 'isolated-qa' });
    }
    return originalFetch(input, init);
  };
  try {
    const requestReset = await post('/request-password-reset', {
      email: emails[0],
      redirectTo: 'http://localhost:3001/reset-password',
    });
    assert.equal(requestReset.status, 200, await requestReset.clone().text());
    assert(resetLink);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const redirect = await auth.handler(new Request(resetLink));
  assert.equal(redirect.status, 302, await redirect.clone().text());
  const resetToken = new URL(redirect.headers.get('location')!).searchParams.get('token');
  assert(resetToken);
  const newPassword = 'Local-QA-New-Password-2026!';
  const reset = await post('/reset-password', { token: resetToken, newPassword });
  assert.equal(reset.status, 200, await reset.clone().text());
  const reusedReset = await post('/reset-password', { token: resetToken, newPassword });
  assert.notEqual(reusedReset.status, 200);
  const oldPassword = await post('/sign-in/email', { email: emails[0], password });
  assert.notEqual(oldPassword.status, 200);
  const afterReset = await post('/sign-in/email', { email: emails[0], password: newPassword });
  assert.equal(afterReset.status, 200, await afterReset.clone().text());
  assert.equal(
    ((await afterReset.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect,
    true,
  );

  await prisma.staffMember.update({ where: { id: owners[0]!.id }, data: { status: 'Suspended' } });
  const suspended = await post('/sign-in/email', { email: emails[0], password: newPassword });
  assert.notEqual(suspended.status, 200);

  await prisma.rateLimit.deleteMany();
  const attempts = [];
  for (let i = 0; i < 8; i++) {
    attempts.push(await post('/sign-in/email', { email: 'missing@example.invalid', password }));
  }
  assert(attempts.some((attempt) => attempt.status === 429));

  process.stdout.write(
    'QA Admin auth: bootstrap, activation, password, TOTP, backup code, reset, session expiry/revocation, suspension and rate limit passed.\n',
  );
} finally {
  await disconnect?.();
}
