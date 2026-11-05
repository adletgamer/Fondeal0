import { notFound } from 'next/navigation';
import { researchContactDb, researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';
import { canAccessParticipant, canPerform } from '@/lib/auth/permissions';
import {
  createInterviewSession,
  createResearchEvidence,
  recordConsent,
  transitionParticipant,
} from '@/lib/research/actions';
import { ContactPreferenceForm } from '@/components/contact-preference-form';
import { ActionForm } from '@/components/action-form';
import { AssignParticipantForm } from '@/components/assign-participant-form';
import { InterviewSessionControls } from '@/components/interview-session-controls';

export const dynamic = 'force-dynamic';

const NEXT: Record<string, string[]> = {
  Identified: ['Qualified', 'Declined', 'Ineligible'],
  Qualified: ['Contacted', 'Declined', 'Ineligible'],
  Contacted: ['Responded', 'NoResponse', 'Declined'],
  Responded: ['Qualified', 'Scheduled', 'Declined'],
  Scheduled: [],
  NoResponse: ['Contacted', 'Declined'],
  Cancelled: ['Scheduled'],
};
const LABEL: Record<string, string> = {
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

export default async function ParticipantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const member = await requireTeamMember();
  const { id } = await params;
  const record = await researchDb.researchParticipant.findUnique({
    where: { id },
    include: {
      study: true,
      assignedTo: { select: { displayName: true } },
      activities: { orderBy: { createdAt: 'desc' }, take: 20 },
      consentRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
      sessions: { orderBy: { createdAt: 'desc' }, take: 10 },
      evidence: { orderBy: { createdAt: 'desc' }, take: 20 },
      findings: { orderBy: { createdAt: 'desc' }, take: 10 },
    },
  });
  if (!record || !canAccessParticipant(member.roles, record.assignedToMemberId, member.id))
    notFound();
  const latestConsent = record.consentRecords[0];
  let contact: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    doNotContact: boolean;
  } | null = null;
  let contactError = false;
  if (record.contactRef && canPerform(member.roles, 'contact.read')) {
    try {
      contact = await researchContactDb.researchContact.findUnique({
        where: { id: record.contactRef },
        select: { fullName: true, email: true, phone: true, doNotContact: true },
      });
      if (!contact) contactError = true;
      else
        await researchDb.teamAuditEvent.create({
          data: {
            actorId: member.id,
            action: 'contact.viewed',
            entityType: 'ResearchParticipant',
            entityId: record.id,
            metadata: { channel: 'participant-detail' },
          },
        });
    } catch {
      contactError = true;
    }
  }
  const sessions = record.sessions;
  const canManageSessions = canPerform(member.roles, 'session.manage');
  const canCreateEvidence = canPerform(member.roles, 'evidence.create');
  const assignableMembers = canPerform(member.roles, 'participant.assign')
    ? await researchDb.teamMember.findMany({
        where: { status: 'Active', roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] } },
        select: { id: true, displayName: true },
        orderBy: { displayName: 'asc' },
      })
    : [];

  return (
    <TeamShell member={member} active="/research-crm">
      <SectionHeading
        eyebrow={record.study.title}
        title={record.participantCode}
        description={`${record.segment} · ${record.registrationStatus} · asignado a ${record.assignedTo?.displayName ?? 'sin asignar'}`}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-surface-100 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Estado del reclutamiento</h2>
              <span className="rounded-full bg-surface-200 px-3 py-1 text-xs">
                {LABEL[record.status]}
              </span>
            </div>
            <p className="mt-2 text-sm text-ink-muted">
              {record.businessStage ?? 'Etapa no indicada'}
              {record.companyLabel ? ` · ${record.companyLabel}` : ''}
            </p>
            {canPerform(member.roles, 'participant.assign') ? (
              <AssignParticipantForm
                participantId={record.id}
                assigneeId={record.assignedToMemberId}
                members={assignableMembers.map((assignee) => ({
                  id: assignee.id,
                  name: assignee.displayName,
                }))}
              />
            ) : null}
            {canPerform(member.roles, 'participant.update') &&
            (NEXT[record.status]?.length ?? 0) > 0 ? (
              <ActionForm action={transitionParticipant} className="mt-4 flex flex-wrap gap-2">
                <input type="hidden" name="participantId" value={record.id} />
                <label className="sr-only" htmlFor="nextStatus">
                  Siguiente estado
                </label>
                <select
                  id="nextStatus"
                  name="toStatus"
                  className="min-h-10 rounded-lg border border-line bg-surface-0 px-3 text-sm"
                >
                  {NEXT[record.status]?.map((status) => (
                    <option key={status} value={status}>
                      {LABEL[status]}
                    </option>
                  ))}
                </select>
                <input
                  name="note"
                  maxLength={500}
                  placeholder="Nota de actividad (opcional)"
                  className="min-h-10 min-w-48 flex-1 rounded-lg border border-line bg-surface-0 px-3 text-sm"
                />
                <button
                  className="min-h-10 rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
                  type="submit"
                >
                  Actualizar estado
                </button>
              </ActionForm>
            ) : null}
          </section>
          <section className="rounded-2xl border border-line bg-surface-100 p-5">
            <h2 className="font-semibold">Contacto identificable</h2>
            {contactError ? (
              <p role="alert" className="mt-3 text-sm text-danger-text">
                La base separada de contactos no está disponible. El CRM sigue protegiendo estos
                datos.
              </p>
            ) : contact ? (
              <>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-ink-faint">Nombre</dt>
                    <dd>{contact.fullName ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-faint">Correo</dt>
                    <dd>{contact.email ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-faint">Teléfono</dt>
                    <dd>{contact.phone ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-faint">No contactar</dt>
                    <dd>{contact.doNotContact ? 'Sí' : 'No'}</dd>
                  </div>
                </dl>
                {canPerform(member.roles, 'contact.write') ? (
                  <ContactPreferenceForm
                    participantId={record.id}
                    doNotContact={contact.doNotContact}
                  />
                ) : null}
              </>
            ) : record.contactRef ? (
              <p className="mt-3 text-sm text-ink-muted">Contacto oculto por permisos.</p>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">No se registró contacto identificable.</p>
            )}
          </section>
          <section className="rounded-2xl border border-line bg-surface-100 p-5">
            <h2 className="font-semibold">Actividad</h2>
            {record.activities.length ? (
              <ol className="mt-4 space-y-3">
                {record.activities.map((item) => (
                  <li key={item.id} className="border-l-2 border-brand-line pl-3">
                    <p className="text-sm">
                      {item.fromStatus ? `${LABEL[item.fromStatus]} → ` : ''}
                      {LABEL[item.toStatus]}
                    </p>
                    {item.note ? <p className="mt-1 text-xs text-ink-muted">{item.note}</p> : null}
                    <time
                      className="mt-1 block text-xs text-ink-faint"
                      dateTime={item.createdAt.toISOString()}
                    >
                      {item.createdAt.toLocaleString('es-PE')}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">Sin actividad registrada.</p>
            )}
          </section>
        </div>
        <div className="space-y-5">
          {canManageSessions ? (
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Consentimiento</h2>
              <p className="mt-2 text-sm text-ink-muted">
                Último estado: {latestConsent?.status ?? 'Pendiente'} · notas{' '}
                {latestConsent?.notesConsent ? 'autorizadas' : 'no autorizadas'} · audio{' '}
                {latestConsent?.recordingConsent ? 'autorizado' : 'no autorizado'}
              </p>
              <ActionForm action={recordConsent} className="mt-4 space-y-3">
                <input type="hidden" name="participantId" value={record.id} />
                <label className="block text-sm">
                  Registrar consentimiento
                  <select
                    name="consent"
                    className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                  >
                    <option value="Granted">Otorgado</option>
                    <option value="Declined">Rechazado</option>
                    <option value="Withdrawn">Retirado</option>
                  </select>
                </label>
                <label className="flex min-h-9 items-center gap-2 text-sm">
                  <input name="notesConsent" type="checkbox" />
                  Notas de investigación autorizadas
                </label>
                <label className="flex min-h-9 items-center gap-2 text-sm">
                  <input name="recordingConsent" type="checkbox" />
                  Grabación de audio autorizada
                </label>
                <button
                  className="min-h-10 rounded-lg border border-line px-3 text-sm hover:bg-surface-200"
                  type="submit"
                >
                  Guardar consentimiento
                </button>
              </ActionForm>
            </section>
          ) : null}
          {canManageSessions ? (
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Programar entrevista</h2>
              <ActionForm action={createInterviewSession} className="mt-4 space-y-3">
                <input type="hidden" name="participantId" value={record.id} />
                <label className="block text-sm">
                  Fecha y hora
                  <input
                    type="datetime-local"
                    name="scheduledAt"
                    required
                    className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                  />
                </label>
                <button
                  className="min-h-10 rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
                  type="submit"
                >
                  Programar
                </button>
              </ActionForm>
            </section>
          ) : null}
          {canCreateEvidence ? (
            <section className="rounded-2xl border border-line bg-surface-100 p-5">
              <h2 className="font-semibold">Registrar evidencia</h2>
              <p className="mt-1 text-xs leading-5 text-ink-muted">
                No incluyas nombres, emails, teléfonos, RUC ni documentos confidenciales. El filtro
                es una ayuda, no un reemplazo de revisión.
              </p>
              <ActionForm action={createResearchEvidence} className="mt-4 space-y-3">
                <input type="hidden" name="studyId" value={record.studyId} />
                <input type="hidden" name="participantId" value={record.id} />
                <label className="block text-sm">
                  Tipo
                  <select
                    name="type"
                    className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                  >
                    <option value="ReportedExperience">Experiencia reportada</option>
                    <option value="DirectQuote">Cita directa</option>
                    <option value="ObservedBehavior">Conducta observada</option>
                    <option value="ResearcherInference">Inferencia del investigador</option>
                    <option value="Hypothesis">Hipótesis</option>
                    <option value="ContradictoryEvidence">Evidencia contradictoria</option>
                  </select>
                </label>
                <label className="block text-sm">
                  Cita o descripción
                  <textarea
                    required
                    name="content"
                    maxLength={2000}
                    className="mt-1 min-h-24 w-full rounded-lg border border-line bg-surface-0 p-3"
                  />
                </label>
                <label className="block text-sm">
                  Sesión realizada (obligatoria para citas y experiencias reportadas)
                  <select
                    name="sessionId"
                    defaultValue=""
                    className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
                  >
                    <option value="">Sin sesión</option>
                    {sessions
                      .filter((s) => s.status === 'Completed')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.completedAt?.toLocaleDateString('es-PE') ?? s.id}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  className="min-h-10 rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
                  type="submit"
                >
                  Guardar evidencia
                </button>
              </ActionForm>
            </section>
          ) : null}
        </div>
      </div>
      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">Entrevistas</h2>
          {sessions.length ? (
            <ul className="mt-3 space-y-2">
              {sessions.map((session) => (
                <li key={session.id} className="rounded-lg bg-surface-0 p-3">
                  <p className="text-sm">
                    {session.status === 'Scheduled'
                      ? 'Programada'
                      : session.status === 'Completed'
                        ? 'Realizada'
                        : session.status === 'Cancelled'
                          ? 'Cancelada'
                          : 'Ausencia'}{' '}
                    ·{' '}
                    {session.scheduledAt?.toLocaleString('es-PE') ??
                      session.completedAt?.toLocaleString('es-PE')}
                  </p>
                  {session.status === 'Scheduled' && canManageSessions ? (
                    <InterviewSessionControls sessionId={session.id} />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">
              Aún no hay entrevistas programadas ni realizadas.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-line bg-surface-100 p-5">
          <h2 className="font-semibold">Evidencia y hallazgos vinculados</h2>
          <p className="mt-3 text-sm text-ink-muted">
            {record.evidence.length} evidencia(s) · {record.findings.length} hallazgo(s)
          </p>
          <ul className="mt-3 space-y-2">
            {record.evidence.map((e) => (
              <li key={e.id} className="rounded-lg bg-surface-0 p-3">
                <p className="text-xs text-brand-text">{e.type}</p>
                <p className="mt-1 text-sm">{e.content}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </TeamShell>
  );
}
