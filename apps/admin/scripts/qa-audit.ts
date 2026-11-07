import assert from 'node:assert/strict';
import { prisma } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';

assertIsolatedAdminDatabase();
if (process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa') throw new Error('Neon QA branch required');

try {
  const [events, sessions, businesses, submissions, credentials] = await Promise.all([
    prisma.adminAuthAudit.groupBy({ by: ['action'], _count: { _all: true } }),
    prisma.session.count(),
    prisma.business.count(),
    prisma.kybSubmission.count(),
    prisma.account.count(),
  ]);
  const counts = new Map(events.map((event) => [event.action, event._count._all]));
  assert((counts.get('owner.bootstrap') ?? 0) >= 1);
  assert((counts.get('staff.invitation.activated') ?? 0) >= 2);
  assert((counts.get('auth.session.created') ?? 0) >= 2);
  assert(sessions >= 1);
  assert(credentials >= 2);
  assert.equal(businesses, 0);
  assert.equal(submissions, 0);
  process.stdout.write(
    `QA persistence: ${sessions} persisted sessions; ${events.length} audit action types; no Business or KYB records.\n`,
  );
} finally {
  await prisma.$disconnect();
}
