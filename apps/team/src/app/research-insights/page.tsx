import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';
import {
  createResearchFinding,
  createResearchEvidence,
  reviewFinding,
  submitFinding,
} from '@/lib/research/actions';
import { ActionForm } from '@/components/action-form';

export const dynamic = 'force-dynamic';

export default async function ResearchInsightsPage() {
  const member = await requireTeamMember();
  const study = await researchDb.researchStudy.findFirst({
    where: { status: 'Active' },
    orderBy: { createdAt: 'desc' },
  });
  const isResearcherOnly =
    !member.roles.includes('Owner') &&
    !member.roles.includes('ResearchLead') &&
    member.roles.includes('Researcher');
  const scoped = isResearcherOnly
    ? { OR: [{ participantId: null }, { participant: { is: { assignedToMemberId: member.id } } }] }
    : {};
  const findings = study
    ? await researchDb.researchFinding.findMany({
        where: { studyId: study.id, ...scoped },
        include: {
          createdBy: { select: { displayName: true } },
          participant: { select: { participantCode: true, assignedToMemberId: true } },
          evidenceLinks: {
            include: {
              evidence: { select: { id: true, type: true, content: true, sourceReference: true } },
            },
          },
          reviews: {
            include: { reviewer: { select: { displayName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
    : [];
  const evidence = study
    ? await researchDb.researchEvidence.findMany({
        where: { studyId: study.id, ...scoped },
        select: { id: true, type: true, content: true, participantId: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
    : [];
  const participants =
    study && canPerform(member.roles, 'participant.read')
      ? await researchDb.researchParticipant.findMany({
          where: {
            studyId: study.id,
            ...(isResearcherOnly ? { assignedToMemberId: member.id } : {}),
          },
          select: { id: true, participantCode: true },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
      : [];
  return (
    <TeamShell member={member} active="/research-insights">
      <SectionHeading
        eyebrow="Síntesis"
        title="Hallazgos de investigación"
        description="Distingue evidencia, interpretación y estado de revisión. Aceptar un hallazgo es una decisión interna; no demuestra que una hipótesis esté científicamente validada."
      />
      {!study ? (
        <p className="rounded-xl border border-line bg-surface-100 p-5 text-sm text-ink-muted">
          No hay un estudio activo.
        </p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="space-y-4">
            <h2 className="font-semibold">Registro del estudio · {findings.length} hallazgo(s)</h2>
            {findings.length ? (
              findings.map((finding) => (
                <article
                  key={finding.id}
                  className="rounded-2xl border border-line bg-surface-100 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{finding.title}</h3>
                    <span className="rounded-full bg-surface-200 px-2.5 py-1 text-xs">
                      {finding.status}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6">{finding.statement}</p>
                  {finding.hypothesis ? (
                    <p className="mt-2 text-sm text-ink-muted">
                      <span className="font-medium">Hipótesis vinculada:</span> {finding.hypothesis}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-ink-faint">
                    Por {finding.createdBy.displayName}
                    {finding.participant ? ` · ${finding.participant.participantCode}` : ''} ·{' '}
                    {finding.evidenceLinks.length} evidencia(s)
                  </p>
                  {finding.evidenceLinks.length ? (
                    <ul className="mt-3 space-y-2">
                      {finding.evidenceLinks.map(({ evidence: item }) => (
                        <li
                          key={item.id}
                          className="rounded-lg border border-line bg-surface-0 p-3"
                        >
                          <p className="text-[11px] font-semibold uppercase text-brand-text">
                            {item.type}
                          </p>
                          <p className="mt-1 text-sm">{item.content}</p>
                          {item.sourceReference ? (
                            <a
                              className="mt-1 block break-all text-xs text-brand-text underline"
                              href={item.sourceReference}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Fuente
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-gold-text">
                      Sin evidencia asociada: no presentar como hallazgo confirmado.
                    </p>
                  )}
                  {finding.reviews.length ? (
                    <ol className="mt-3 border-t border-line pt-3">
                      {finding.reviews.map((review) => (
                        <li key={review.id} className="text-xs text-ink-muted">
                          {review.fromStatus} → {review.toStatus} · {review.reviewer.displayName}
                          {review.comment ? ` · ${review.comment}` : ''}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {finding.status === 'Draft' && finding.createdById === member.id ? (
                    <ActionForm action={submitFinding} className="mt-4 flex gap-2">
                      <input type="hidden" name="findingId" value={finding.id} />
                      <input
                        name="comment"
                        maxLength={500}
                        placeholder="Comentario (opcional)"
                        className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-0 px-2 text-xs"
                      />
                      <button
                        className="min-h-9 rounded-lg border border-line px-3 text-xs"
                        type="submit"
                      >
                        Enviar a revisión
                      </button>
                    </ActionForm>
                  ) : null}
                  {canPerform(member.roles, 'finding.review') &&
                  finding.createdById !== member.id &&
                  ['Submitted', 'InReview'].includes(finding.status) ? (
                    <ActionForm action={reviewFinding} className="mt-4 flex flex-wrap gap-2">
                      <input type="hidden" name="findingId" value={finding.id} />
                      <select
                        name="toStatus"
                        className="min-h-9 rounded-lg border border-line bg-surface-0 px-2 text-xs"
                      >
                        {finding.status === 'Submitted' ? (
                          <option value="InReview">InReview</option>
                        ) : null}
                        <option value="Accepted">Aceptado internamente</option>
                        <option value="NeedsMoreEvidence">Requiere más evidencia</option>
                        <option value="Rejected">Rechazado</option>
                      </select>
                      <input
                        name="comment"
                        maxLength={1000}
                        placeholder="Razonamiento de revisión"
                        className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-0 px-2 text-xs"
                      />
                      <button
                        className="min-h-9 rounded-lg bg-brand-fill px-3 text-xs font-semibold text-on-brand"
                        type="submit"
                      >
                        Registrar revisión
                      </button>
                    </ActionForm>
                  ) : null}
                </article>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-line-strong p-8 text-center">
                <p className="font-medium">Aún no hay hallazgos registrados</p>
                <p className="mt-1 text-sm text-ink-muted">
                  No se generan insights automáticamente ni se usan datos de ejemplo.
                </p>
              </div>
            )}
          </section>
          <aside className="space-y-5">
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Registrar hallazgo</h2>
              {canPerform(member.roles, 'finding.create') ? (
                <ActionForm action={createResearchFinding} className="mt-4 space-y-3">
                  <input type="hidden" name="studyId" value={study.id} />
                  <label className="block text-sm">
                    Título
                    <input
                      required
                      maxLength={150}
                      name="title"
                      className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Enunciado
                    <textarea
                      required
                      minLength={10}
                      maxLength={1000}
                      name="statement"
                      className="mt-1 min-h-24 w-full rounded-lg border border-line bg-surface-0 p-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Hipótesis relacionada (si aplica)
                    <textarea
                      maxLength={1000}
                      name="hypothesis"
                      className="mt-1 min-h-16 w-full rounded-lg border border-line bg-surface-0 p-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Participante (opcional)
                    <select
                      name="participantId"
                      defaultValue=""
                      className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                    >
                      <option value="">No vincular</option>
                      {participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.participantCode}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-line p-3">
                    <legend className="px-1 text-xs font-medium">Evidencias disponibles</legend>
                    {evidence.length ? (
                      evidence.map((e) => (
                        <label key={e.id} className="flex gap-2 text-xs">
                          <input type="checkbox" name="evidenceId" value={e.id} />
                          <span>
                            <b>{e.type}</b> · {e.content.slice(0, 100)}
                          </span>
                        </label>
                      ))
                    ) : (
                      <p className="text-xs text-ink-muted">No hay evidencias disponibles.</p>
                    )}
                  </fieldset>
                  <button
                    className="min-h-10 w-full rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
                    type="submit"
                  >
                    Guardar borrador
                  </button>
                </ActionForm>
              ) : (
                <p className="mt-3 text-sm text-ink-muted">Solo lectura.</p>
              )}
            </section>
            {canPerform(member.roles, 'evidence.create') ? (
              <section className="rounded-2xl border border-line bg-surface-100 p-5">
                <h2 className="font-semibold">Añadir evidencia independiente</h2>
                <ActionForm action={createResearchEvidence} className="mt-4 space-y-3">
                  <input type="hidden" name="studyId" value={study.id} />
                  <label className="block text-sm">
                    Tipo
                    <select
                      name="type"
                      className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                    >
                      <option value="MarketFact">Hecho de mercado</option>
                      <option value="Hypothesis">Hipótesis</option>
                      <option value="ResearcherInference">Inferencia del investigador</option>
                      <option value="ContradictoryEvidence">Evidencia contradictoria</option>
                    </select>
                  </label>
                  <label className="block text-sm">
                    Descripción
                    <textarea
                      required
                      maxLength={2000}
                      name="content"
                      className="mt-1 min-h-20 w-full rounded-lg border border-line bg-surface-0 p-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Fuente HTTPS (hecho de mercado)
                    <input
                      name="sourceReference"
                      type="url"
                      className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                    />
                  </label>
                  <button
                    className="min-h-10 rounded-lg border border-line px-3 text-sm"
                    type="submit"
                  >
                    Guardar evidencia
                  </button>
                </ActionForm>
              </section>
            ) : null}
          </aside>
        </div>
      )}
    </TeamShell>
  );
}
