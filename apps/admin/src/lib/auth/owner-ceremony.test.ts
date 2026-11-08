import { describe, expect, it } from 'vitest';
import { ceremonyConfirmationPhrase, ownerCeremonyTarget } from './owner-ceremony';

const HOST = 'ep-cool-name-a1b2c3.c-8.us-east-2.aws.neon.tech';
const POOLED = 'ep-cool-name-a1b2c3-pooler.c-8.us-east-2.aws.neon.tech';
const BRANCH = 'br-cold-star-abc123';

function env(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    ADMIN_AUTH_ENV: 'owner-ceremony',
    DATABASE_URL: `postgresql://u:p@${POOLED}/neondb?sslmode=require`,
    DATABASE_URL_UNPOOLED: `postgresql://u:p@${HOST}/neondb?sslmode=require`,
    ADMIN_CEREMONY_NEON_HOST: HOST,
    ADMIN_CEREMONY_NEON_PROJECT_ID: 'autumn-lab-12345678',
    ADMIN_CEREMONY_NEON_BRANCH_ID: BRANCH,
    ADMIN_AUTH_URL: 'https://admin.example.com',
    ADMIN_RESEND_API_KEY: 're_test',
    ADMIN_AUTH_FROM_EMAIL: 'admin@example.com',
    ADMIN_CEREMONY_CONFIRMATION: ceremonyConfirmationPhrase(BRANCH, 'admin.example.com'),
    ...overrides,
  } as unknown as NodeJS.ProcessEnv;
}

describe('Owner ceremony guard', () => {
  it('accepts a fully pinned hosted target and returns it for the audit trail', () => {
    expect(ownerCeremonyTarget(env())).toEqual({
      projectId: 'autumn-lab-12345678',
      branchId: BRANCH,
      host: HOST,
      originHost: 'admin.example.com',
    });
  });

  it.each([
    ['another mode', { ADMIN_AUTH_ENV: 'isolated-neon-qa' }],
    ['a hosted runtime', { VERCEL: '1' }],
    ['a CI runtime', { CI: 'true' }],
    [
      'a database on another endpoint',
      { DATABASE_URL_UNPOOLED: 'postgresql://u:p@ep-other-x1.c-8.us-east-2.aws.neon.tech/neondb' },
    ],
    [
      'a pooled URL that does not match the pinned host',
      { DATABASE_URL: 'postgresql://u:p@ep-other-x1-pooler.c-8.us-east-2.aws.neon.tech/neondb' },
    ],
    ['different database names', { DATABASE_URL: `postgresql://u:p@${POOLED}/other` }],
    ['a pin that is not a Neon endpoint', { ADMIN_CEREMONY_NEON_HOST: 'db.example.com' }],
    ['a missing project id', { ADMIN_CEREMONY_NEON_PROJECT_ID: undefined }],
    ['a branch id without the br- prefix', { ADMIN_CEREMONY_NEON_BRANCH_ID: 'main' }],
  ])('rejects %s', (_name, overrides) => {
    expect(() => ownerCeremonyTarget(env(overrides))).toThrow();
  });

  it.each([
    'http://admin.example.com',
    'https://localhost',
    'https://127.0.0.1',
    'https://admin.example.com/staff',
    'https://admin.example.com/?x=1',
    'https://user:pw@admin.example.com',
    'https://admin.example.com:8443',
    'https://intranet',
  ])('rejects the activation origin %s', (url) => {
    expect(() =>
      ownerCeremonyTarget(
        env({
          ADMIN_AUTH_URL: url,
          ADMIN_CEREMONY_CONFIRMATION: ceremonyConfirmationPhrase(BRANCH, new URL(url).hostname),
        }),
      ),
    ).toThrow();
  });

  it('requires mail delivery to be configured', () => {
    expect(() => ownerCeremonyTarget(env({ ADMIN_RESEND_API_KEY: undefined }))).toThrow(/delivery/);
    expect(() => ownerCeremonyTarget(env({ ADMIN_AUTH_FROM_EMAIL: undefined }))).toThrow(
      /delivery/,
    );
  });

  it('requires the exact written confirmation for this branch and origin', () => {
    expect(() => ownerCeremonyTarget(env({ ADMIN_CEREMONY_CONFIRMATION: undefined }))).toThrow(
      /confirmation/,
    );
    expect(() => ownerCeremonyTarget(env({ ADMIN_CEREMONY_CONFIRMATION: 'crear-owners' }))).toThrow(
      /confirmation/,
    );
    expect(() =>
      ownerCeremonyTarget(
        env({
          ADMIN_CEREMONY_CONFIRMATION: ceremonyConfirmationPhrase(
            'br-other-branch',
            'admin.example.com',
          ),
        }),
      ),
    ).toThrow(/confirmation/);
    expect(() =>
      ownerCeremonyTarget(
        env({
          ADMIN_CEREMONY_CONFIRMATION: ceremonyConfirmationPhrase(BRANCH, 'evil.example.com'),
        }),
      ),
    ).toThrow(/confirmation/);
  });
});
