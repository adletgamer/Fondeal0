import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { AdminRateLimitExceeded, consumeAdminRateLimit } from '../src/lib/auth/security-rate-limit';

assertIsolatedAdminDatabase();
if (process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa') throw new Error('Neon QA branch required');

try {
  const key = `fdo:qa:concurrency:${randomUUID()}`;
  const now = Date.now();
  const settled = await Promise.allSettled(
    Array.from({ length: 5 }, () => consumeAdminRateLimit(key, 2, 60_000, now)),
  );
  assert.equal(settled.filter((result) => result.status === 'fulfilled').length, 2);
  assert.equal(
    settled.filter(
      (result) => result.status === 'rejected' && result.reason instanceof AdminRateLimitExceeded,
    ).length,
    3,
  );
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  assert.equal(row?.count, 3);
  await consumeAdminRateLimit(key, 2, 60_000, now + 60_001);
  const reset = await prisma.rateLimit.findUnique({ where: { key } });
  assert.equal(reset?.count, 1);
  await prisma.rateLimit.delete({ where: { key } });
  process.stdout.write('QA security controls: atomic distributed rate limit passed.\n');
} finally {
  await prisma.$disconnect();
}
