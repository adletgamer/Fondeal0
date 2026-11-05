import Link from 'next/link';
import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canAccessParticipant, canPerform } from '@/lib/auth/permissions';
import type { ParticipantSegment, ParticipantStatus } from '@fondealo/research-db';

export const dynamic = 'force-dynamic';

const PARTICIPANT_STATUSES = [
  'Identified',
  'Qualified',
  'Contacted',
  'Responded',
  'Scheduled',
  'Completed',
  'Declined',
  'Ineligible',
  'NoResponse',
  'Cancelled',
] as const satisfies readonly ParticipantStatus[];
const PARTICIPANT_SEGMENTS = [
  'Startup',
  'Business',
  'Partner',
] as const satisfies readonly ParticipantSegment[];
const STATUS_ES: Record<ParticipantStatus, string> = {
  Identified: 'Identificado',
  Qualified: 'Calificado',
  Contacted: 'Contactado',
  Responded: 'Respondió',
  Scheduled: 'Programado',
  Completed: 'Completado',
  Declined: 'Declinó',
  Ineligible: 'No elegible',
  NoResponse: 'Sin respuesta',
  Cancelled: 'Cancelado',
};

export default async function ResearchCrmPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; segment?: string; status?: string }>;
}) {
  const member = await requireTeamMember();
  const params = await searchParams;
  const term = params.q?.trim().slice(0, 100) ?? '';
  const segment = PARTICIPANT_SEGMENTS.find((value) => value === params.segment);
  const status = PARTICIPANT_STATUSES.find((value) => value === params.status);
  const activeStudy = await researchDb.researchStudy.findFirst({
    where: { status: 'Active' },
    orderBy: { createdAt: 'desc' },
  });
  const participants = activeStudy
    ? await researchDb.researchParticipant.findMany({
        where: {
          studyId: activeStudy.id,
          ...(segment ? { segment } : {}),
          ...(status ? { status } : {}),
          ...(term
            ? {
                OR: [
                  { participantCode: { contains: term, mode: 'insensitive' } },
                  { companyLabel: { contains: term, mode: 'insensitive' } },
                  { businessStage: { contains: term, mode: 'insensitive' } },
                ],
              }
            : {}),
          ...(!member.roles.includes('Owner') &&
          !member.roles.includes('ResearchLead') &&
          member.roles.includes('Researcher')
            ? { assignedToMemberId: member.id }
            : {}),
        },
        select: {
          id: true,
          participantCode: true,
          segment: true,
          companyLabel: true,
          businessStage: true,
          status: true,
          registrationStatus: true,
          assignedToMemberId: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
    : [];
  const rows = participants.filter((p) =>
    canAccessParticipant(member.roles, p.assignedToMemberId, member.id),
  );

  return (
    <TeamShell member={member} active="/research-crm">
      <SectionHeading
        eyebrow="Investigación"
        title="CRM de participantes"
        description="Registro privado de reclutamiento. Los contactos identificables se almacenan por separado del corpus."
        action={
          activeStudy ? (
            <div className="flex flex-wrap gap-2">
              {canPerform(member.roles, 'export.create') ? (
                <Link
                  className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                  href={`/api/export/participants?study=${encodeURIComponent(activeStudy.id)}`}
                >
                  Exportar estudio
                </Link>
              ) : null}
              {canPerform(member.roles, 'participant.create') ? (
                <Link
                  className="inline-flex min-h-11 items-center rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
                  href="/research-crm/new"
                >
                  Registrar participante
                </Link>
              ) : null}
            </div>
          ) : undefined
        }
      />
      {!activeStudy ? (
        <section className="rounded-2xl border border-dashed border-line-strong bg-surface-100 p-8">
          <h2 className="font-semibold">No hay estudio activo</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Crea el estudio desde Resumen para registrar participantes.
          </p>
        </section>
      ) : (
        <>
          <form
            method="get"
            className="mb-5 grid gap-3 rounded-xl border border-line bg-surface-100 p-4 sm:grid-cols-[1fr_180px_180px_auto]"
          >
            <label className="sr-only" htmlFor="q">
              Buscar por código, etiqueta o etapa
            </label>
            <input
              id="q"
              name="q"
              defaultValue={term}
              placeholder="Buscar código, empresa o etapa"
              className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
            />
            <label className="sr-only" htmlFor="segment">
              Filtrar por segmento
            </label>
            <select
              id="segment"
              name="segment"
              defaultValue={segment ?? ''}
              className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
            >
              <option value="">Todos los segmentos</option>
              <option value="Startup">Startup</option>
              <option value="Business">Business</option>
              <option value="Partner">Partner</option>
            </select>
            <label className="sr-only" htmlFor="status">
              Filtrar por estado
            </label>
            <select
              id="status"
              name="status"
              defaultValue={status ?? ''}
              className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
            >
              <option value="">Todos los estados</option>
              {Object.entries(STATUS_ES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              className="min-h-10 rounded-lg border border-line px-4 text-sm hover:bg-surface-200"
              type="submit"
            >
              Filtrar
            </button>
          </form>
          <p className="mb-3 text-xs text-ink-faint">
            {rows.length}
            {rows.length === 100 ? ' (máximo mostrado: 100)' : ''} participante(s) en este filtro
          </p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-surface-100 text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Segmento</th>
                  <th className="px-4 py-3">Etapa</th>
                  <th className="px-4 py-3">Constitución</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="px-4 py-3 font-mono text-xs">
                      <Link
                        className="text-brand-text underline-offset-4 hover:underline"
                        href={`/research-crm/${p.id}`}
                      >
                        {p.participantCode}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{p.segment}</td>
                    <td className="px-4 py-3 text-ink-muted">{p.businessStage ?? '—'}</td>
                    <td className="px-4 py-3 text-ink-muted">{p.registrationStatus}</td>
                    <td className="px-4 py-3">{STATUS_ES[p.status]}</td>
                    <td className="px-4 py-3">
                      <Link className="text-brand-text" href={`/research-crm/${p.id}`}>
                        Abrir<span className="sr-only"> {p.participantCode}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 ? (
              <div className="p-10 text-center">
                <p className="font-medium">No hay registros para este filtro</p>
                <p className="mt-1 text-sm text-ink-muted">
                  No se cargan participantes de ejemplo.
                </p>
              </div>
            ) : null}
          </div>
        </>
      )}
    </TeamShell>
  );
}
