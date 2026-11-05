import { Prisma, researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';
const DAY = 24 * 60 * 60 * 1000;

export default async function CrmReportsPage() {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.read'))
    return (
      <TeamShell member={member} active="/crm/reports">
        <p>No autorizado.</p>
      </TeamShell>
    );
  const since = new Date(Date.now() - 30 * DAY);
  const scoped =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const scopeSql = scoped ? Prisma.sql`AND l."assignedToMemberId" = ${member.id}` : Prisma.empty;
  const activityWhere = {
    createdAt: { gte: since },
    lead: { is: { archivedAt: null, ...(scoped ? { assignedToMemberId: member.id } : {}) } },
  };
  const [sources, stageConversion, activityGroups] = await Promise.all([
    researchDb.crmLead.groupBy({
      by: ['source'],
      where: {
        archivedAt: null,
        source: { not: null },
        ...(scoped ? { assignedToMemberId: member.id } : {}),
      },
      _count: { _all: true },
      orderBy: { _count: { id: 'desc' } },
      take: 12,
    }),
    researchDb.$queryRaw<
      Array<{ segment: string; cohort: bigint; qualified: bigint; active: bigint }>
    >(Prisma.sql`
      SELECT l."segment"::text AS "segment",
        COUNT(DISTINCT l."id") AS "cohort",
        COUNT(DISTINCT CASE WHEN a."toStage" = 'Qualified' THEN l."id" END) AS "qualified",
        COUNT(DISTINCT CASE WHEN a."toStage" = 'Active' THEN l."id" END) AS "active"
      FROM "CrmLead" l
      LEFT JOIN "CrmLeadActivity" a ON a."leadId" = l."id"
      WHERE l."archivedAt" IS NULL AND l."createdAt" >= ${since} ${scopeSql}
      GROUP BY l."segment" ORDER BY l."segment"
    `),
    researchDb.crmLeadActivity.groupBy({
      by: ['actorMemberId'],
      where: activityWhere,
      _count: { _all: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    }),
  ]);
  const memberIds = activityGroups.map((item) => item.actorMemberId);
  const teamMembers = memberIds.length
    ? await researchDb.teamMember.findMany({
        where: { id: { in: memberIds } },
        select: { id: true, displayName: true },
      })
    : [];
  const memberNames = new Map(teamMembers.map((item) => [item.id, item.displayName]));
  const moneyFreeMetric = (value: bigint) => Number(value);
  return (
    <TeamShell member={member} active="/crm/reports">
      <SectionHeading
        eyebrow="CRM · Análisis"
        title="Reportes"
        description="Captación, fuentes y actividad real del periodo. Estos datos describen el registro interno; no prueban demanda ni resultados comerciales."
      />
      <div className="mb-5 rounded-xl border border-line bg-surface-100 p-4 text-sm text-ink-muted">
        Cohorte de conversión: prospectos creados en los últimos 30 días y etapas alcanzadas según
        el historial de CRM. Actividad: eventos creados en los últimos 30 días. Sin datos
        sintéticos.
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="mb-1 font-semibold">Conversión por segmento</h2>
          <p className="mb-4 text-xs text-ink-muted">Cohorte: últimos 30 días</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[360px] text-left text-sm">
              <thead className="text-xs text-ink-muted">
                <tr>
                  <th className="py-2">Segmento</th>
                  <th className="py-2">Nuevos</th>
                  <th className="py-2">Calificado</th>
                  <th className="py-2">Activo</th>
                </tr>
              </thead>
              <tbody>
                {stageConversion.map((row) => {
                  const cohort = moneyFreeMetric(row.cohort);
                  return (
                    <tr key={row.segment} className="border-t border-line">
                      <td className="py-3">{row.segment}</td>
                      <td className="py-3 tabular-nums">{cohort}</td>
                      <td className="py-3 tabular-nums">
                        {moneyFreeMetric(row.qualified)}
                        {cohort
                          ? ` · ${Math.round((moneyFreeMetric(row.qualified) / cohort) * 100)}%`
                          : ''}
                      </td>
                      <td className="py-3 tabular-nums">
                        {moneyFreeMetric(row.active)}
                        {cohort
                          ? ` · ${Math.round((moneyFreeMetric(row.active) / cohort) * 100)}%`
                          : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {stageConversion.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">
              Aún no hay datos para la cohorte.
            </p>
          ) : null}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="mb-1 font-semibold">Fuentes registradas</h2>
          <p className="mb-4 text-xs text-ink-muted">Prospectos activos por fuente; primeras 12</p>
          {sources.length ? (
            <ul className="divide-y divide-line">
              {sources.map((row) => (
                <li key={row.source} className="flex items-center justify-between gap-3 py-3">
                  <span className="break-words text-sm">{row.source}</span>
                  <span className="rounded-full bg-surface-200 px-2 py-1 text-xs tabular-nums">
                    {row._count._all}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">
              No hay fuentes registradas.
            </p>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="mb-1 font-semibold">Actividad del equipo</h2>
          <p className="mb-4 text-xs text-ink-muted">
            Eventos de CRM por responsable · últimos 30 días
          </p>
          {activityGroups.length ? (
            <ul className="divide-y divide-line">
              {activityGroups.map((row) => (
                <li
                  key={row.actorMemberId}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="text-sm">
                    {memberNames.get(row.actorMemberId) ?? 'Miembro inactivo'}
                  </span>
                  <span className="rounded-full bg-surface-200 px-2 py-1 text-xs tabular-nums">
                    {row._count._all}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">
              No hay actividad en el periodo.
            </p>
          )}
        </section>
      </div>
    </TeamShell>
  );
}
