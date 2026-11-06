import { prisma } from '@fondealo/database';
import { getAdminAuth } from './server';

const ABSOLUTE_SESSION_MS = 8 * 60 * 60 * 1000;

/** This is the server-side gate that pages and actions will adopt in Prompt 04. */
export async function authenticatedAdmin(headers: Headers) {
  const session = await getAdminAuth().api.getSession({ headers });
  if (
    !session ||
    Date.now() - new Date(session.session.createdAt).getTime() > ABSOLUTE_SESSION_MS
  ) {
    return null;
  }
  const staff = await prisma.staffMember.findUnique({
    where: { authUserId: session.user.id },
    include: { person: true, authUser: { include: { factors: true } } },
  });
  if (
    !staff ||
    staff.status !== 'Active' ||
    staff.person?.status !== 'Active' ||
    !staff.authUser?.emailVerified ||
    !staff.authUser.twoFactorEnabled ||
    !staff.authUser.factors.some((factor) => factor.verified)
  ) {
    return null;
  }
  return { staff, session: session.session };
}

/** Called by future staff-management operations after suspension or role changes. */
export async function revokePersonSessions(personId: string): Promise<number> {
  const accounts = await prisma.staffMember.findMany({
    where: { personId },
    select: { authUserId: true },
  });
  const userIds = accounts.map((account) => account.authUserId).filter((id): id is string => !!id);
  if (userIds.length === 0) return 0;
  const result = await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
  return result.count;
}
