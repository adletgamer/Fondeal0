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

/** Concurrent attempts race on AdminBootstrap.id=1; only one can create Owners. */
export async function bootstrapOwners(
  emails: [string, string],
  deliver: typeof sendAdminMail = sendAdminMail,
): Promise<void> {
  const target = ownerOperationTarget();
  const invitations = emails.map(() => newInvitation());
  await prisma.$transaction(async (tx) => {
    if (await tx.adminBootstrap.findUnique({ where: { id: 1 } })) {
      throw new Error('Owners have already been bootstrapped');
    }
    if (await tx.staffMember.count({ where: { roles: { has: 'Owner' } } })) {
      throw new Error('Owner records already exist');
    }
    await tx.adminBootstrap.create({ data: { id: 1 } });
    const person = await tx.adminPerson.create({ data: {} });
    for (let i = 0; i < emails.length; i++) {
      const email = emails[i]!;
      const invitation = invitations[i]!;
      const authUserId = randomUUID();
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

  const baseURL = process.env.ADMIN_AUTH_URL!;
  for (let i = 0; i < emails.length; i++) {
    const email = emails[i]!;
    const invitation = invitations[i]!;
    const url = new URL('/activate', baseURL);
    url.searchParams.set('token', invitation.token);
    await deliver(email, 'Activar acceso Owner de Fondealo Admin', url.toString());
  }
}

/** Reissues only existing pending invitations after delivery failure or expiry. */
export async function reissuePendingOwnerInvites(
  emails: [string, string],
  deliver: typeof sendAdminMail = sendAdminMail,
): Promise<void> {
  const target = ownerOperationTarget();
  const owners = await prisma.staffMember.findMany({
    where: { roles: { has: 'Owner' } },
    include: { authUser: true },
  });
  if (
    owners.length !== 2 ||
    owners[0]!.personId !== owners[1]!.personId ||
    owners.some((owner) => !owner.authUserId || !emails.includes(owner.email))
  ) {
    throw new Error('Owner identity does not match bootstrap configuration');
  }
  for (const owner of owners) {
    if (owner.status !== 'Suspended' || !owner.authUserId || owner.authUser?.emailVerified)
      continue;
    const invitation = newInvitation();
    const updated = await prisma.adminInvitation.updateMany({
      where: { authUserId: owner.authUserId, consumedAt: null },
      data: { tokenHash: invitation.tokenHash, expiresAt: invitation.expiresAt, consumedAt: null },
    });
    if (updated.count !== 1) throw new Error('Pending Owner invitation is missing');
    const url = new URL('/activate', process.env.ADMIN_AUTH_URL!);
    url.searchParams.set('token', invitation.token);
    await deliver(owner.email, 'Activar acceso Owner de Fondealo Admin', url.toString());
    await prisma.adminAuthAudit.create({
      data: {
        authUserId: owner.authUserId,
        action: 'owner.invitation.reissued',
        metadata: ceremonyMetadata(target),
      },
    });
  }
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
