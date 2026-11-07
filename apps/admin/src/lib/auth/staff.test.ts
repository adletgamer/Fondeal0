import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticatedAdmin } from './session';
import { getStaffSession, previewEnabled, requireStaff } from './staff';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('REDIRECT');
  },
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('./server', () => ({ adminAuthConfigured: () => true }));
vi.mock('./session', () => ({ authenticatedAdmin: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const active = (roles: string[]) => ({
  staff: {
    id: 'staff-1',
    personId: 'human-1',
    email: 'owner@example.invalid',
    roles,
    status: 'Active',
    authUser: { name: 'Owner' },
  },
  session: { id: 'session-1' },
});

describe('staff access', () => {
  it('never creates a fixture identity from Preview or Testnet', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.mocked(authenticatedAdmin).mockResolvedValue(null);
    expect(previewEnabled()).toBe(true);
    expect(await getStaffSession()).toBeNull();
    await expect(requireStaff()).rejects.toThrow('REDIRECT');
  });

  it('uses the verified database identity and current roles', async () => {
    vi.mocked(authenticatedAdmin).mockResolvedValue(active(['Owner']) as never);
    expect(await requireStaff('case.read')).toMatchObject({
      id: 'staff-1',
      personId: 'human-1',
      roles: ['Owner'],
      preview: true,
    });
  });

  it('denies a valid Reviewer session access to staff management', async () => {
    vi.mocked(authenticatedAdmin).mockResolvedValue(active(['Reviewer']) as never);
    await expect(requireStaff('staff.manage')).rejects.toThrow('NOT_FOUND');
  });
});
