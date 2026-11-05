import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canAccessParticipant } from '@/lib/auth/permissions';
import { completeInterview } from '@/lib/research/actions';
import { ActionForm } from '@/components/action-form';

export const dynamic = 'force-dynamic';

export default async function InterviewsPage() {
  const member = await requireTeamMember();
  const sessions = await researchDb.interviewSession.findMany({
    where:
      !member.roles.includes('Owner') &&
      !member.roles.includes('ResearchLead') &&
      member.roles.includes('Researcher')
        ? { participant: { assignedToMemberId: member.id } }
        : {},
    include: {
      participant: { select: { participantCode: true, segment: true, assignedToMemberId: true } },
      study: { select: { title: true } },
    },
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
    take: 200,
  });
  const scheduled = sessions.filter(
    (s) =>
      s.status === 'Scheduled' &&
      canAccessParticipant(member.roles, s.participant.assignedToMemberId, member.id),
  );
  const completed = sessions.filter(
    (s) =>
      s.status === 'Completed' &&
      canAccessParticipant(member.roles, s.participant.assignedToMemberId, member.id),
  );
  return (
    <TeamShell member={member} active="/interviews">
      <SectionHeading
        eyebrow="Investigación"
        title="Entrevistas"
        description="Separamos sesiones futuras de entrevistas completadas. Un registro solo cuenta como realizado después de confirmar consentimiento y guardar su resumen."
      />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">
            Programadas <span className="ml-1 text-ink-muted">({scheduled.length})</span>
          </h2>
          {scheduled.length ? (
            <ul className="mt-4 space-y-3">
              {scheduled.map((s) => (
                <li key={s.id} className="rounded-xl border border-line bg-surface-0 p-4">
                  <p className="font-medium">
                    {s.participant.participantCode} · {s.participant.segment}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {s.study.title} · {s.scheduledAt?.toLocaleString('es-PE')}
                  </p>
                  {member.roles.includes('Owner') ||
                  member.roles.includes('ResearchLead') ||
                  member.roles.includes('Researcher') ? (
                    <ActionForm action={completeInterview} className="mt-4 space-y-2">
                      <input type="hidden" name="sessionId" value={s.id} />
                      <label className="block text-sm">
                        Resumen anonimizado
                        <textarea
                          required
                          name="summary"
                          maxLength={2000}
                          className="mt-1 min-h-20 w-full rounded-lg border border-line bg-surface-100 p-2"
                        />
                      </label>
                      <label className="flex min-h-9 items-center gap-2 text-xs">
                        <input name="recordingUsed" type="checkbox" />
                        Se usó grabación de audio
                      </label>
                      <button
                        className="min-h-9 rounded-lg bg-brand-fill px-3 text-xs font-semibold text-on-brand"
                        type="submit"
                      >
                        Marcar realizada
                      </button>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">No hay entrevistas programadas.</p>
          )}
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">
            Realizadas <span className="ml-1 text-ink-muted">({completed.length})</span>
          </h2>
          {completed.length ? (
            <ul className="mt-4 space-y-3">
              {completed.map((s) => (
                <li key={s.id} className="rounded-xl border border-line bg-surface-0 p-4">
                  <p className="font-medium">
                    {s.participant.participantCode} · {s.participant.segment}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {s.study.title} · {s.completedAt?.toLocaleString('es-PE')}
                  </p>
                  <p className="mt-3 text-sm leading-6">{s.summary}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">
              Aún no se ha completado ninguna entrevista.
            </p>
          )}
        </section>
      </div>
    </TeamShell>
  );
}
