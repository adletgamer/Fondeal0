'use server';

import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@fondealo/research-db';
import { researchDb, type MemberStatus } from '@fondealo/research-db';
import { assertSameOrigin } from './csrf';
import { TEAM_SESSION_COOKIE, teamPrivyClient, getTeamSession } from './session';
import { canPerform } from './permissions';
import { allowTeamAction } from './rate-limit';
import { isActiveTeamMember, isInvitationUsable } from './policies';

const tokenDigest = (token: string) => createHash('sha256').update(token).digest('hex');
const normalizeEmail = (email: string) => email.trim().toLowerCase();

function getVerifiedEmails(user: {
  email?: { address?: string; verifiedAt?: Date | null; firstVerifiedAt?: Date | null } | null;
  linkedAccounts?: unknown[];
}): string[] {
  const emails = new Set<string>();
  if (user.email?.address && (user.email.firstVerifiedAt || user.email.verifiedAt))
    emails.add(normalizeEmail(user.email.address));
  for (const account of user.linkedAccounts ?? []) {
    const item = account as {
      type?: string;
      address?: string;
      verifiedAt?: Date | null;
      firstVerifiedAt?: Date | null;
    };
    if (item.type === 'email' && item.address && (item.firstVerifiedAt || item.verifiedAt))
      emails.add(normalizeEmail(item.address));
  }
  return [...emails];
}

export async function establishTeamSession(accessToken: string, invitationToken?: string) {
  await assertSameOrigin();
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8000) {
    return { ok: false as const, error: 'No se pudo verificar la sesión.' };
  }
  const client = teamPrivyClient();
  if (!client) return { ok: false as const, error: 'Autenticación del equipo aún no configurada.' };

  try {
    const { userId } = await client.verifyAuthToken(accessToken);
    let member = await researchDb.teamMember.findUnique({ where: { privyUserId: userId } });
    if (!isActiveTeamMember(member?.status)) member = null;

    if (!member && invitationToken) {
      if (invitationToken.length < 32 || invitationToken.length > 256) {
        return { ok: false as const, error: 'La invitación no es válida o venció.' };
      }
      const invitation = await researchDb.teamInvitation.findUnique({
        where: { tokenHash: tokenDigest(invitationToken) },
      });
      if (!invitation || !isInvitationUsable(invitation)) {
        return { ok: false as const, error: 'La invitación no es válida o venció.' };
      }
      const user = await client.getUserById(userId);
      if (!getVerifiedEmails(user).includes(normalizeEmail(invitation.email))) {
        return {
          ok: false as const,
          error: 'Inicia sesión con el correo verificado al que se envió la invitación.',
        };
      }

      try {
        member = await researchDb.$transaction(async (tx) => {
          const claimed = await tx.teamInvitation.updateMany({
            where: {
              id: invitation.id,
              usedAt: null,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            data: { usedAt: new Date() },
          });
          if (claimed.count !== 1) throw new Error('INVITATION_ALREADY_USED');
          const created = await tx.teamMember.create({
            data: {
              privyUserId: userId,
              displayName: `Miembro ${userId.slice(-6)}`,
              roles: invitation.roles,
              invitedById: invitation.invitedById,
            },
          });
          await tx.teamAuditEvent.create({
            data: {
              actorId: created.id,
              action: 'member.invitation.accepted',
              entityType: 'TeamMember',
              entityId: created.id,
              metadata: { invitationId: invitation.id },
            },
          });
          return created;
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          member = await researchDb.teamMember.findUnique({ where: { privyUserId: userId } });
        } else {
          throw error;
        }
      }
    }

    if (!member && process.env.TEAM_BOOTSTRAP_OWNER_PRIVY_USER_ID === userId) {
      member = await researchDb.$transaction(async (tx) => {
        const count = await tx.teamMember.count();
        if (count !== 0) throw new Error('BOOTSTRAP_CLOSED');
        const created = await tx.teamMember.create({
          data: { privyUserId: userId, displayName: 'Owner', roles: ['Owner'] },
        });
        await tx.teamAuditEvent.create({
          data: {
            actorId: created.id,
            action: 'member.bootstrap',
            entityType: 'TeamMember',
            entityId: created.id,
            metadata: { method: 'env-one-time' },
          },
        });
        return created;
      });
    }

    if (!member || !isActiveTeamMember(member.status)) {
      return { ok: false as const, error: 'Tu cuenta no tiene acceso al workspace del equipo.' };
    }

    await researchDb.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'auth.session.created',
        entityType: 'TeamMember',
        entityId: member.id,
        metadata: {},
      },
    });
    const jar = await cookies();
    jar.set(TEAM_SESSION_COOKIE, accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60,
    });
    return { ok: true as const };
  } catch (error) {
    console.error(
      '[team-auth] session establishment failed',
      error instanceof Error ? error.name : 'unknown',
    );
    return { ok: false as const, error: 'No se pudo confirmar el acceso. Intenta de nuevo.' };
  }
}

export async function endTeamSession() {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (member) {
    await researchDb.teamAuditEvent
      .create({
        data: {
          actorId: member.id,
          action: 'auth.session.ended',
          entityType: 'TeamMember',
          entityId: member.id,
          metadata: {},
        },
      })
      .catch(() => undefined);
  }
  (await cookies()).delete(TEAM_SESSION_COOKIE);
  revalidatePath('/');
}

export async function createTeamInvitation(emailInput: string, rolesInput: string[]) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'member.invite')) {
    return { ok: false as const, error: 'No tienes permiso para invitar a miembros.' };
  }
  if (!(await allowTeamAction(member.id, 'member.invite', 20)))
    return { ok: false as const, error: 'Se alcanzó el límite temporal de invitaciones.' };
  const email = normalizeEmail(emailInput);
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
    return { ok: false as const, error: 'Ingresa un correo válido.' };
  }
  const allowedRoles = ['ResearchLead', 'Researcher', 'Viewer'] as const;
  const roles = [...new Set(rolesInput)].filter((role): role is (typeof allowedRoles)[number] =>
    allowedRoles.includes(role as (typeof allowedRoles)[number]),
  );
  if (roles.length === 0 || rolesInput.includes('Owner')) {
    return {
      ok: false as const,
      error:
        'Selecciona al menos un rol permitido. Owner solo se asigna mediante gestión del equipo.',
    };
  }
  const base = process.env.TEAM_APP_URL;
  try {
    if (!base || new URL(base).protocol !== 'https:')
      return {
        ok: false as const,
        error: 'Configura TEAM_APP_URL con el dominio HTTPS del workspace.',
      };
  } catch {
    return { ok: false as const, error: 'TEAM_APP_URL debe ser un dominio HTTPS válido.' };
  }
  const token = randomBytes(32).toString('base64url');
  const invite = await researchDb.teamInvitation.create({
    data: {
      email,
      roles,
      tokenHash: tokenDigest(token),
      invitedById: member.id,
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
    },
  });
  await researchDb.teamAuditEvent.create({
    data: {
      actorId: member.id,
      action: 'member.invitation.created',
      entityType: 'TeamInvitation',
      entityId: invite.id,
      metadata: { roles, expiresAt: invite.expiresAt.toISOString() },
    },
  });
  return {
    ok: true as const,
    url: `${base.replace(/\/$/, '')}/sign-in#invite=${encodeURIComponent(token)}`,
  };
}

export async function revokeTeamInvitation(formData: FormData) {
  await assertSameOrigin();
  const actor = await getTeamSession();
  if (!actor || actor.status !== 'Active' || !actor.roles.includes('Owner'))
    return { ok: false as const, error: 'Solo Owner puede revocar invitaciones.' };
  const id = String(formData.get('invitationId') ?? '').slice(0, 64);
  if (!id) return { ok: false as const, error: 'Invitación no válida.' };
  const result = await researchDb.teamInvitation.updateMany({
    where: { id, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count !== 1)
    return { ok: false as const, error: 'La invitación ya fue usada, revocada o venció.' };
  await researchDb.teamAuditEvent.create({
    data: {
      actorId: actor.id,
      action: 'member.invitation.revoked',
      entityType: 'TeamInvitation',
      entityId: id,
      metadata: {},
    },
  });
  revalidatePath('/team-settings');
  return { ok: true as const };
}

export async function manageTeamMember(formData: FormData) {
  await assertSameOrigin();
  const actor = await getTeamSession();
  if (!actor || actor.status !== 'Active' || !actor.roles.includes('Owner'))
    return { ok: false as const, error: 'Solo Owner puede administrar el equipo.' };
  const memberId = String(formData.get('memberId') ?? '').slice(0, 64);
  const status = String(formData.get('status') ?? '');
  const roles = formData
    .getAll('role')
    .map(String)
    .filter((role): role is 'Owner' | 'ResearchLead' | 'Researcher' | 'Viewer' =>
      ['Owner', 'ResearchLead', 'Researcher', 'Viewer'].includes(role),
    );
  if (
    !memberId ||
    memberId === actor.id ||
    !['Active', 'Suspended', 'Revoked'].includes(status) ||
    roles.length === 0
  )
    return { ok: false as const, error: 'Cambio de miembro no válido.' };
  try {
    await researchDb.$transaction(
      async (tx) => {
        const target = await tx.teamMember.findUnique({ where: { id: memberId } });
        if (!target) throw new Error('MEMBER_NOT_FOUND');
        const losesOwner =
          target.status === 'Active' &&
          target.roles.includes('Owner') &&
          (status !== 'Active' || !roles.includes('Owner'));
        if (losesOwner) {
          const owners = await tx.teamMember.count({
            where: { status: 'Active', roles: { has: 'Owner' } },
          });
          if (owners <= 1) throw new Error('LAST_OWNER');
        }
        const updated = await tx.teamMember.updateMany({
          where: { id: memberId, status: target.status },
          data: { roles, status: status as MemberStatus },
        });
        if (updated.count !== 1) throw new Error('MEMBER_STATE_CONFLICT');
        await tx.teamAuditEvent.create({
          data: {
            actorId: actor.id,
            action: 'member.access.changed',
            entityType: 'TeamMember',
            entityId: memberId,
            metadata: { oldStatus: target.status, status, oldRoles: target.roles, roles },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof Error && error.message === 'LAST_OWNER')
      return {
        ok: false as const,
        error: 'No se puede suspender o quitar el último Owner activo.',
      };
    return { ok: false as const, error: 'No se pudo actualizar el miembro.' };
  }
  revalidatePath('/team-settings');
  return { ok: true as const };
}
