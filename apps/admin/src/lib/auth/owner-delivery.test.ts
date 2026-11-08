import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = {
  id?: string;
  roles?: string[];
  authUserId?: string | null;
  personId?: string | null;
  status?: string;
  email?: string;
  emailVerified?: boolean;
  tokenHash?: string;
  consumedAt?: Date | null;
  action?: string;
  [key: string]: unknown;
};
type Args = { data: Row; where?: Row };
const db = vi.hoisted(() => ({
  bootstrap: [] as Row[],
  people: [] as Row[],
  users: [] as Row[],
  staff: [] as Row[],
  invitations: [] as Row[],
  audit: [] as Row[],
}));

vi.mock('@fondealo/database', () => {
  let seq = 0;
  const id = () => `id-${++seq}`;
  const client: Record<string, unknown> = {
    adminBootstrap: {
      findUnique: async () => db.bootstrap[0] ?? null,
      create: async ({ data }: Args) => (db.bootstrap.push(data), data),
    },
    adminPerson: {
      create: async () => {
        const row = { id: id(), status: 'Active' };
        db.people.push(row);
        return row;
      },
    },
    user: { create: async ({ data }: Args) => (db.users.push({ ...data }), data) },
    staffMember: {
      count: async () => db.staff.filter((s) => (s.roles ?? []).includes('Owner')).length,
      create: async ({ data }: Args) => {
        const row = { id: id(), createdAt: new Date(Date.now() + db.staff.length), ...data };
        db.staff.push(row);
        return row;
      },
      findMany: async () =>
        db.staff
          .filter((s) => (s.roles ?? []).includes('Owner'))
          .map((s) => ({ ...s, authUser: db.users.find((u) => u.id === s.authUserId) ?? null })),
    },
    adminInvitation: {
      create: async ({ data }: Args) => (db.invitations.push({ consumedAt: null, ...data }), data),
      updateMany: async ({ where, data }: Args) => {
        const rows = db.invitations.filter(
          (i) => i.authUserId === where?.authUserId && i.consumedAt === null,
        );
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      },
    },
    adminAuthAudit: { create: async ({ data }: Args) => (db.audit.push(data), data) },
  };
  client.$transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(client);
  return { prisma: client };
});

const { bootstrapOwners, reissuePendingOwnerInvites } = await import('./invitations');

const EMAILS: [string, string] = ['owner.one@example.com', 'owner.two@example.com'];
const ok = vi.fn(async () => {});
const failFor = (bad: string) =>
  vi.fn(async (to: string) => {
    if (to === bad) throw new Error('Admin mail delivery failed (HTTP 422)');
  });
const actions = () => db.audit.map((a) => a.action);

beforeEach(() => {
  for (const rows of Object.values(db)) rows.length = 0;
  vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-development');
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost:5432/qa');
  vi.stubEnv('DATABASE_URL_UNPOOLED', 'postgresql://localhost:5432/qa');
  vi.stubEnv('ADMIN_AUTH_URL', 'http://localhost:3001');
  vi.stubEnv('ADMIN_RESEND_API_KEY', 're_test');
  vi.stubEnv('ADMIN_AUTH_FROM_EMAIL', 'admin@example.com');
});

describe('Owner bootstrap when mail fails after commit', () => {
  it('creates one person with two Owner accounts and still tries the second email', async () => {
    const deliver = failFor(EMAILS[0]);
    const results = await bootstrapOwners(EMAILS, deliver);
    expect(results).toEqual([
      { account: 1, delivered: false },
      { account: 2, delivered: true },
    ]);
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(db.people).toHaveLength(1);
    expect(db.staff).toHaveLength(2);
    expect(new Set(db.staff.map((s) => s.personId)).size).toBe(1);
    expect(db.staff.every((s) => s.status === 'Suspended')).toBe(true);
    expect(actions()).toEqual([
      'owner.bootstrap',
      'owner.invitation.delivery_failed',
      'owner.invitation.sent',
    ]);
    // Audit never stores addresses or links.
    expect(JSON.stringify(db.audit)).not.toMatch(/@example\.com|token=/);
  });

  it('recovers through reissue without duplicating Owners when both emails fail', async () => {
    const bad = vi.fn(async () => {
      throw new Error('Admin mail delivery failed (HTTP 403)');
    });
    expect((await bootstrapOwners(EMAILS, bad)).every((r) => !r.delivered)).toBe(true);
    const before = db.invitations.map((i) => i.tokenHash);

    await expect(bootstrapOwners(EMAILS, ok)).rejects.toThrow('already been bootstrapped');

    const results = await reissuePendingOwnerInvites(EMAILS, ok);
    expect(results.map((r) => r.delivered)).toEqual([true, true]);
    expect(db.people).toHaveLength(1);
    expect(db.staff).toHaveLength(2);
    expect(db.invitations).toHaveLength(2);
    // Old links are void: every pending token was rotated.
    db.invitations.forEach((inv, i) => expect(inv.tokenHash).not.toBe(before[i]));
    expect(actions().filter((a) => a === 'owner.invitation.reissued')).toHaveLength(2);
  });

  it('reissues only for the Owner account that has not activated', async () => {
    await bootstrapOwners(EMAILS, ok);
    const first = db.staff[0]!;
    first.status = 'Active';
    db.users.find((u) => u.id === first.authUserId)!.emailVerified = true;
    db.invitations.find((i) => i.authUserId === first.authUserId)!.consumedAt = new Date();
    const deliver = vi.fn(async () => {});
    const results = await reissuePendingOwnerInvites(EMAILS, deliver);
    expect(results).toEqual([{ account: 2, delivered: true }]);
    expect(deliver).toHaveBeenCalledWith(EMAILS[1], expect.any(String), expect.any(String));
  });

  it('refuses to reissue before bootstrap or when the accounts are not one person', async () => {
    await expect(reissuePendingOwnerInvites(EMAILS, ok)).rejects.toThrow('not been bootstrapped');
    await bootstrapOwners(EMAILS, ok);
    db.staff[1]!.personId = null;
    await expect(reissuePendingOwnerInvites(EMAILS, ok)).rejects.toThrow('does not match');
    db.staff[0]!.personId = null;
    await expect(reissuePendingOwnerInvites(EMAILS, ok)).rejects.toThrow('does not match');
  });

  it('refuses to reissue for addresses other than the bootstrapped pair', async () => {
    await bootstrapOwners(EMAILS, ok);
    await expect(
      reissuePendingOwnerInvites(['owner.one@example.com', 'intruder@example.com'], ok),
    ).rejects.toThrow('does not match');
  });
});
