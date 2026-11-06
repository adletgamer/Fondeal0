import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { prisma, StaffRole } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { hashPassword } from '../src/lib/auth/password';
import { getAdminAuth } from '../src/lib/auth/server';

assertIsolatedAdminDatabase();
if (process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa') throw new Error('Neon QA branch required');
const email = `qa-audit-${randomUUID()}@example.invalid`;
const password = randomBytes(32).toString('base64url');
const userId = randomUUID();

function cookies(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

function totp(uri: string): string {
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
  const hash = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  return String((hash.readUInt32BE(hash[hash.length - 1]! & 15) & 0x7fffffff) % 1_000_000).padStart(
    6,
    '0',
  );
}

try {
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const person = await tx.adminPerson.create({ data: {} });
    await tx.user.create({ data: { id: userId, name: 'QA Audit', email, emailVerified: true } });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
      },
    });
    await tx.staffMember.create({
      data: { authUserId: userId, personId: person.id, email, roles: [StaffRole.Reviewer] },
    });
  });

  process.env.ADMIN_RESEND_API_KEY = 'unused-in-isolated-qa';
  process.env.ADMIN_AUTH_FROM_EMAIL = 'qa@example.invalid';
  const auth = getAdminAuth();
  const post = (path: string, body: unknown, cookie = '') =>
    auth.handler(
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
  const login = await post('/sign-in/email', { email, password });
  assert.equal(login.status, 200);
  const firstCookie = cookies(login);
  const enable = await post('/two-factor/enable', { password, method: 'totp' }, firstCookie);
  assert.equal(enable.status, 200);
  const setup = (await enable.json()) as { totpURI: string; backupCodes: string[] };
  const verify = await post(
    '/two-factor/verify-totp',
    { code: totp(setup.totpURI), trustDevice: false },
    firstCookie,
  );
  assert.equal(verify.status, 200);
  const sessionCookie = cookies(verify);
  const signOut = await post('/sign-out', {}, sessionCookie);
  assert.equal(signOut.status, 200);

  let resetLink = '';
  const originalFetch = globalThis.fetch;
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
      email,
      redirectTo: 'http://localhost:3001/reset-password',
    });
    assert.equal(requestReset.status, 200);
    assert(resetLink);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const redirect = await auth.handler(new Request(resetLink));
  const token = new URL(redirect.headers.get('location')!).searchParams.get('token');
  assert(token);
  const reset = await post('/reset-password', {
    token,
    newPassword: randomBytes(32).toString('base64url'),
  });
  assert.equal(reset.status, 200);

  const events = await prisma.adminAuthAudit.findMany({
    where: { authUserId: userId },
    select: { action: true, metadata: true },
  });
  const actions = new Set(events.map((event) => event.action));
  for (const action of [
    'auth.session.created',
    'auth.mfa.enrollment.started',
    'auth.mfa.totp.verified',
    'auth.logout.completed',
    'auth.password.reset.requested',
    'auth.password.reset.completed',
  ]) {
    assert(actions.has(action), `Missing audit action: ${action}`);
  }
  assert(events.every((event) => JSON.stringify(event.metadata) === '{}'));
  process.stdout.write('QA authentication audit: MFA, logout and password reset events passed.\n');
} finally {
  await prisma.$disconnect();
}
