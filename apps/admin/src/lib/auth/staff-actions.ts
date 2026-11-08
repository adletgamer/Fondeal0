'use server';

import { randomBytes, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { prisma, Prisma, StaffRole, StaffStatus } from '@fondealo/database';
import { can, validateStaffChange } from '@/lib/kyb/authz';
import { invitationHash } from './invitations';
import { staffInvitationMode, staffManagementMode } from './staff-management';
import { sendAdminMail } from './mail';
import { requireStaff } from './staff';
import { authenticatedAdmin } from './session';
import { consumeAdminRateLimit } from './security-rate-limit';

const FRESH_MS = 10 * 60 * 1000;
const MANAGEABLE_ROLES = [StaffRole.Reviewer, StaffRole.Approver, StaffRole.Admin] as const;

async function freshManager(operation: 'invite' | 'access' | 'reissue') {
  const mode = operation === 'access' ? staffManagementMode() : staffInvitationMode();
  const staff = await requireStaff('staff.manage');
  const result = await authenticatedAdmin(await headers());
  if (
    !result ||
    result.staff.id !== staff.id ||
    Date.now() - new Date(result.session.createdAt).getTime() > FRESH_MS
  ) {
    throw new Error('Vuelve a iniciar sesión antes de gestionar accesos.');
  }
  await consumeAdminRateLimit(`fdo:staff:${operation}:${staff.id}`, 10, 5 * 60_000);
  return { ...staff, mode };
}

export async function inviteStaff(formData: FormData): Promise<void> {
  const actor = await freshManager('invite');
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const name = String(formData.get('name') ?? '').trim();
  const role = String(formData.get('role') ?? '');
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    name.length < 2 ||
    name.length > 100 ||
    !MANAGEABLE_ROLES.includes(role as (typeof MANAGEABLE_ROLES)[number])
  )
    throw new Error('Datos de invitación inválidos.');

  const token = randomBytes(48).toString('base64url');
  const authUserId = randomUUID();
  await prisma.$transaction(
    async (tx) => {
      const current = await tx.staffMember.findUnique({
        where: { id: actor.id },
        include: { person: true },
      });
      if (!current || current.person?.status !== 'Active' || !can(current, 'staff.manage'))
        throw new Error('Acceso denegado.');
      const person = await tx.adminPerson.create({ data: {} });
      await tx.user.create({ data: { id: authUserId, name, email, emailVerified: false } });
      await tx.staffMember.create({
        data: {
          authUserId,
          personId: person.id,
          email,
          roles: [role as StaffRole],
          status: 'Suspended',
          createdById: actor.id,
        },
      });
      await tx.adminInvitation.create({
        data: {
          authUserId,
          tokenHash: invitationHash(token),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      await tx.adminAuthAudit.create({
        data: {
          authUserId,
          action: 'staff.invitation.created',
          metadata: { actorStaffId: actor.id, mode: actor.mode },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  const url = new URL('/activate', process.env.ADMIN_AUTH_URL!);
  url.searchParams.set('token', token);
  try {
    await sendAdminMail(email, 'Activar acceso a Fondealo Admin', url.toString());
  } catch {
    await prisma.adminAuthAudit.create({
      data: { authUserId, action: 'staff.invitation.delivery_failed' },
    });
    throw new Error('La cuenta quedó pendiente, pero el correo no se pudo entregar.');
  }
  revalidatePath('/staff');
  revalidatePath('/audit');
}

export async function updateStaffAccess(formData: FormData): Promise<void> {
  const actor = await freshManager('access');
  const targetId = String(formData.get('targetId') ?? '');
  const roles = formData.getAll('roles').map(String);
  const status = String(formData.get('status') ?? '');
  if (
    !targetId ||
    roles.length === 0 ||
    roles.some((role) => !MANAGEABLE_ROLES.includes(role as (typeof MANAGEABLE_ROLES)[number])) ||
    ![StaffStatus.Active, StaffStatus.Suspended, StaffStatus.Revoked].includes(
      status as StaffStatus,
    )
  )
    throw new Error('Cambio de acceso inválido.');

  await prisma.$transaction(
    async (tx) => {
      const current = await tx.staffMember.findUnique({
        where: { id: actor.id },
        include: { person: true },
      });
      const target = await tx.staffMember.findUnique({
        where: { id: targetId },
        include: { authUser: true },
      });
      if (
        !current ||
        current.person?.status !== 'Active' ||
        !target ||
        !can(current, 'staff.manage') ||
        target.roles.includes(StaffRole.Owner) ||
        target.status === StaffStatus.Revoked
      ) {
        throw new Error('Acceso denegado.');
      }
      if (status === StaffStatus.Active && !target.authUser?.emailVerified) {
        throw new Error('La cuenta debe activarse antes de habilitarla.');
      }
      const administrators = await tx.staffMember.findMany({
        where: {
          status: StaffStatus.Active,
          roles: { hasSome: [StaffRole.Owner, StaffRole.Admin] },
          personId: { not: null },
        },
        select: { personId: true },
      });
      const errors = validateStaffChange(
        current,
        {
          targetId,
          roles: roles as StaffRole[],
          status: status as StaffStatus,
        },
        target,
        new Set(administrators.map((member) => member.personId)).size,
      );
      if (errors.length) throw new Error(errors[0]);
      await tx.staffMember.update({
        where: { id: targetId },
        data: { roles: roles as StaffRole[], status: status as StaffStatus },
      });
      if (target.authUserId) await tx.session.deleteMany({ where: { userId: target.authUserId } });
      await tx.adminAuthAudit.create({
        data: {
          authUserId: target.authUserId,
          action: 'staff.access.changed',
          metadata: {
            actorStaffId: actor.id,
            targetStaffId: targetId,
            roles,
            status,
            mode: actor.mode,
          },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  revalidatePath('/staff');
  revalidatePath('/audit');
}

export async function reissueStaffInvitation(formData: FormData): Promise<void> {
  const actor = await freshManager('reissue');
  const targetId = String(formData.get('targetId') ?? '');
  const token = randomBytes(48).toString('base64url');
  const pending = await prisma.$transaction(
    async (tx) => {
      const current = await tx.staffMember.findUnique({
        where: { id: actor.id },
        include: { person: true },
      });
      const target = await tx.staffMember.findUnique({
        where: { id: targetId },
        include: { authUser: true },
      });
      if (
        !current ||
        current.person?.status !== 'Active' ||
        !can(current, 'staff.manage') ||
        !target ||
        !target.authUserId ||
        target.roles.includes(StaffRole.Owner) ||
        target.status !== StaffStatus.Suspended ||
        target.authUser?.emailVerified ||
        (actor.personId && actor.personId === target.personId)
      )
        throw new Error('Acceso denegado.');
      const updated = await tx.adminInvitation.updateMany({
        where: { authUserId: target.authUserId, consumedAt: null },
        data: {
          tokenHash: invitationHash(token),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      if (updated.count !== 1) throw new Error('Invitación pendiente no encontrada.');
      await tx.adminAuthAudit.create({
        data: {
          authUserId: target.authUserId,
          action: 'staff.invitation.reissued',
          metadata: { actorStaffId: actor.id, mode: actor.mode },
        },
      });
      return { email: target.email, authUserId: target.authUserId };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  const url = new URL('/activate', process.env.ADMIN_AUTH_URL!);
  url.searchParams.set('token', token);
  try {
    await sendAdminMail(pending.email, 'Activar acceso a Fondealo Admin', url.toString());
  } catch {
    await prisma.adminAuthAudit.create({
      data: { authUserId: pending.authUserId, action: 'staff.invitation.delivery_failed' },
    });
    throw new Error('No se pudo entregar el enlace renovado.');
  }
  revalidatePath('/staff');
  revalidatePath('/audit');
}
