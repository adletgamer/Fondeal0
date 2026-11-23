import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  staffInvitationMode,
  staffManagementAvailable,
  staffManagementMode,
} from './staff-management';

const hosted = {
  ADMIN_STAFF_MANAGEMENT: 'hosted',
  VERCEL_ENV: 'production',
  ADMIN_AUTH_URL: 'https://admin.example.com',
  DATABASE_URL: 'postgresql://u:p@ep-x-pooler.c-1.neon.tech/neondb?sslmode=require',
  DATABASE_URL_UNPOOLED: 'postgresql://u:p@ep-x.c-1.neon.tech/neondb?sslmode=require',
  ADMIN_RESEND_API_KEY: 're_test',
  ADMIN_AUTH_FROM_EMAIL: 'admin@example.com',
};
const env = (over: Record<string, string | undefined> = {}) =>
  ({ ...hosted, ...over }) as unknown as NodeJS.ProcessEnv;

afterEach(() => vi.unstubAllEnvs());

describe('hosted staff management', () => {
  it('is allowed on Vercel Production only with the explicit flag and a public https origin', () => {
    expect(staffManagementMode(env())).toBe('hosted');
    expect(staffInvitationMode(env())).toBe('hosted');
  });

  it('never runs on previews or development deployments', () => {
    for (const VERCEL_ENV of ['preview', 'development', undefined]) {
      expect(() => staffManagementMode(env({ VERCEL_ENV }))).toThrow('Vercel Production');
    }
  });

  it('refuses operator modes, non-public origins and mismatched databases', () => {
    expect(() => staffManagementMode(env({ ADMIN_AUTH_ENV: 'owner-ceremony' }))).toThrow(
      'operator mode',
    );
    for (const ADMIN_AUTH_URL of [
      'http://admin.example.com',
      'https://localhost',
      'https://10.0.0.1',
      'https://admin.example.com/panel',
      'https://admin.example.com:8443',
      undefined,
    ]) {
      expect(() => staffManagementMode(env({ ADMIN_AUTH_URL }))).toThrow('public https origin');
    }
    expect(() =>
      staffManagementMode(
        env({ DATABASE_URL_UNPOOLED: 'postgresql://u:p@ep-x.c-1.neon.tech/otherdb' }),
      ),
    ).toThrow('same database');
  });

  it('needs mail for invitations but not for role changes', () => {
    const noMail = env({ ADMIN_RESEND_API_KEY: '' });
    expect(staffManagementMode(noMail)).toBe('hosted');
    expect(() => staffInvitationMode(noMail)).toThrow('delivery');
    expect(staffManagementAvailable(noMail)).toEqual({ manage: true, invite: false });
  });

  it('without the flag, falls back to the isolated-only guard (hosted DB stays read-only)', () => {
    vi.stubEnv('ADMIN_AUTH_ENV', '');
    vi.stubEnv('DATABASE_URL', hosted.DATABASE_URL);
    vi.stubEnv('DATABASE_URL_UNPOOLED', hosted.DATABASE_URL_UNPOOLED);
    vi.stubEnv('ADMIN_AUTH_URL', hosted.ADMIN_AUTH_URL);
    const off = env({ ADMIN_STAFF_MANAGEMENT: undefined });
    expect(() => staffManagementMode(off)).toThrow('isolated Development');
    expect(staffManagementAvailable(off)).toEqual({ manage: false, invite: false });
  });

  it('keeps isolated invitations on a local origin', () => {
    vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-development');
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost:5432/qa');
    vi.stubEnv('DATABASE_URL_UNPOOLED', 'postgresql://localhost:5432/qa');
    vi.stubEnv('ADMIN_AUTH_URL', 'http://localhost:3001');
    const local = {
      ...process.env,
      ADMIN_RESEND_API_KEY: 're_test',
      ADMIN_AUTH_FROM_EMAIL: 'a@example.com',
    } as NodeJS.ProcessEnv;
    expect(staffInvitationMode(local)).toBe('isolated');
  });
});
