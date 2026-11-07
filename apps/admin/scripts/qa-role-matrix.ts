import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { prisma, StaffRole } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { hashPassword } from '../src/lib/auth/password';
import { fixtureCases } from '../src/lib/fixtures/cases';

assertIsolatedAdminDatabase();
if (process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa') throw new Error('Neon QA branch required');
const base = process.env.ADMIN_AUTH_URL;
if (!base || new URL(base).hostname !== 'localhost') throw new Error('Local Admin URL required');
const localBase: string = base;
const password = randomBytes(32).toString('base64url');
const hash = await hashPassword(password);
const caseId = fixtureCases(new Date())[0]?.id;
assert(caseId);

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

class BrowserSession {
  private cookies = new Map<string, string>();
  async request(path: string, body?: unknown, origin = localBase): Promise<Response> {
    const response = await fetch(new URL(path, localBase), {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'manual',
      headers: {
        origin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const setCookie of response.headers.getSetCookie()) {
      const [pair] = setCookie.split(';');
      if (!pair) continue;
      const index = pair.indexOf('=');
      if (index > 0) this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return response;
  }
}

async function createSynthetic(role: StaffRole) {
  const email = `qa-${role.toLowerCase()}-${randomUUID()}@example.invalid`;
  const authUserId = randomUUID();
  const staff = await prisma.$transaction(async (tx) => {
    const person = await tx.adminPerson.create({ data: {} });
    await tx.user.create({
      data: { id: authUserId, name: `QA ${role}`, email, emailVerified: true },
    });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: authUserId,
        providerId: 'credential',
        userId: authUserId,
        password: hash,
      },
    });
    return tx.staffMember.create({
      data: { authUserId, personId: person.id, email, roles: [role], status: 'Active' },
    });
  });
  return { email, staff };
}

async function signInAndEnroll(email: string) {
  const browser = new BrowserSession();
  const login = await browser.request('/api/auth/sign-in/email', { email, password });
  assert.equal(login.status, 200, `${email}: login ${login.status}`);
  const data = (await login.json()) as { twoFactorRedirect?: boolean };
  assert(!data.twoFactorRedirect);
  assert.equal((await browser.request('/account')).status, 307);
  const enrollment = await browser.request('/api/auth/two-factor/enable', {
    password,
    method: 'totp',
  });
  assert.equal(enrollment.status, 200);
  const setup = (await enrollment.json()) as { totpURI: string };
  const verify = await browser.request('/api/auth/two-factor/verify-totp', {
    code: totpFromURI(setup.totpURI),
    trustDevice: false,
  });
  assert.equal(verify.status, 200);
  return browser;
}

try {
  const anonymous = new BrowserSession();
  for (const path of ['/', `/cases/${caseId}`, '/staff', '/audit', '/account']) {
    assert.equal((await anonymous.request(path)).status, 307, `anonymous ${path}`);
  }
  assert.equal((await anonymous.request('/api/internal/stellar-indexer', {})).status, 401);

  const cases = [
    {
      role: StaffRole.Reviewer,
      allowed: ['/', `/cases/${caseId}`, '/account'],
      denied: ['/staff', '/audit'],
    },
    {
      role: StaffRole.Approver,
      allowed: ['/', `/cases/${caseId}`, '/account'],
      denied: ['/staff', '/audit'],
    },
    {
      role: StaffRole.Admin,
      allowed: ['/staff', '/audit', '/account'],
      denied: ['/', `/cases/${caseId}`],
    },
  ];
  for (const matrix of cases) {
    const { email, staff } = await createSynthetic(matrix.role);
    const browser = await signInAndEnroll(email);
    for (const path of matrix.allowed) {
      assert.equal((await browser.request(path)).status, 200, `${matrix.role} ${path}`);
    }
    for (const path of matrix.denied) {
      assert.equal((await browser.request(path)).status, 404, `${matrix.role} ${path}`);
    }
    if (matrix.role === StaffRole.Reviewer) {
      await prisma.staffMember.update({ where: { id: staff.id }, data: { status: 'Suspended' } });
      assert.equal((await browser.request('/account')).status, 307);
    }
    if (matrix.role === StaffRole.Admin) {
      assert.equal((await browser.request('/api/auth/sign-out', {})).status, 200);
      assert.equal((await browser.request('/staff')).status, 307);
    }
  }
  const invalidOrigin = await anonymous.request(
    '/api/auth/sign-in/email',
    { email: 'missing@example.invalid', password },
    'https://attacker.example',
  );
  assert.equal(invalidOrigin.status, 403);
  process.stdout.write(
    'QA role matrix: Reviewer, Approver and Admin route permissions, suspended session, logout and origin check passed.\n',
  );
} finally {
  await prisma.$disconnect();
}
