import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminEnv, capabilities, decisionWriterEnabled, separationMode } from './env';

describe('decisionWriterEnabled', () => {
  const isolated = {
    ADMIN_KYB_DECISIONS: 'record',
    ADMIN_KYB_DATA_SOURCE: 'database',
    ADMIN_AUTH_ENV: 'isolated-development',
    NODE_ENV: 'development',
  } as NodeJS.ProcessEnv;

  it('records decisions only on an isolated database with both opt-ins', () => {
    expect(decisionWriterEnabled(isolated)).toBe(true);
    expect(
      decisionWriterEnabled({
        ...isolated,
        ADMIN_AUTH_ENV: 'isolated-neon-qa',
      } as NodeJS.ProcessEnv),
    ).toBe(true);
    expect(capabilities(isolated).persistsDecisions).toBe(true);
  });

  it('stays off without either opt-in', () => {
    expect(
      decisionWriterEnabled({ ...isolated, ADMIN_KYB_DECISIONS: '' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      decisionWriterEnabled({ ...isolated, ADMIN_KYB_DATA_SOURCE: '' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(decisionWriterEnabled({ ...isolated, ADMIN_AUTH_ENV: '' } as NodeJS.ProcessEnv)).toBe(
      false,
    );
  });

  it('records on Vercel Production only with the pinned database and the admin role', () => {
    const HOST = 'ep-prod-example-a1b2c3d4.c-10.us-east-1.aws.neon.tech';
    const url = (host: string, user = 'fondealo_admin') =>
      `postgresql://${user}:not-a-real-password@${host}/neondb?sslmode=require`;
    const hosted = {
      ADMIN_KYB_DECISIONS: 'record',
      ADMIN_KYB_DATA_SOURCE: 'database',
      VERCEL_ENV: 'production',
      NODE_ENV: 'production',
      ADMIN_AUTH_URL: 'https://admin.fondealo.xyz',
      ADMIN_DATABASE_HOST: HOST,
      DATABASE_URL: url(HOST.replace('.', '-pooler.')),
      DATABASE_URL_UNPOOLED: url(HOST),
    } as NodeJS.ProcessEnv;
    expect(decisionWriterEnabled(hosted)).toBe(true);
    // Each guard alone switches it off.
    expect(decisionWriterEnabled({ ...hosted, ADMIN_KYB_DECISIONS: '' } as NodeJS.ProcessEnv)).toBe(
      false,
    );
    expect(
      decisionWriterEnabled({ ...hosted, ADMIN_AUTH_ENV: 'owner-ceremony' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(decisionWriterEnabled({ ...hosted, ADMIN_ENV: 'testnet' } as NodeJS.ProcessEnv)).toBe(
      false,
    );
    expect(
      decisionWriterEnabled({
        ...hosted,
        ADMIN_AUTH_URL: 'http://localhost:3001',
      } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      decisionWriterEnabled({
        ...hosted,
        DATABASE_URL_UNPOOLED: url(HOST, 'neondb_owner'),
      } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(decisionWriterEnabled({ ...hosted, VERCEL_ENV: 'preview' } as NodeJS.ProcessEnv)).toBe(
      false,
    );
  });

  it('never records on a Vercel preview or a misconfigured production, whatever else is set', () => {
    expect(decisionWriterEnabled({ ...isolated, VERCEL_ENV: 'preview' } as NodeJS.ProcessEnv)).toBe(
      false,
    );
    expect(
      decisionWriterEnabled({ ...isolated, VERCEL_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      decisionWriterEnabled({ ...isolated, NODE_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(
      decisionWriterEnabled({ ...isolated, ADMIN_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(capabilities({} as NodeJS.ProcessEnv).persistsDecisions).toBe(false);
    expect(capabilities(isolated).queuesPassportIssuance).toBe(false);
  });
});

afterEach(() => vi.unstubAllEnvs());

const env = (vars: Record<string, string>) => {
  for (const k of [
    'NODE_ENV',
    'ADMIN_ENV',
    'VERCEL_ENV',
    'ADMIN_SEPARATION_OF_DUTIES',
    'ADMIN_AUTH_ENV',
  ]) {
    vi.stubEnv(k, vars[k] ?? '');
  }
};

describe('adminEnv', () => {
  it('defaults to the strict policy on a production deployment', () => {
    env({ NODE_ENV: 'production', VERCEL_ENV: 'production' });
    expect(adminEnv()).toBe('production');
  });

  it('needs an explicit opt-in to use the Testnet policy on production', () => {
    env({ NODE_ENV: 'production', ADMIN_ENV: 'testnet' });
    expect(adminEnv()).toBe('testnet');
  });

  it('treats local development and Vercel previews as Testnet', () => {
    env({ NODE_ENV: 'development' });
    expect(adminEnv()).toBe('testnet');
    env({ NODE_ENV: 'production', VERCEL_ENV: 'preview' });
    expect(adminEnv()).toBe('testnet');
  });

  it('ignores unknown values', () => {
    env({ NODE_ENV: 'production', ADMIN_ENV: 'staging' });
    expect(adminEnv()).toBe('production');
  });
});

describe('separationMode', () => {
  it('is always enforced in production, whatever the variable says', () => {
    env({ NODE_ENV: 'production', ADMIN_ENV: 'production', ADMIN_SEPARATION_OF_DUTIES: 'solo' });
    expect(separationMode()).toBe('enforced');
  });

  it('defaults to enforced on Testnet; solo requires an explicit isolated local setting', () => {
    env({ NODE_ENV: 'development' });
    expect(separationMode()).toBe('enforced');
    env({ NODE_ENV: 'development', ADMIN_SEPARATION_OF_DUTIES: 'solo' });
    expect(separationMode()).toBe('enforced');
    env({
      NODE_ENV: 'development',
      ADMIN_SEPARATION_OF_DUTIES: 'solo',
      ADMIN_AUTH_ENV: 'isolated-development',
    });
    expect(separationMode()).toBe('solo');
  });
});
