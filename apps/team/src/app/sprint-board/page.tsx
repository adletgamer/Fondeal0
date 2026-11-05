import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { SprintTaskControls } from '@/components/sprint-task-controls';
import { SprintTaskForm } from '@/components/sprint-task-form';
import { PublicationForm } from '@/components/publication-form';
import { RiskForm } from '@/components/risk-form';
import { RiskStatusForm } from '@/components/risk-status-form';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import { isSprintTaskComplete } from '@/lib/research/workflow';

export const dynamic = 'force-dynamic';

const STATE: Record<string, string> = {
  Planned: 'Planificada',
  InProgress: 'En curso',
  Blocked: 'Bloqueada',
  Completed: 'Completada',
};

export default async function SprintBoardPage() {
  const member = await requireTeamMember();
  const tasks = await researchDb.sprintTask.findMany({
    where: { week: 'Week 01' },
    include: {
      owner: { select: { displayName: true } },
      createdBy: { select: { id: true, displayName: true } },
      evidenceApprovedBy: { select: { displayName: true } },
    },
    orderBy: [{ track: 'asc' }, { createdAt: 'asc' }],
  });
  const members = canPerform(member.roles, 'member.invite')
    ? await researchDb.teamMember.findMany({
        where: { status: 'Active' },
        select: { id: true, displayName: true },
        orderBy: { displayName: 'asc' },
      })
    : [];
  const study = await researchDb.researchStudy.findFirst({
    where: { status: 'Active' },
    orderBy: { createdAt: 'desc' },
  });
  const restrictToAssignments =
    member.roles.includes('Researcher') &&
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead');
  const [scheduledCount, completedInterviewCount] = study
    ? await Promise.all([
        researchDb.interviewSession.count({
          where: {
            studyId: study.id,
            status: 'Scheduled',
            ...(restrictToAssignments ? { participant: { assignedToMemberId: member.id } } : {}),
          },
        }),
        researchDb.interviewSession.count({
          where: {
            studyId: study.id,
            status: 'Completed',
            ...(restrictToAssignments ? { participant: { assignedToMemberId: member.id } } : {}),
          },
        }),
      ])
    : [0, 0];
  const publications = await researchDb.publicationRecord.findMany({
    where: { week: 'Week 01' },
    include: { registeredBy: { select: { displayName: true } } },
    orderBy: { publishedAt: 'desc' },
    take: 50,
  });
  const risks = await researchDb.teamRisk.findMany({
    where: { status: { not: 'Resolved' } },
    include: { owner: { select: { displayName: true } } },
    orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });
  const canManage = member.roles.includes('Owner') || member.roles.includes('ResearchLead');
  const canReview = canPerform(member.roles, 'finding.review');
  const tracks = [
    { id: 'Instaward', title: 'Instaward · Discovery y producto' },
    { id: 'Engineering', title: 'Engineering · Hardening técnico' },
  ] as const;
  return (
    <TeamShell member={member} active="/sprint-board">
      <SectionHeading
        eyebrow="Week 01"
        title="Sprint board"
        description="Los tracks Instaward y Engineering se siguen por separado. Documentos preparados no se cuentan como entrevistas realizadas; la actividad se completa solo con criterio y evidencia aprobada."
      />
      <section
        aria-label="Actividad registrada"
        className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {[
          ['Entrevistas realizadas', completedInterviewCount],
          ['Entrevistas programadas', scheduledCount],
          ['Publicaciones registradas', publications.length],
          ['Riesgos abiertos', risks.length],
        ].map(([title, count]) => (
          <div key={title} className="rounded-xl border border-line bg-surface-100 p-4">
            <p className="text-xs text-ink-muted">{title}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{count}</p>
          </div>
        ))}
      </section>
      {tracks.map((track) => {
        const rows = tasks.filter((task) => task.track === track.id);
        const completed = rows.filter(isSprintTaskComplete).length;
        const percent = rows.length ? Math.floor((completed / rows.length) * 100) : 0;
        const malformed = rows.filter(
          (task) => task.status === 'Completed' && !isSprintTaskComplete(task),
        ).length;
        return (
          <section
            key={track.id}
            className="mb-6 rounded-2xl border border-line bg-surface-100 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">{track.title}</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {completed} de {rows.length} actividad(es) completadas con evidencia válida
                </p>
              </div>
              <p className="text-3xl font-semibold tabular-nums">{percent}%</p>
            </div>
            <div
              className="mt-4 h-2 overflow-hidden rounded-full bg-surface-200"
              role="progressbar"
              aria-label={`Progreso ${track.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div className="h-full rounded-full bg-brand-fill" style={{ width: `${percent}%` }} />
            </div>
            {malformed ? (
              <p role="alert" className="mt-3 text-xs text-gold-text">
                {malformed} actividad(es) marcadas como completas sin cumplir los controles; no
                cuentan en el progreso.
              </p>
            ) : null}
            {rows.length ? (
              <div className="mt-5 space-y-3">
                {rows.map((task) => (
                  <article key={task.id} className="rounded-xl border border-line bg-surface-0 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-medium">{task.title}</h3>
                        <p className="mt-1 text-sm leading-6 text-ink-muted">{task.description}</p>
                      </div>
                      <span className="rounded-full bg-surface-200 px-2.5 py-1 text-xs">
                        {STATE[task.status]}
                      </span>
                    </div>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-ink-faint">Owner</dt>
                        <dd>{task.owner?.displayName ?? 'Sin asignar'}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-faint">Evidencia requerida</dt>
                        <dd>{task.requiredEvidence}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-faint">Criterio</dt>
                        <dd>{task.completionCriterion}</dd>
                      </div>
                    </dl>
                    {task.evidenceUrl ? (
                      <p className="mt-3 break-all text-xs">
                        Evidencia{' '}
                        {task.evidenceApprovedAt ? (
                          <span className="text-brand-text">
                            · aprobada por {task.evidenceApprovedBy?.displayName}
                          </span>
                        ) : (
                          <span className="text-gold-text">· pendiente de revisión</span>
                        )}
                        :{' '}
                        {task.evidenceUrl.startsWith('https://') ? (
                          <a
                            href={task.evidenceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-brand-text underline"
                          >
                            Abrir evidencia
                          </a>
                        ) : (
                          <code>{task.evidenceUrl}</code>
                        )}
                      </p>
                    ) : (
                      <p className="mt-3 text-xs text-ink-faint">Sin evidencia registrada.</p>
                    )}
                    <SprintTaskControls
                      taskId={task.id}
                      status={task.status}
                      evidenceUrl={task.evidenceUrl}
                      evidenceApproved={Boolean(task.evidenceApprovedAt)}
                      canReview={canReview}
                      canManage={canManage}
                    />
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-line-strong p-6 text-center">
                <p className="font-medium">Sin actividades registradas</p>
                <p className="mt-1 text-sm text-ink-muted">
                  El porcentaje se mantiene en 0% hasta registrar y evidenciar actividades.
                </p>
              </div>
            )}
          </section>
        );
      })}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">Publicaciones registradas · Week 01</h2>
          <p className="mt-1 text-xs text-ink-muted">
            El enlace registrado no implica verificación independiente del contenido ni de su
            alcance.
          </p>
          {publications.length ? (
            <ul className="mt-4 space-y-2">
              {publications.map((p) => (
                <li key={p.id} className="rounded-lg bg-surface-0 p-3">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-brand-text underline"
                  >
                    {p.title}
                  </a>
                  <p className="mt-1 text-xs text-ink-muted">
                    {p.platform} · {p.publishedAt.toLocaleDateString('es-PE')} · registrado por{' '}
                    {p.registeredBy.displayName}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">No hay publicaciones registradas.</p>
          )}
          {canManage && canPerform(member.roles, 'publication.create') ? <PublicationForm /> : null}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">Riesgos y bloqueos</h2>
          {risks.length ? (
            <ul className="mt-4 space-y-3">
              {risks.map((risk) => (
                <li key={risk.id} className="rounded-lg border border-line bg-surface-0 p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-medium">{risk.title}</p>
                    <span className="text-xs text-gold-text">
                      {risk.severity} · {risk.track}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-muted">{risk.description}</p>
                  <p className="mt-2 text-xs">
                    <b>Siguiente acción:</b> {risk.nextAction} · Owner:{' '}
                    {risk.owner?.displayName ?? 'sin asignar'}
                  </p>
                  {canManage ? <RiskStatusForm riskId={risk.id} status={risk.status} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">No hay riesgos abiertos registrados.</p>
          )}
          {canManage && canPerform(member.roles, 'risk.manage') ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium">
                Registrar un riesgo o bloqueo
              </summary>
              <div className="mt-3">
                <RiskForm members={members.map((m) => ({ id: m.id, name: m.displayName }))} />
              </div>
            </details>
          ) : null}
        </section>
      </div>
      {canManage ? (
        <section className="mt-6 rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="mb-4 font-semibold">Agregar actividad a Week 01</h2>
          <SprintTaskForm members={members.map((m) => ({ id: m.id, name: m.displayName }))} />
        </section>
      ) : null}
    </TeamShell>
  );
}
