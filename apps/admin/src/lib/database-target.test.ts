import { describe, expect, it } from 'vitest';
import {
  assertProductionDatabase,
  PREVIEW_DATABASE_ENDPOINTS,
  productionDatabaseError,
} from './database-target';

const HOST = 'ep-prod-example-a1b2c3d4.c-10.us-east-1.aws.neon.tech';
const POOLED = 'ep-prod-example-a1b2c3d4-pooler.c-10.us-east-1.aws.neon.tech';
const url = (host: string, user = 'fondealo_admin', db = 'neondb') =>
  `postgresql://${user}:not-a-real-password@${host}/${db}?sslmode=require`;

const production = (over: Record<string, string | undefined> = {}) => ({
  VERCEL_ENV: 'production',
  DATABASE_URL: url(POOLED),
  DATABASE_URL_UNPOOLED: url(HOST),
  ADMIN_DATABASE_HOST: HOST,
  ...over,
});

describe('production database guard (ADR-0017)', () => {
  it('accepts the pinned production host with the admin role', () => {
    expect(productionDatabaseError(production())).toBeNull();
    expect(() => assertProductionDatabase(production())).not.toThrow();
  });

  it.each(PREVIEW_DATABASE_ENDPOINTS)(
    'refuses to start against the preview database endpoint %s, even when pinned',
    (endpoint) => {
      const host = `${endpoint}.c-15.us-east-1.aws.neon.tech`;
      const pooled = `${endpoint}-pooler.c-15.us-east-1.aws.neon.tech`;
      const env = production({
        DATABASE_URL: url(pooled),
        DATABASE_URL_UNPOOLED: url(host),
        ADMIN_DATABASE_HOST: host,
      });
      expect(productionDatabaseError(env)).toBe(
        'The production Admin cannot run against the preview database',
      );
      expect(() => assertProductionDatabase(env)).toThrow(/refusing to start/);
    },
  );

  it('refuses when only the pooled URL points at the preview database', () => {
    const env = production({
      DATABASE_URL: url('ep-frosty-king-bbse6niq-pooler.c-15.us-east-1.aws.neon.tech'),
    });
    expect(productionDatabaseError(env)).not.toBeNull();
  });

  it('requires the pin, and a direct host rather than the pooler', () => {
    expect(productionDatabaseError(production({ ADMIN_DATABASE_HOST: undefined }))).toMatch(
      /ADMIN_DATABASE_HOST/,
    );
    expect(productionDatabaseError(production({ ADMIN_DATABASE_HOST: POOLED }))).toMatch(
      /ADMIN_DATABASE_HOST/,
    );
    expect(productionDatabaseError(production({ ADMIN_DATABASE_HOST: 'localhost' }))).toMatch(
      /ADMIN_DATABASE_HOST/,
    );
  });

  it('refuses a database other than the pinned one', () => {
    const other = 'ep-other-thing-zzzz9999.c-10.us-east-1.aws.neon.tech';
    expect(productionDatabaseError(production({ DATABASE_URL_UNPOOLED: url(other) }))).toBe(
      'Admin database URLs do not match the pinned production host',
    );
    expect(productionDatabaseError(production({ DATABASE_URL: url(HOST) }))).toBe(
      'Admin database URLs do not match the pinned production host',
    );
  });

  it('refuses the database owner or any role other than fondealo_admin', () => {
    for (const user of ['neondb_owner', 'fondealo_waitlist_reader', '']) {
      const env = production({
        DATABASE_URL: url(POOLED, user),
        DATABASE_URL_UNPOOLED: url(HOST, user),
      });
      expect(productionDatabaseError(env)).toMatch(/fondealo_admin role/);
    }
    expect(
      productionDatabaseError(production({ DATABASE_URL_UNPOOLED: url(HOST, 'neondb_owner') })),
    ).toMatch(/fondealo_admin role/);
  });

  it('refuses missing, malformed or mismatched URLs', () => {
    expect(productionDatabaseError(production({ DATABASE_URL: undefined }))).toMatch(/missing/);
    expect(productionDatabaseError(production({ DATABASE_URL_UNPOOLED: 'not a url' }))).toMatch(
      /missing/,
    );
    expect(
      productionDatabaseError(production({ DATABASE_URL: `https://${POOLED}/neondb` })),
    ).toMatch(/missing/);
    expect(
      productionDatabaseError(
        production({ DATABASE_URL_UNPOOLED: url(HOST, 'fondealo_admin', 'other') }),
      ),
    ).toMatch(/same database/);
  });

  it('refuses URL parameters that can redirect the connection', () => {
    for (const extra of [
      'host=ep-other-9999.c-1.aws.neon.tech',
      'options=-c%20role%3Dx',
      'user=neondb_owner',
    ]) {
      expect(productionDatabaseError(production({ DATABASE_URL: `${url(POOLED)}&${extra}` }))).toBe(
        'Admin database URLs carry an unexpected parameter',
      );
    }
    expect(
      productionDatabaseError(production({ DATABASE_URL: `${url(POOLED)}&connect_timeout=15` })),
    ).toBeNull();
  });

  it('returns a message, not a crash, for a malformed percent-escape in the user', () => {
    const env = production({ DATABASE_URL: `postgresql://%zz:x@${POOLED}/neondb` });
    expect(productionDatabaseError(env)).toMatch(/fondealo_admin role/);
  });

  it('fails closed on Vercel when the environment name is missing', () => {
    expect(productionDatabaseError({ VERCEL: '1' })).toMatch(/VERCEL_ENV/);
    expect(productionDatabaseError({ VERCEL: '1', VERCEL_ENV: 'preview' })).toBeNull();
  });

  it('never puts a host or credential in the error', () => {
    const message = productionDatabaseError(
      production({ DATABASE_URL_UNPOOLED: url('ep-other-thing-zzzz9999.c-1.aws.neon.tech') }),
    );
    expect(message).not.toMatch(/ep-|password|neon\.tech/);
  });

  it.each([undefined, 'preview', 'development'])(
    'does not apply outside Vercel Production (VERCEL_ENV=%s)',
    (vercelEnv) => {
      expect(
        productionDatabaseError({
          VERCEL_ENV: vercelEnv,
          DATABASE_URL: 'postgresql://postgres@localhost:5432/dev',
        }),
      ).toBeNull();
    },
  );
});
