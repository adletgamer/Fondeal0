import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { prisma } from '@fondealo/database';
import { hashPassword } from './password';
import { sendAdminMail } from './mail';
import { ownerCeremonyTarget, type OwnerCeremonyTarget } from './owner-ceremony';

const INVITE_MS = 60 * 60 * 1000;

export function ownerEmails(value: string | undefined): [string, string] {
  const emails = value?.split(',').map((email) => email.trim().toLowerCase()) ?? [];
  if (
    emails.length !== 2 ||
    emails[0] === emails[1] ||
    emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new Error('Exactly two distinct Owner emails are required');
  }
  return [emails[0]!, emails[1]!];
}

export function invitationHash(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function newInvitation() {
  const token = randomBytes(48).toString('base64url');
  return { token, tokenHash: invitationHash(token), expiresAt: new Date(Date.now() + INVITE_MS) };
}

/** Privileged Admin mutations in this increment are local only. */
export function assertIsolatedAdminDatabase(): void {
  const urls = [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED];
  if (urls.some((raw) => !raw)) throw new Error('Admin database URLs are required');
  const [pooled, direct] = urls.map((raw) => new URL(raw!));
  if (pooled!.pathname !== direct!.pathname) {
    throw new Error('Admin database URLs must identify the same local database');
  }
  if (process.env.ADMIN_AUTH_ENV === 'isolated-development') {
    if (
      pooled!.host !== direct!.host ||
      !['localhost', '127.0.0.1', '::1'].includes(direct!.hostname)
    ) {
      throw new Error('Admin operation requires local PostgreSQL');
    }
  } else if (process.env.ADMIN_AUTH_ENV === 'isolated-neon-qa') {
    const expected = process.env.ADMIN_QA_NEON_HOST;
    if (
      !expected?.startsWith('ep-') ||
      !expected.endsWith('.neon.tech') ||
      !process.env.ADMIN_QA_NEON_PROJECT_ID ||
      !process.env.ADMIN_QA_NEON_BRANCH_ID?.startsWith('br-') ||
      direct!.hostname !== expected ||
      pooled!.hostname !== expected.replace('.c-', '-pooler.c-')
    )
      throw new Error('Admin operation requires the pinned Neon QA branch');
  } else {
    throw new Error('Admin operation requires isolated Development');
  }
  if (!process.env.ADMIN_AUTH_URL || new URL(process.env.ADMIN_AUTH_URL).hostname !== 'localhost') {
    throw new Error('Admin operation requires a local origin');
  }
}

export function assertIsolatedDevelopment(): void {
  assertIsolatedAdminDatabase();
  if (!process.env.ADMIN_RESEND_API_KEY || !process.env.ADMIN_AUTH_FROM_EMAIL) {
    throw new Error('Admin invitation delivery is not configured');
  }
}

/**
 * Owner bootstrap and reissue run either in isolated development or in the
 * explicit, fully pinned hosted ceremony. The target is re-validated here, so a
 * caller cannot reach the hosted database by skipping the guard.
 */
function ownerOperationTarget(): OwnerCeremonyTarget | null {
  if (process.env.ADMIN_AUTH_ENV === 'owner-ceremony') return ownerCeremonyTarget();
  assertIsolatedDevelopment();
  return null;
}

function ceremonyMetadata(target: OwnerCeremonyTarget | null) {
  return target
    ? {
        mode: 'owner-ceremony',
        projectId: target.projectId,
        branchId: target.branchId,
        host: target.host,
        originHost: target.originHost,
      }
    : {};
}

const OWNER_INVITE_SUBJECT = 'Activar acceso Owner de Fondealo Admin';

/** Delivery outcome per Owner account. Never carries addresses or links. */
export type OwnerDelivery = { account: number; delivered: boolean };

/**
 * Sends one Owner link and audits the outcome. A failure is recorded and
 * reported, never thrown, so one bad delivery cannot strand the other account;
 * the operator recovers with `auth:reissue:owners`.
 */
async function deliverOwnerInvite(args: {
  account: number;
  authUserId: string;
  email: string;
  token: string;
  sentAction: 'owner.invitation.sent' | 'owner.invitation.reissued';
  target: OwnerCeremonyTarget | null;
  deliver: typeof sendAdminMail;
}): Promise<OwnerDelivery> {
  const url = new URL('/activate', process.env.ADMIN_AUTH_URL!);
  url.searchParams.set('token', args.token);
  let failure: string | null = null;
  try {
    await args.deliver(args.email, OWNER_INVITE_SUBJECT, url.toString());
  } catch (error) {
    failure = error instanceof Error ? error.message : 'unknown';
  }
  await prisma.adminAuthAudit.create({
    data: {
      authUserId: args.authUserId,
      action: failure ? 'owner.invitation.delivery_failed' : args.sentAction,
      metadata: {
        ...ceremonyMetadata(args.target),
        account: args.account,
        ...(failure ? { reason: failure.slice(0, 120) } : {}),
      },
    },
  });
  return { account: args.account, delivered: failure === null };
}

/**
 * Concurrent attempts race on AdminBootstrap.id=1; only one can create Owners.
 * Mail goes out only after the transaction commits, so a delivery failure
 * leaves both Owners pending (Suspended, unverified, invitation unconsumed)
 * and recoverable through `reissuePendingOwnerInvites`, never duplicated.
 */
export async function bootstrapOwners(
  emails: [string, string],
  deliver: typeof sendAdminMail = sendAdminMail,
): Promise<OwnerDelivery[]> {
  const target = ownerOperationTarget();
  const invitations = emails.map(() => newInvitation());
  const authUserIds = emails.map(() => randomUUID());
  await prisma.$transaction(async (tx) => {
    if (await tx.adminBootstrap.findUnique({ where: { id: 1 } })) {
      throw new Error('Owners have already been bootstrapped');
    }
    if (await tx.staffMember.count({ where: { roles: { has: 'Owner' } } })) {
      throw new Error('Owner records already exist');
    }
    await tx.adminBootstrap.create({ data: { id: 1 } });
    // One human, two accounts: both Owners share this AdminPerson.
    const person = await tx.adminPerson.create({ data: {} });
    for (let i = 0; i < emails.length; i++) {
      const email = emails[i]!;
      const invitation = invitations[i]!;
      const authUserId = authUserIds[i]!;
      await tx.user.create({
        data: { id: authUserId, name: 'Owner', email, emailVerified: false },
      });
      await tx.staffMember.create({
        data: {
          authUserId,
          personId: person.id,
          email,
          roles: ['Owner'],
          status: 'Suspended',
        },
      });
      await tx.adminInvitation.create({
        data: {
          authUserId,
          tokenHash: invitation.tokenHash,
          expiresAt: invitation.expiresAt,
        },
      });
    }
    await tx.adminAuthAudit.create({
      data: { action: 'owner.bootstrap', metadata: ceremonyMetadata(target) },
    });
  });

  const results: OwnerDelivery[] = [];
  for (let i = 0; i < emails.length; i++) {
    results.push(
      await deliverOwnerInvite({
        account: i + 1,
        authUserId: authUserIds[i]!,
        email: emails[i]!,
        token: invitations[i]!.token,
        sentAction: 'owner.invitation.sent',
        target,
        deliver,
      }),
    );
  }
  return results;
}

/**
 * Reissues only existing pending invitations after delivery failure or expiry.
 * It never creates people, accounts or roles: it rotates the token of each
 * Owner that has not activated yet, which also voids any earlier link.
 */
export async function reissuePendingOwnerInvites(
  emails: [string, string],
  deliver: typeof sendAdminMail = sendAdminMail,
): Promise<OwnerDelivery[]> {
  const target = ownerOperationTarget();
  if (!(await prisma.adminBootstrap.findUnique({ where: { id: 1 } }))) {
    throw new Error('Owners have not been bootstrapped');
  }
  const owners = await prisma.staffMember.findMany({
    where: { roles: { has: 'Owner' } },
    include: { authUser: true },
    orderBy: { createdAt: 'asc' },
  });
  if (
    owners.length !== 2 ||
    owners.some((owner) => !owner.personId) ||
    owners[0]!.personId !== owners[1]!.personId ||
    owners.some((owner) => !owner.authUserId || !emails.includes(owner.email))
  ) {
    throw new Error('Owner identity does not match bootstrap configuration');
  }
  const results: OwnerDelivery[] = [];
  for (const owner of owners) {
    if (owner.status !== 'Suspended' || !owner.authUserId || owner.authUser?.emailVerified)
      continue;
    const invitation = newInvitation();
    const updated = await prisma.adminInvitation.updateMany({
      where: { authUserId: owner.authUserId, consumedAt: null },
      data: { tokenHash: invitation.tokenHash, expiresAt: invitation.expiresAt },
    });
    if (updated.count !== 1) throw new Error('Pending Owner invitation is missing');
    results.push(
      await deliverOwnerInvite({
        account: emails.indexOf(owner.email) + 1,
        authUserId: owner.authUserId,
        email: owner.email,
        token: invitation.token,
        sentAction: 'owner.invitation.reissued',
        target,
        deliver,
      }),
    );
  }
  return results;
}

export async function activateInvitation(token: string, password: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{64}$/.test(token) || password.length < 12 || password.length > 128) {
    return false;
  }
  const digest = invitationHash(token);
  const passwordDigest = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    const invitation = await tx.adminInvitation.findUnique({ where: { tokenHash: digest } });
    if (!invitation || invitation.consumedAt || invitation.expiresAt <= new Date()) return false;
    const staff = await tx.staffMember.findUnique({
      where: { authUserId: invitation.authUserId },
      include: { person: true },
    });
    if (!staff || staff.status !== 'Suspended' || staff.person?.status !== 'Active') return false;
    const consumed = await tx.adminInvitation.updateMany({
      where: { id: invitation.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) return false;
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: invitation.authUserId,
        providerId: 'credential',
        userId: invitation.authUserId,
        password: passwordDigest,
      },
    });
    await tx.user.update({
      where: { id: invitation.authUserId },
      data: { emailVerified: true },
    });
    await tx.staffMember.update({ where: { id: staff.id }, data: { status: 'Active' } });
    await tx.adminAuthAudit.create({
      data: { authUserId: invitation.authUserId, action: 'staff.invitation.activated' },
    });
    return true;
  });
}
