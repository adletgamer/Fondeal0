import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma, StaffRole, StaffStatus } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { hashPassword } from '../src/lib/auth/password';

assertIsolatedAdminDatabase();
if (process.env.ADMIN_AUTH_ENV !== 'isolated-neon-qa') throw new Error('Neon QA branch required');
const email = process.env.ADMIN_QA_VISUAL_EMAIL || 'qa-visual-admin@example.invalid';
if (!/^qa-visual-admin(?:-\d+)?@example\.invalid$/.test(email)) {
  throw new Error('Synthetic QA email required');
}
const command = process.argv[2];

try {
  if (command === 'setup') {
    const password = process.env.ADMIN_QA_VISUAL_PASSWORD;
    if (!password || password.length < 20) throw new Error('Synthetic QA password required');
    assert.equal(await prisma.user.count({ where: { email } }), 0);
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const person = await tx.adminPerson.create({ data: {} });
      const authUserId = randomUUID();
      await tx.user.create({
        data: { id: authUserId, name: 'QA Visual', email, emailVerified: true },
      });
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: authUserId,
          providerId: 'credential',
          userId: authUserId,
          password: passwordHash,
        },
      });
      await tx.staffMember.create({
        data: {
          authUserId,
          personId: person.id,
          email,
          roles: [StaffRole.Approver, StaffRole.Admin],
          status: StaffStatus.Active,
        },
      });
      await tx.adminAuthAudit.create({
        data: { authUserId, action: 'qa.visual.account.created' },
      });
    });
    process.stdout.write('Synthetic visual QA account prepared.\n');
  } else if (command === 'cleanup') {
    const staff = await prisma.staffMember.findFirst({ where: { email } });
    if (!staff?.personId || !staff.authUserId) throw new Error('Synthetic QA account missing');
    await prisma.$transaction(async (tx) => {
      await tx.staffMember.update({
        where: { id: staff.id },
        data: { status: StaffStatus.Suspended },
      });
      await tx.adminPerson.update({
        where: { id: staff.personId! },
        data: { status: StaffStatus.Suspended },
      });
      await tx.session.deleteMany({ where: { userId: staff.authUserId! } });
      await tx.adminAuthAudit.create({
        data: { authUserId: staff.authUserId, action: 'qa.visual.account.suspended' },
      });
    });
    process.stdout.write('Synthetic visual QA account suspended; sessions revoked.\n');
  } else {
    throw new Error('Use setup or cleanup');
  }
} finally {
  await prisma.$disconnect();
}
