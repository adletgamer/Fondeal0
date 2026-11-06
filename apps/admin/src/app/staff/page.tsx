import { prisma } from '@fondealo/database';
import { Badge } from '@fondealo/ui';
import { Shell } from '@/components/shell';
import {
  InviteStaffForm,
  ReissueInvitationButton,
  StaffAccessForm,
} from '@/components/staff-manager';
import { requireStaff } from '@/lib/auth/staff';
import { assertIsolatedAdminDatabase } from '@/lib/auth/invitations';
import { adminEnv } from '@/lib/env';
import { ROLE_LABEL } from '@/lib/kyb/authz';

export const dynamic = 'force-dynamic';

const STATUS_LABEL = { Active: 'Activo', Suspended: 'Suspendido', Revoked: 'Revocado' } as const;

export default async function StaffPage() {
  const staff = await requireStaff('staff.manage');
  const members = await prisma.staffMember.findMany({
    select: {
      id: true,
      email: true,
      roles: true,
      status: true,
      personId: true,
      authUser: { select: { emailVerified: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  let canManage = false;
  try {
    assertIsolatedAdminDatabase();
    canManage = true;
  } catch {
    // Read-only outside isolated local Development.
  }
  const canInvite =
    canManage && !!process.env.ADMIN_RESEND_API_KEY && !!process.env.ADMIN_AUTH_FROM_EMAIL;
  const controls = (member: (typeof members)[number]) =>
    canManage && !member.roles.includes('Owner') && member.status !== 'Revoked' ? (
      <>
        <StaffAccessForm
          targetId={member.id}
          roles={member.roles}
          status={member.status}
          pending={!member.authUser?.emailVerified}
        />
        {member.status === 'Suspended' && !member.authUser?.emailVerified ? (
          <ReissueInvitationButton targetId={member.id} />
        ) : null}
      </>
    ) : (
      <span className="text-xs text-ink-muted">Solo lectura</span>
    );
  return (
    <Shell staff={staff} env={adminEnv()} active="/staff">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
            Control de acceso
          </p>
          <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
            Personal
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
            Consulta de accesos. Las invitaciones y cambios requieren una sesión reciente y se
            auditan.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-100 px-3 py-1.5 text-xs text-ink-muted">
          {members.length} cuentas
        </span>
      </div>
      {canInvite ? (
        <InviteStaffForm />
      ) : (
        <p className="mt-6 rounded-xl border border-line bg-surface-100 px-4 py-3 text-sm text-ink-muted">
          Las invitaciones requieren un entorno aislado y correo configurado.
        </p>
      )}
      <div className="mt-6 grid gap-3 lg:hidden">
        {members.map((member) => (
          <section key={member.id} className="rounded-2xl border border-line bg-surface-100 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 break-all text-sm font-semibold">{member.email}</p>
              <Badge variant={member.status === 'Active' ? 'brand' : 'neutral'}>
                {STATUS_LABEL[member.status]}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              {member.roles.map((role) => ROLE_LABEL[role]).join(' · ')}
            </p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint" title={member.personId || ''}>
              Persona {member.personId ? `…${member.personId.slice(-8)}` : 'sin vincular'}
            </p>
            <div className="mt-4 border-t border-line pt-4">{controls(member)}</div>
          </section>
        ))}
      </div>
      <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-line bg-surface-100 lg:block">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-surface-200 text-ink-muted">
            <tr>
              <th className="p-3">Cuenta</th>
              <th className="p-3">Roles</th>
              <th className="p-3">Estado</th>
              <th className="p-3">Persona</th>
              <th className="p-3">Gestión</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} className="border-t border-line">
                <td className="p-3 font-medium">{member.email}</td>
                <td className="p-3 text-ink-muted">
                  {member.roles.map((role) => ROLE_LABEL[role]).join(', ')}
                </td>
                <td className="p-3">{STATUS_LABEL[member.status]}</td>
                <td className="p-3 font-mono text-xs text-ink-faint" title={member.personId || ''}>
                  {member.personId ? `…${member.personId.slice(-8)}` : 'Sin vincular'}
                </td>
                <td className="p-3">{controls(member)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
