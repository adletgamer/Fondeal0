import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertIsolatedAdminDatabase,
  assertIsolatedDevelopment,
  invitationHash,
  ownerEmails,
} from './invitations';

afterEach(() => vi.unstubAllEnvs());

describe('Owner bootstrap boundary', () => {
  it('requires two different configured addresses', () => {
    expect(ownerEmails('First@Example.com,second@example.com')).toEqual([
      'first@example.com',
      'second@example.com',
    ]);
    expect(() => ownerEmails('one@example.com,ONE@example.com')).toThrow();
    expect(() => ownerEmails('one@example.com')).toThrow();
  });

  it('stores only a digest of a one-time token', () => {
    const token = 'local-test-token';
    expect(invitationHash(token)).toBe(createHash('sha256').update(token).digest('hex'));
    expect(invitationHash(token)).not.toContain(token);
  });

  it('rejects a hosted database for the bootstrap CLI', () => {
    vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-development');
    vi.stubEnv('DATABASE_URL', 'postgresql://example.invalid/test');
    vi.stubEnv('DATABASE_URL_UNPOOLED', 'postgresql://example.invalid/test');
    vi.stubEnv('ADMIN_AUTH_URL', 'http://localhost:3001');
    expect(() => assertIsolatedDevelopment()).toThrow('local PostgreSQL');
  });

  it('keeps staff revocation independent of mail and rejects mismatched local databases', () => {
    vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-development');
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost:51244/qa');
    vi.stubEnv('DATABASE_URL_UNPOOLED', 'postgresql://localhost:51244/qa');
    vi.stubEnv('ADMIN_AUTH_URL', 'http://localhost:3001');
    vi.stubEnv('ADMIN_RESEND_API_KEY', '');
    expect(assertIsolatedAdminDatabase).not.toThrow();
    expect(assertIsolatedDevelopment).toThrow('delivery');
    vi.stubEnv('DATABASE_URL_UNPOOLED', 'postgresql://localhost:51245/other');
    expect(assertIsolatedAdminDatabase).toThrow('same local database');
  });
});
