import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { InvitationForm } from '@/components/invitation-form';
import { MemberAccessForm } from '@/components/member-access-form';
import { RevokeInvitationButton } from '@/components/revoke-invitation-button';
import { requireTeamMember } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function TeamSettingsPage() {
  const actor = await requireTeamMember();
  const canManage = actor.roles.includes('Owner');
  const canView = canManage || actor.roles.includes('ResearchLead');
  const [members, invitations, audit] = canView
    ? await Promise.all([
        researchDb.teamMember.findMany({
          select: { id: true, displayName: true, roles: true, status: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        }),
        researchDb.teamInvitation.findMany({
          where: { usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true, email: true, roles: true, expiresAt: true },
          orderBy: { createdAt: 'desc' },
        }),
        researchDb.teamAuditEvent.findMany({
          where: {
            action: {
              in: [
                'member.access.changed',
                'member.invitation.created',
                'member.invitation.revoked',
                'member.invitation.accepted',
                'member.bootstrap',
              ],
            },
          },
          include: { actor: { select: { displayName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
      ])
    : [[], [], []];

  return (
    <TeamShell member={actor} active="/team-settings">
      <SectionHeading
        eyebrow="Workspace"
        title="Equipo y acceso"
        description="La autorización se basa en roles activos guardados en la base de investigación. La protección de Vercel no sustituye estos controles."
      />
      {canView ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            <section className="overflow-x-auto rounded-2xl border border-line bg-surface-100">
              <h2 className="p-5 font-semibold">Miembros</h2>
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-surface-0 text-xs text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Miembro</th>
                    <th className="px-4 py-3">Roles y estado</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id} className="border-t border-line">
                      <td className="px-4 py-4">
                        <p className="font-medium">{m.displayName}</p>
                        <p className="mt-1 text-xs text-ink-faint">
                          {m.createdAt.toLocaleDateString('es-PE')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {canManage && m.id !== actor.id ? (
                          <MemberAccessForm memberId={m.id} roles={m.roles} status={m.status} />
                        ) : (
                          <span className="text-xs text-ink-muted">
                            {m.roles.join(', ')} · {m.status}
                            {m.id === actor.id ? ' · Tú' : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Invitaciones vigentes</h2>
              {invitations.length ? (
                <ul className="mt-3 divide-y divide-line">
                  {invitations.map((invite) => (
                    <li key={invite.id} className="py-3 text-sm">
                      <p>{invite.email}</p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {invite.roles.join(', ')} · vence {invite.expiresAt.toLocaleString('es-PE')}
                      </p>
                      {canManage ? <RevokeInvitationButton id={invite.id} /> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">No hay invitaciones pendientes.</p>
              )}
            </section>
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Auditoría de acceso y cambios (últimos 50)</h2>
              {audit.length ? (
                <ol className="mt-3 space-y-2">
                  {audit.map((event) => (
                    <li key={event.id} className="border-l-2 border-line-strong pl-3">
                      <p className="text-sm">{event.action}</p>
                      <p className="text-xs text-ink-muted">
                        {event.actor?.displayName ?? 'Sistema'} · {event.entityType} ·{' '}
                        {event.createdAt.toLocaleString('es-PE')}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">Sin eventos registrados.</p>
              )}
            </section>
          </div>
          <aside className="rounded-2xl border border-line bg-surface-100 p-5">
            <h2 className="font-semibold">Invitar a un miembro</h2>
            {canManage ? (
              <>
                <p className="mt-2 text-sm leading-6 text-ink-muted">
                  El enlace vence en 48 horas, se guarda solo su hash y se consume una vez. Envíalo
                  manualmente por un canal aprobado.
                </p>
                <div className="mt-4">
                  <InvitationForm />
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">Solo Owner puede crear invitaciones.</p>
            )}
          </aside>
        </div>
      ) : (
        <section className="rounded-2xl border border-line bg-surface-100 p-6">
          <h2 className="font-semibold">Tu acceso</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Roles: {actor.roles.join(', ')}. Para cambios de acceso contacta a un Owner.
          </p>
        </section>
      )}
    </TeamShell>
  );
}
