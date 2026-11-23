import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as database from '@fondealo/database';
import { authenticatedAdmin } from './session';
import { requireStaff } from './staff';
import { consumeAdminRateLimit } from './security-rate-limit';
import { inviteStaff, updateStaffAccess } from './staff-actions';

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@fondealo/database', async (importOriginal) => {
  const actual = await importOriginal<typeof database>();
  return { ...actual, prisma: { $transaction: vi.fn() } };
});
vi.mock('./invitations', () => ({
  assertIsolatedAdminDatabase: vi.fn(),
  assertIsolatedDevelopment: vi.fn(),
  invitationHash: vi.fn(),
}));
vi.mock('./staff-management', () => ({
  staffManagementMode: vi.fn(),
  staffInvitationMode: vi.fn(),
}));
vi.mock('./staff', () => ({ requireStaff: vi.fn() }));
vi.mock('./session', () => ({ authenticatedAdmin: vi.fn() }));
vi.mock('./security-rate-limit', () => ({ consumeAdminRateLimit: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

describe('staff management preconditions', () => {
  it('rejects a Reviewer before attempting an invitation', async () => {
    vi.mocked(requireStaff).mockRejectedValue(new Error('Denied'));
    await expect(inviteStaff(new FormData())).rejects.toThrow('Denied');
    expect(requireStaff).toHaveBeenCalledWith('staff.manage');
    expect(authenticatedAdmin).not.toHaveBeenCalled();
  });

  it('rejects an old session before changing permissions', async () => {
    vi.mocked(requireStaff).mockResolvedValue({ id: 'manager' } as never);
    vi.mocked(authenticatedAdmin).mockResolvedValue({
      staff: { id: 'manager' },
      session: { createdAt: new Date(Date.now() - 11 * 60 * 1000) },
    } as never);
    await expect(updateStaffAccess(new FormData())).rejects.toThrow('Vuelve a iniciar sesión');
  });

  it('changes another person’s role atomically, revokes sessions and writes an audit event', async () => {
    vi.mocked(requireStaff).mockResolvedValue({ id: 'manager', personId: 'person-a' } as never);
    vi.mocked(authenticatedAdmin).mockResolvedValue({
      staff: { id: 'manager' },
      session: { createdAt: new Date() },
    } as never);
    const current = {
      id: 'manager',
      personId: 'person-a',
      person: { status: 'Active' },
      roles: ['Admin'],
      status: 'Active',
    };
    const target = {
      id: 'target',
      personId: 'person-b',
      authUserId: 'user-b',
      authUser: { emailVerified: true },
      roles: ['Reviewer'],
      status: 'Active',
    };
    const update = vi.fn();
    const revoke = vi.fn();
    const audit = vi.fn();
    const fakeTx = {
      staffMember: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === 'manager' ? current : target,
        ),
        findMany: vi.fn(async () => [{ personId: 'person-a' }, { personId: 'person-c' }]),
        update,
      },
      session: { deleteMany: revoke },
      adminAuthAudit: { create: audit },
    };
    vi.mocked(database.prisma.$transaction).mockImplementation(async (callback) =>
      (callback as unknown as (client: typeof fakeTx) => Promise<void>)(fakeTx),
    );
    const form = new FormData();
    form.set('targetId', 'target');
    form.append('roles', 'Approver');
    form.set('status', 'Active');
    await updateStaffAccess(form);
    expect(consumeAdminRateLimit).toHaveBeenCalledWith('fdo:staff:access:manager', 10, 300000);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'target' },
      data: { roles: ['Approver'], status: 'Active' },
    });
    expect(revoke).toHaveBeenCalledWith({ where: { userId: 'user-b' } });
    expect(audit).toHaveBeenCalledWith({
      data: {
        authUserId: 'user-b',
        action: 'staff.access.changed',
        metadata: {
          actorStaffId: 'manager',
          targetStaffId: 'target',
          roles: ['Approver'],
          status: 'Active',
        },
      },
    });
  });
});
