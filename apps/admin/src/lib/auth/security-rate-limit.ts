import { randomUUID } from 'node:crypto';
import { prisma } from '@fondealo/database';

export class AdminRateLimitExceeded extends Error {
  constructor() {
    super('Too many requests');
    this.name = 'AdminRateLimitExceeded';
  }
}

/** A fixed-window counter shared by all Admin instances. Keys are internal IDs, never emails or tokens. */
export async function consumeAdminRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<void> {
  if (!key.startsWith('fdo:') || limit < 1 || windowMs < 1) {
    throw new Error('Invalid Admin rate limit configuration');
  }
  const windowStart = BigInt(now);
  const cutoff = BigInt(now - windowMs);
  const maxCount = limit + 1;
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "AdminAuthRateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${key}, 1, ${windowStart})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "AdminAuthRateLimit"."lastRequest" <= ${cutoff} THEN 1
        ELSE LEAST("AdminAuthRateLimit"."count" + 1, ${maxCount})
      END,
      "lastRequest" = CASE
        WHEN "AdminAuthRateLimit"."lastRequest" <= ${cutoff} THEN ${windowStart}
        ELSE "AdminAuthRateLimit"."lastRequest"
      END
    RETURNING "count"
  `;
  if (rows[0]?.count === undefined) throw new Error('Admin rate limit write failed');
  if (rows[0].count > limit) throw new AdminRateLimitExceeded();
}
