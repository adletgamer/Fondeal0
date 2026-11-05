import Link from 'next/link';
import { Prisma } from '@fondealo/research-db';
import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

const DAY = 24 * 60 * 60 * 1000;
const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(date);

export default async function CrmOverviewPage() {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.read'))
    return (
      <TeamShell member={member} active="/crm">
        <p>No autorizado.</p>
      </TeamShell>
    );
  const now = new Date();
  const since = new Date(now.getTime() - 30 * DAY);
  const inSevenDays = new Date(now.getTime() + 7 * DAY);
  const scoped =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const scopeWhere = scoped ? { assignedToMemberId: member.id } : {};
  const activityLeadScope = scoped
    ? Prisma.sql`AND l."assignedToMemberId" = ${member.id}`
    : Prisma.empty;

  const [
    activeLeads,
    newLeads,
    stageCounts,
    conversionCounts,
    recentActivity,
    qualifiedNoContact,
    dueFollowUps,
    upcomingMeetings,
    upcomingInterviews,
    pendingFindings,
    pendingSprintEvidence,
  ] = await Promise.all([
    researchDb.crmLead.count({
      where: { archivedAt: null, stage: { notIn: ['ClosedLost', 'Disqualified'] }, ...scopeWhere },
    }),
    researchDb.crmLead.count({
      where: { archivedAt: null, createdAt: { gte: since }, ...scopeWhere },
    }),
    researchDb.crmLead.groupBy({
      by: ['stage'],
      where: { archivedAt: null, ...scopeWhere },
      _count: { _all: true },
    }),
    researchDb.$queryRaw<Array<{ qualified: bigint; active: bigint }>>(Prisma.sql`
      SELECT
        COUNT(DISTINCT CASE WHEN a."toStage" = 'Qualified' THEN l."id" END) AS "qualified",
        COUNT(DISTINCT CASE WHEN a."toStage" = 'Active' THEN l."id" END) AS "active"
      FROM "CrmLead" l
      LEFT JOIN "CrmLeadActivity" a ON a."leadId" = l."id"
      WHERE l."archivedAt" IS NULL AND l."createdAt" >= ${since} ${activityLeadScope}
    `),
    researchDb.crmLeadActivity.count({
      where: { createdAt: { gte: since }, lead: { is: { archivedAt: null, ...scopeWhere } } },
    }),
    researchDb.crmLead.findMany({
      where: {
        archivedAt: null,
        stage: 'Qualified',
        ...scopeWhere,
        activities: { none: { type: { in: ['Call', 'Email', 'Meeting'] } } },
      },
      select: {
        id: true,
        displayName: true,
        segment: true,
        countryCode: true,
        assignedTo: { select: { displayName: true } },
      },
      orderBy: { updatedAt: 'asc' },
      take: 8,
    }),
    researchDb.crmLead.findMany({
      where: {
        archivedAt: null,
        nextActionAt: { lte: inSevenDays },
        nextAction: { not: null },
        ...scopeWhere,
      },
      select: {
        id: true,
        displayName: true,
        nextAction: true,
        nextActionAt: true,
        assignedTo: { select: { displayName: true } },
      },
      orderBy: { nextActionAt: 'asc' },
      take: 10,
    }),
    researchDb.crmLeadActivity.findMany({
      where: {
        type: 'Meeting',
        scheduledFor: { gte: now, lte: inSevenDays },
        lead: { is: { archivedAt: null, ...scopeWhere } },
      },
      select: {
        id: true,
        summary: true,
        scheduledFor: true,
        lead: { select: { id: true, displayName: true } },
      },
      orderBy: { scheduledFor: 'asc' },
      take: 8,
    }),
    researchDb.interviewSession.findMany({
      where: {
        status: 'Scheduled',
        scheduledAt: { gte: now, lte: inSevenDays },
        ...(scoped ? { participant: { assignedToMemberId: member.id } } : {}),
      },
      select: {
        id: true,
        scheduledAt: true,
        participant: { select: { id: true, participantCode: true, segment: true } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 8,
    }),
    canPerform(member.roles, 'finding.review')
      ? researchDb.researchFinding.findMany({
          where: {
            status: { in: ['Submitted', 'InReview'] },
            ...(scoped
              ? {
                  OR: [
                    { participantId: null },
                    { participant: { is: { assignedToMemberId: member.id } } },
                  ],
                }
              : {}),
          },
          select: { id: true, title: true, status: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
          take: 8,
        })
      : Promise.resolve([]),
    canPerform(member.roles, 'finding.review')
      ? researchDb.sprintTask.findMany({
          where: { evidenceUrl: { not: null }, evidenceApprovedAt: null },
          select: { id: true, taskKey: true, title: true, week: true },
          orderBy: { createdAt: 'asc' },
          take: 8,
        })
      : Promise.resolve([]),
  ]);

  const qualified = Number(conversionCounts[0]?.qualified ?? 0);
  const active = Number(conversionCounts[0]?.active ?? 0);
  const conversionPct = newLeads ? Math.round((qualified / newLeads) * 100) : 0;
  const stageCountMap = new Map(stageCounts.map((item) => [item.stage, item._count._all]));
  const totals = [
    { label: 'Prospectos en gestión', value: activeLeads, detail: 'Sin cerrar ni descalificar' },
    {
      label: 'Nuevos · últimos 30 días',
      value: newLeads,
      detail: 'Altas registradas en PostgreSQL',
    },
    {
      label: 'Conversión a calificado',
      value: `${conversionPct}%`,
      detail: `${qualified} de ${newLeads} nuevos en el periodo`,
    },
    {
      label: 'Conversión a activo',
      value: `${newLeads ? Math.round((active / newLeads) * 100) : 0}%`,
      detail: `${active} de ${newLeads} nuevos en el periodo`,
    },
    {
      label: 'Actividad · últimos 30 días',
      value: recentActivity,
      detail: 'Eventos guardados en el CRM',
    },
  ];

  return (
    <TeamShell member={member} active="/crm">
      <SectionHeading
        eyebrow="Relaciones · Fondealo"
        title="CRM Overview"
        description="Prioriza seguimientos, reuniones y revisiones. Los indicadores se calculan desde los registros del workspace."
        action={
          <Link
            href="/crm/leads/new"
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
          >
            Nuevo prospecto
          </Link>
        }
      />
      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {totals.map((item) => (
          <section key={item.label} className="rounded-xl border border-line bg-surface-100 p-4">
            <p className="text-sm text-ink-muted">{item.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{item.value}</p>
            <p className="mt-1 text-xs text-ink-faint">{item.detail}</p>
          </section>
        ))}
      </div>

      <div className="mb-8 rounded-2xl border border-line bg-surface-100 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Pipeline de captación</h2>
            <p className="mt-1 text-xs text-ink-muted">Registros actuales por etapa</p>
          </div>
          <Link href="/crm/pipeline" className="text-sm text-brand-text underline">
            Abrir pipeline
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {[
            ['Identified', 'Identificados'],
            ['Contacted', 'Contactados'],
            ['Discovery', 'Discovery'],
            ['Qualified', 'Calificados'],
            ['Onboarding', 'Onboarding'],
            ['Registered', 'Registrados'],
            ['KybInProgress', 'KYB seguimiento'],
            ['Active', 'Activos'],
          ].map(([stage, label]) => (
            <div key={stage} className="rounded-lg bg-surface-0 p-3">
              <p className="text-xs text-ink-muted">{label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {stageCountMap.get(stage as never) ?? 0}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-faint">
          Registered, KYB en seguimiento y Active son etiquetas manuales de CRM; no reflejan un
          estado oficial de KYB ni una verificación.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Calificados sin contacto registrado</h2>
              <p className="mt-1 text-xs text-ink-muted">
                No tienen llamada, correo o reunión en el historial
              </p>
            </div>
            <Link href="/crm/leads?stage=Qualified" className="text-sm text-brand-text underline">
              Ver lista
            </Link>
          </div>
          {qualifiedNoContact.length ? (
            <ul className="divide-y divide-line">
              {qualifiedNoContact.map((lead) => (
                <li
                  key={lead.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <Link
                      href={`/crm/leads/${lead.id}#activity`}
                      className="font-medium text-brand-text underline"
                    >
                      {lead.displayName}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {lead.segment} · {lead.countryCode} ·{' '}
                      {lead.assignedTo?.displayName ?? 'Sin responsable'}
                    </p>
                  </div>
                  <Link
                    href={`/crm/leads/${lead.id}#activity`}
                    className="rounded-lg border border-line px-3 py-2 text-xs"
                  >
                    Registrar contacto
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
              No hay prospectos calificados pendientes de primer contacto.
            </p>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Seguimientos pendientes</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Vencidos y próximos durante los siguientes 7 días
              </p>
            </div>
            <Link href="/crm/follow-ups" className="text-sm text-brand-text underline">
              Ver todos
            </Link>
          </div>
          {dueFollowUps.length ? (
            <ul className="divide-y divide-line">
              {dueFollowUps.map((lead) => (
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
                    <p className="text-xs text-ink-muted">
                      {lead.nextAction} · {lead.nextActionAt ? dateLabel(lead.nextActionAt) : ''}
                    </p>
                  </div>
                  <Link
                    href={`/crm/leads/${lead.id}#activity`}
                    className="rounded-lg border border-line px-3 py-2 text-xs"
                  >
                    Actualizar seguimiento
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
              No hay acciones pendientes esta semana.
            </p>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="mb-1 font-semibold">Próximas reuniones e entrevistas</h2>
          <p className="mb-3 text-xs text-ink-muted">Próximos 7 días · CRM y estudio activo</p>
          {[
            ...upcomingMeetings.map((item) => ({
              id: item.id,
              title: item.lead.displayName,
              date: item.scheduledFor,
              href: `/crm/leads/${item.lead.id}`,
              kind: 'Reunión CRM',
            })),
            ...upcomingInterviews.map((item) => ({
              id: item.id,
              title: item.participant.participantCode,
              date: item.scheduledAt,
              href: `/research-crm/${item.participant.id}`,
              kind: `Entrevista · ${item.participant.segment}`,
            })),
          ].sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0)).length ? (
            <ul className="divide-y divide-line">
              {[
                ...upcomingMeetings.map((item) => ({
                  id: item.id,
                  title: item.lead.displayName,
                  date: item.scheduledFor,
                  href: `/crm/leads/${item.lead.id}`,
                  kind: 'Reunión CRM',
                })),
                ...upcomingInterviews.map((item) => ({
                  id: item.id,
                  title: item.participant.participantCode,
                  date: item.scheduledAt,
                  href: `/research-crm/${item.participant.id}`,
                  kind: `Entrevista · ${item.participant.segment}`,
                })),
              ]
                .sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0))
                .map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{item.title}</p>
                      <p className="text-xs text-ink-muted">
                        {item.kind} · {item.date ? dateLabel(item.date) : ''}
                      </p>
                    </div>
                    <Link href={item.href} className="text-xs text-brand-text underline">
                      Abrir
                    </Link>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
              No hay reuniones o entrevistas próximas.
            </p>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Evidencia pendiente de revisión</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Revisión interna; no equivale a validación de una hipótesis
              </p>
            </div>
            <Link href="/research-insights" className="text-sm text-brand-text underline">
              Ir a hallazgos
            </Link>
          </div>
          {pendingFindings.length || pendingSprintEvidence.length ? (
            <ul className="divide-y divide-line">
              {pendingFindings.map((finding) => (
                <li key={finding.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{finding.title}</p>
                    <p className="text-xs text-ink-muted">Hallazgo · {finding.status}</p>
                  </div>
                  <Link href="/research-insights" className="text-xs text-brand-text underline">
                    Revisar
                  </Link>
                </li>
              ))}
              {pendingSprintEvidence.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{task.title}</p>
                    <p className="text-xs text-ink-muted">
                      Evidencia {task.week} · {task.taskKey}
                    </p>
                  </div>
                  <Link href="/sprint-board" className="text-xs text-brand-text underline">
                    Revisar
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
              No hay revisiones pendientes para tu rol.
            </p>
          )}
        </section>
      </div>
    </TeamShell>
  );
}
