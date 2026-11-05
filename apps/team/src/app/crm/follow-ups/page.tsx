import Link from 'next/link';
import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';
const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(date);

export default async function CrmFollowUpsPage() {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.read'))
    return (
      <TeamShell member={member} active="/crm/follow-ups">
        <p>No autorizado.</p>
      </TeamShell>
    );
  const scoped =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const [leads, count] = await Promise.all([
    researchDb.crmLead.findMany({
      where: {
        archivedAt: null,
        nextActionAt: { not: null },
        nextAction: { not: null },
        ...(scoped ? { assignedToMemberId: member.id } : {}),
      },
      select: {
        id: true,
        displayName: true,
        segment: true,
        countryCode: true,
        stage: true,
        nextAction: true,
        nextActionAt: true,
        assignedTo: { select: { displayName: true } },
      },
      orderBy: { nextActionAt: 'asc' },
      take: 200,
    }),
    researchDb.crmLead.count({
      where: {
        archivedAt: null,
        nextActionAt: { not: null },
        nextAction: { not: null },
        ...(scoped ? { assignedToMemberId: member.id } : {}),
      },
    }),
  ]);
  const now = Date.now();
  const overdue = leads.filter((lead) => lead.nextActionAt && lead.nextActionAt.getTime() < now);
  const upcoming = leads.filter((lead) => lead.nextActionAt && lead.nextActionAt.getTime() >= now);
  return (
    <TeamShell member={member} active="/crm/follow-ups">
      <SectionHeading
        eyebrow="CRM · Seguimientos"
        title="Próximas acciones"
        description="Los seguimientos son recordatorios internos; el sistema no envía correos ni mensajes automáticamente."
      />
      {count > leads.length ? (
        <p className="mb-4 text-xs text-ink-muted">
          Mostrando 200 de {count} seguimientos. Filtra o resuelve pendientes para reducir la lista.
        </p>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-2">
        {[
          ['Vencidos', overdue],
          ['Próximos', upcoming],
        ].map(([title, items]) => (
          <section
            key={String(title)}
            className="rounded-2xl border border-line bg-surface-100 p-5"
          >
            <h2 className="mb-3 font-semibold">
              {String(title)}{' '}
              <span className="text-sm font-normal text-ink-muted">
                ({(items as typeof leads).length})
              </span>
            </h2>
            {(items as typeof leads).length ? (
              <ul className="divide-y divide-line">
                {(items as typeof leads).map((lead) => (
                  <li
                    key={lead.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <Link
                        href={`/crm/leads/${lead.id}`}
                        className="font-medium text-brand-text underline"
                      >
                        {lead.displayName}
                      </Link>
                      <p className="mt-1 text-sm">{lead.nextAction}</p>
                      <p className="text-xs text-ink-muted">
                        {lead.segment} · {lead.countryCode} ·{' '}
                        {lead.assignedTo?.displayName ?? 'Sin responsable'} ·{' '}
                        {lead.nextActionAt ? dateLabel(lead.nextActionAt) : ''}
                      </p>
                    </div>
                    <Link
                      href={`/crm/leads/${lead.id}#activity`}
                      className="rounded-lg border border-line px-3 py-2 text-xs"
                    >
                      Actualizar
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
                No hay acciones en esta categoría.
              </p>
            )}
          </section>
        ))}
      </div>
    </TeamShell>
  );
}
