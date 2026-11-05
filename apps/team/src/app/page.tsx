import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import { createResearchStudy } from '@/lib/research/actions';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const member = await requireTeamMember();
  const restrictToAssignments =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const study = await researchDb.researchStudy.findFirst({
    where: { status: 'Active' },
    orderBy: { createdAt: 'desc' },
  });
  const [participants, completedInterviews, findings] = study
    ? await Promise.all([
        researchDb.researchParticipant.count({
          where: {
            studyId: study.id,
            ...(restrictToAssignments ? { assignedToMemberId: member.id } : {}),
          },
        }),
        researchDb.interviewSession.count({
          where: {
            studyId: study.id,
            status: 'Completed',
            ...(restrictToAssignments ? { participant: { assignedToMemberId: member.id } } : {}),
          },
        }),
        researchDb.researchFinding.count({
          where: {
            studyId: study.id,
            ...(restrictToAssignments
              ? {
                  OR: [
                    { participantId: null },
                    { participant: { is: { assignedToMemberId: member.id } } },
                  ],
                }
              : {}),
          },
        }),
      ])
    : [0, 0, 0];

  return (
    <TeamShell member={member} active="/">
      <SectionHeading
        eyebrow="Discovery · Perú"
        title="Resumen del equipo"
        description="Seguimiento privado de investigación y decisiones de producto. Las métricas reflejan registros reales del estudio activo."
      />
      {study ? (
        <>
          <div className="mb-7 rounded-2xl border border-brand-line bg-brand-soft p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-text">
              Estudio activo
            </p>
            <h2 className="mt-2 text-xl font-semibold">{study.title}</h2>
            <p className="mt-1 text-sm text-ink-muted">{study.objective}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Participantes', participants],
              ['Entrevistas realizadas', completedInterviews],
              ['Hallazgos registrados', findings],
            ].map(([label, value]) => (
              <section key={label} className="rounded-2xl border border-line bg-surface-100 p-5">
                <p className="text-sm text-ink-muted">{label}</p>
                <p className="mt-3 text-3xl font-semibold tabular-nums">{value}</p>
                <p className="mt-2 text-xs text-ink-faint">
                  Registros del estudio · no incluye material preparado
                </p>
              </section>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-line bg-surface-100 p-5">
            <h2 className="font-semibold">Próximos pasos</h2>
            <p className="mt-2 text-sm leading-6 text-ink-muted">
              Registra participantes y actividades reales. Las entrevistas programadas y completadas
              se muestran por separado. La aprobación de un hallazgo no prueba por sí sola una
              hipótesis.
            </p>
          </div>
        </>
      ) : (
        <section className="rounded-2xl border border-dashed border-line-strong bg-surface-100 p-8 text-center">
          <div
            className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-surface-200 text-xl"
            aria-hidden="true"
          >
            ◎
          </div>
          <h2 className="mt-4 text-lg font-semibold">Aún no hay un estudio activo</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-ink-muted">
            No mostraremos métricas ficticias. Crea un estudio para empezar a registrar actividades
            reales de investigación.
          </p>
          {canPerform(member.roles, 'study.read') &&
          (member.roles.includes('Owner') || member.roles.includes('ResearchLead')) ? (
            <form
              action={createResearchStudy}
              className="mx-auto mt-6 max-w-lg space-y-3 text-left"
            >
              <label className="block text-sm font-medium" htmlFor="study-title">
                Nombre del estudio
              </label>
              <input
                id="study-title"
                name="title"
                required
                maxLength={120}
                defaultValue="Discovery Week 01"
                className="min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3 text-sm"
              />
              <label className="block text-sm font-medium" htmlFor="study-objective">
                Resultado de investigación
              </label>
              <textarea
                id="study-objective"
                name="objective"
                required
                maxLength={1000}
                defaultValue="Comprender experiencias recientes al organizar y compartir información empresarial."
                className="min-h-24 w-full rounded-lg border border-line bg-surface-0 p-3 text-sm"
              />
              <button
                className="min-h-11 rounded-lg bg-brand-fill px-4 font-semibold text-on-brand hover:bg-brand-hover"
                type="submit"
              >
                Crear estudio
              </button>
            </form>
          ) : null}
        </section>
      )}
    </TeamShell>
  );
}
