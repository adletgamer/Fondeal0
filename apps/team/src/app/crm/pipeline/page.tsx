import { researchDb, type CrmLeadSegment } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { CrmPipelineBoard } from '@/components/crm-pipeline-board';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import { CRM_LEAD_SEGMENTS } from '@/lib/research/workflow';

export const dynamic = 'force-dynamic';

export default async function CrmPipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ segment?: string; country?: string; owner?: string }>;
}) {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.read'))
    return (
      <TeamShell member={member} active="/crm/pipeline">
        <p>No autorizado.</p>
      </TeamShell>
    );
  const params = await searchParams;
  const segment = CRM_LEAD_SEGMENTS.find((item) => item === params.segment);
  const country = /^[A-Za-z]{2}$/.test(params.country ?? '')
    ? params.country?.toUpperCase()
    : undefined;
  const scoped =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const scope = scoped ? { assignedToMemberId: member.id } : {};
  const [leads, count, countries, members] = await Promise.all([
    researchDb.crmLead.findMany({
      where: {
        archivedAt: null,
        ...scope,
        ...(segment ? { segment: segment as CrmLeadSegment } : {}),
        ...(country ? { countryCode: country } : {}),
        ...(params.owner ? { assignedToMemberId: params.owner } : {}),
      },
      select: {
        id: true,
        displayName: true,
        segment: true,
        countryCode: true,
        stage: true,
        businessStage: true,
        nextActionAt: true,
        assignedTo: { select: { displayName: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    }),
    researchDb.crmLead.count({
      where: {
        archivedAt: null,
        ...scope,
        ...(segment ? { segment: segment as CrmLeadSegment } : {}),
        ...(country ? { countryCode: country } : {}),
        ...(params.owner ? { assignedToMemberId: params.owner } : {}),
      },
    }),
    researchDb.crmLead.findMany({
      where: { archivedAt: null, ...scope },
      select: { countryCode: true },
      distinct: ['countryCode'],
      orderBy: { countryCode: 'asc' },
      take: 100,
    }),
    canPerform(member.roles, 'crm.assign')
      ? researchDb.teamMember.findMany({
          where: { status: 'Active', roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] } },
          select: { id: true, displayName: true },
          orderBy: { displayName: 'asc' },
        })
      : Promise.resolve([]),
  ]);
  return (
    <TeamShell member={member} active="/crm/pipeline">
      <SectionHeading
        eyebrow="CRM · Captación"
        title="Pipeline"
        description="Mueve prospectos por etapas y revisa el historial de cada transición. La etapa se modifica solo con permiso y queda auditada."
        action={
          <a
            href="/crm/leads/new"
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
          >
            Nuevo prospecto
          </a>
        }
      />
      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border border-line bg-surface-100 p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="sr-only" htmlFor="segment">
          Segmento
        </label>
        <select
          id="segment"
          name="segment"
          defaultValue={segment ?? ''}
          className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
        >
          <option value="">Todos los segmentos</option>
          {CRM_LEAD_SEGMENTS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="country">
          País
        </label>
        <select
          id="country"
          name="country"
          defaultValue={country ?? ''}
          className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
        >
          <option value="">Todos los países</option>
          {countries.map((item) => (
            <option key={item.countryCode} value={item.countryCode}>
              {item.countryCode}
            </option>
          ))}
        </select>
        {members.length ? (
          <label className="sr-only" htmlFor="owner">
            Responsable
          </label>
        ) : null}
        {members.length ? (
          <select
            id="owner"
            name="owner"
            defaultValue={params.owner ?? ''}
            className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
          >
            <option value="">Todos los responsables</option>
            {members.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayName}
              </option>
            ))}
          </select>
        ) : null}
        <button className="min-h-10 rounded-lg border border-line px-4 text-sm">Filtrar</button>
      </form>
      <p className="mb-3 text-xs text-ink-muted">
        {leads.length} de {count} prospecto(s) visibles
        {count > leads.length ? ' · se muestran los 500 más recientes; filtra para acotar' : ''}
      </p>
      <CrmPipelineBoard leads={leads} />
    </TeamShell>
  );
}
