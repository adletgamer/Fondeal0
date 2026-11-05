import Link from 'next/link';
import { researchDb, type CrmLeadSegment, type CrmLeadStage } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import { CRM_LEAD_SEGMENTS, CRM_LEAD_STAGES, CRM_STAGE_LABELS } from '@/lib/research/workflow';

export const dynamic = 'force-dynamic';

export default async function CrmLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    segment?: string;
    country?: string;
    stage?: string;
    owner?: string;
    archived?: string;
  }>;
}) {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.read'))
    return (
      <TeamShell member={member} active="/crm/leads">
        <p>No autorizado.</p>
      </TeamShell>
    );
  const params = await searchParams;
  const q = params.q?.trim().slice(0, 100) ?? '';
  const segment = CRM_LEAD_SEGMENTS.find((item) => item === params.segment);
  const stage = CRM_LEAD_STAGES.find((item) => item === params.stage);
  const country = /^[A-Za-z]{2}$/.test(params.country ?? '')
    ? params.country?.toUpperCase()
    : undefined;
  const scope =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead')
      ? { assignedToMemberId: member.id }
      : {};
  const archived = params.archived === 'true';
  const [leads, count, countries, owners] = await Promise.all([
    researchDb.crmLead.findMany({
      where: {
        ...scope,
        archivedAt: archived ? { not: null } : null,
        ...(segment ? { segment: segment as CrmLeadSegment } : {}),
        ...(stage ? { stage: stage as CrmLeadStage } : {}),
        ...(country ? { countryCode: country } : {}),
        ...(params.owner ? { assignedToMemberId: params.owner } : {}),
        ...(q
          ? {
              OR: [
                { displayName: { contains: q, mode: 'insensitive' as const } },
                { countryCode: { contains: q, mode: 'insensitive' as const } },
                { source: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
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
        updatedAt: true,
      },
      orderBy: [{ nextActionAt: 'asc' }, { updatedAt: 'desc' }],
      take: 100,
    }),
    researchDb.crmLead.count({
      where: {
        ...scope,
        archivedAt: archived ? { not: null } : null,
        ...(segment ? { segment } : {}),
        ...(stage ? { stage } : {}),
        ...(country ? { countryCode: country } : {}),
        ...(params.owner ? { assignedToMemberId: params.owner } : {}),
        ...(q
          ? {
              OR: [
                { displayName: { contains: q, mode: 'insensitive' as const } },
                { countryCode: { contains: q, mode: 'insensitive' as const } },
                { source: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
    }),
    researchDb.crmLead.findMany({
      where: { ...scope, archivedAt: null },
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
    <TeamShell member={member} active="/crm/leads">
      <SectionHeading
        eyebrow="CRM · Fondealo"
        title={archived ? 'Prospectos archivados' : 'Prospectos'}
        description="Relaciones con empresas, inversores, partners y comunidad. Los contactos personales no se muestran en esta lista."
        action={
          <div className="flex gap-2">
            {canPerform(member.roles, 'crm.create') ? (
              <Link
                href="/crm/leads/new"
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
              >
                Nuevo prospecto
              </Link>
            ) : null}
            <Link
              href={archived ? '/crm/leads' : '/crm/leads?archived=true'}
              className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm"
            >
              {archived ? 'Activos' : 'Archivados'}
            </Link>
          </div>
        }
      />
      <form
        method="get"
        className="mb-4 grid gap-3 rounded-xl border border-line bg-surface-100 p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <label className="sr-only" htmlFor="q">
          Buscar prospectos
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Buscar empresa o fuente"
          className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm sm:col-span-2"
        />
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
        <label className="sr-only" htmlFor="stage">
          Etapa
        </label>
        <select
          id="stage"
          name="stage"
          defaultValue={stage ?? ''}
          className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
        >
          <option value="">Todas las etapas</option>
          {CRM_LEAD_STAGES.map((item) => (
            <option key={item} value={item}>
              {CRM_STAGE_LABELS[item]}
            </option>
          ))}
        </select>
        {owners.length ? (
          <label className="sr-only" htmlFor="owner">
            Responsable
          </label>
        ) : null}
        {owners.length ? (
          <select
            id="owner"
            name="owner"
            defaultValue={params.owner ?? ''}
            className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
          >
            <option value="">Todos los responsables</option>
            {owners.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayName}
              </option>
            ))}
          </select>
        ) : null}
        {archived ? <input type="hidden" name="archived" value="true" /> : null}
        <button className="min-h-10 rounded-lg border border-line px-4 text-sm">Filtrar</button>
      </form>
      <p className="mb-3 text-xs text-ink-muted">
        {leads.length} de {count} prospecto(s)
        {count > leads.length ? ' · muestra de 100; aplica filtros para reducirla' : ''}
      </p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="bg-surface-100 text-xs uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-4 py-3">Prospecto</th>
              <th className="px-4 py-3">Segmento</th>
              <th className="px-4 py-3">País</th>
              <th className="px-4 py-3">Etapa</th>
              <th className="px-4 py-3">Responsable</th>
              <th className="px-4 py-3">Siguiente acción</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id} className="border-t border-line">
                <td className="px-4 py-3 font-medium">
                  <Link href={`/crm/leads/${lead.id}`} className="text-brand-text underline">
                    {lead.displayName}
                  </Link>
                  {lead.businessStage ? (
                    <p className="text-xs text-ink-muted">{lead.businessStage}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3">{lead.segment}</td>
                <td className="px-4 py-3">{lead.countryCode}</td>
                <td className="px-4 py-3">{CRM_STAGE_LABELS[lead.stage]}</td>
                <td className="px-4 py-3">{lead.assignedTo?.displayName ?? '—'}</td>
                <td className="px-4 py-3">
                  {lead.nextActionAt
                    ? new Intl.DateTimeFormat('es-PE', {
                        dateStyle: 'medium',
                        timeZone: 'America/Lima',
                      }).format(lead.nextActionAt)
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/crm/leads/${lead.id}`} className="text-brand-text underline">
                    Abrir
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {leads.length === 0 ? (
          <p className="p-10 text-center text-sm text-ink-muted">
            No hay prospectos para este filtro. No se cargan ejemplos sintéticos.
          </p>
        ) : null}
      </div>
    </TeamShell>
  );
}
