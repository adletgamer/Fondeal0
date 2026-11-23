import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const base = process.env.ADMIN_QA_BASE_URL;
const email = process.env.ADMIN_QA_EMAIL;
const password = process.env.ADMIN_QA_PASSWORD;
if (!base || new URL(base).hostname !== 'localhost' || !email || !password) {
  throw new Error('QA requires a local Admin URL and an isolated synthetic account');
}
const localBase: string = base;

const cookies = new Map<string, string>();
async function request(path: string, body?: unknown): Promise<Response> {
  const response = await fetch(new URL(path, localBase), {
    method: body === undefined ? 'GET' : 'POST',
    redirect: 'manual',
    headers: {
      origin: localBase,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  for (const setCookie of response.headers.getSetCookie()) {
    const [pair] = setCookie.split(';');
    if (!pair) continue;
    const separator = pair.indexOf('=');
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
  return response;
}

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

const anonymous = await request('/staff');
assert.equal(anonymous.status, 307);
const signIn = await request('/api/auth/sign-in/email', { email, password });
assert.equal(signIn.status, 200);
const result = (await signIn.json()) as { twoFactorRedirect?: boolean };
if (result.twoFactorRedirect)
  throw new Error('Use an isolated synthetic account without enrolled TOTP');
assert.equal((await request('/account')).status, 307);
const enable = await request('/api/auth/two-factor/enable', { password, method: 'totp' });
assert.equal(enable.status, 200);
const setup = (await enable.json()) as { totpURI: string };
assert(setup.totpURI);
const verified = await request('/api/auth/two-factor/verify-totp', {
  code: totpFromURI(setup.totpURI),
  trustDevice: false,
});
assert.equal(verified.status, 200);

for (const path of ['/account', '/', '/staff', '/audit']) {
  const response = await request(path);
  assert.equal(response.status, 200, `${path}: ${response.status}`);
}
const fake = await fetch(new URL('/staff', localBase), {
  redirect: 'manual',
  headers: { cookie: 'fdo-admin.session_token=fake' },
});
assert.equal(fake.status, 307);
process.stdout.write(
  'QA routes: anonymous and forged cookie denied; TOTP Owner access to account, KYB fixtures, staff and audit passed.\n',
);
