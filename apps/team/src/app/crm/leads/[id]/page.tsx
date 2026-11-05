import Link from 'next/link';
import { notFound } from 'next/navigation';
import { researchContactDb, researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import {
  ArchiveLeadForm,
  CrmActivityForm,
  CrmContactForm,
  CrmLeadForm,
  CrmStageForm,
  RestoreLeadForm,
} from '@/components/crm-forms';
import { requireTeamMember } from '@/lib/auth/session';
import { canAccessCrmLead, canPerform } from '@/lib/auth/permissions';
import { allowTeamAction } from '@/lib/auth/rate-limit';
import { CRM_STAGE_LABELS } from '@/lib/research/workflow';

export const dynamic = 'force-dynamic';
const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(date);

export default async function CrmLeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireTeamMember();
  const { id } = await params;
  const lead = await researchDb.crmLead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, displayName: true } },
      createdBy: { select: { displayName: true } },
      activities: {
        include: { actor: { select: { displayName: true } } },
        orderBy: { occurredAt: 'desc' },
        take: 100,
      },
    },
  });
  if (
    !lead ||
    !canPerform(member.roles, 'crm.read') ||
    !canAccessCrmLead(member.roles, lead.assignedToMemberId, member.id)
  )
    notFound();
  const canAssign = canPerform(member.roles, 'crm.assign');
  const members = canAssign
    ? await researchDb.teamMember.findMany({
        where: { status: 'Active', roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] } },
        select: { id: true, displayName: true },
        orderBy: { displayName: 'asc' },
      })
    : [{ id: member.id, displayName: member.displayName }];
  let contact = null;
  let contactReadLimited = false;
  if (lead.contactRef && canPerform(member.roles, 'crm.contact.read')) {
    if (await allowTeamAction(member.id, 'crm.contact.read', 120)) {
      contact = await researchContactDb.crmLeadContact.findUnique({
        where: { contactRef: lead.contactRef },
      });
      await researchDb.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'crm.contact.read',
          entityType: 'CrmLead',
          entityId: lead.id,
          metadata: { found: Boolean(contact) },
        },
      });
    } else contactReadLimited = true;
  }
  return (
    <TeamShell member={member} active="/crm/leads">
      <SectionHeading
        eyebrow={`CRM · ${lead.segment}`}
        title={lead.displayName}
        description={`${lead.countryCode}${lead.businessStage ? ` · ${lead.businessStage}` : ''} · Responsable: ${lead.assignedTo?.displayName ?? 'Sin responsable'}`}
        action={
          <Link
            href="/crm/leads"
            className="inline-flex min-h-10 items-center rounded-lg border border-line px-3 text-sm"
          >
            Volver a prospectos
          </Link>
        }
      />
      {lead.archivedAt ? (
        <p className="mb-5 rounded-xl border border-line bg-surface-100 p-4 text-sm">
          Prospecto archivado el {dateLabel(lead.archivedAt)}. Los cambios de etapa y nuevas
          actividades están deshabilitados.
        </p>
      ) : null}
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-100 p-4">
        <span className="rounded-full bg-surface-200 px-3 py-1 text-sm font-medium">
          {CRM_STAGE_LABELS[lead.stage]}
        </span>
        <span className="text-xs text-ink-muted">Actualizado {dateLabel(lead.updatedAt)}</span>
        {!lead.archivedAt && canPerform(member.roles, 'crm.update') ? (
          <div className="w-full border-t border-line pt-3">
            <CrmStageForm leadId={lead.id} stage={lead.stage} />
          </div>
        ) : null}
      </div>
      {lead.stage === 'Registered' || lead.stage === 'KybInProgress' || lead.stage === 'Active' ? (
        <p className="mb-5 rounded-xl border border-gold-300/30 bg-gold-soft p-4 text-sm text-gold-text">
          Esta etapa es una anotación manual del CRM. No confirma una cuenta registrada, un proceso
          KYB oficial ni la aprobación de KYB. Las decisiones oficiales viven en el back-office de
          Admin.
        </p>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
        <div className="space-y-5">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Datos del prospecto</h2>
            {!lead.archivedAt && canPerform(member.roles, 'crm.update') ? (
              <CrmLeadForm lead={lead} members={members} canAssign={canAssign} />
            ) : (
              <dl className="grid gap-3 rounded-xl border border-line bg-surface-100 p-5 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-ink-muted">Segmento</dt>
                  <dd>{lead.segment}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">País</dt>
                  <dd>{lead.countryCode}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Etapa del negocio</dt>
                  <dd>{lead.businessStage ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Fuente</dt>
                  <dd>{lead.source ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Sitio</dt>
                  <dd>
                    {lead.website ? (
                      <a href={lead.website} rel="noreferrer" className="text-brand-text underline">
                        Abrir sitio
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-muted">Notas</dt>
                  <dd className="whitespace-pre-wrap">{lead.notes ?? '—'}</dd>
                </div>
              </dl>
            )}
          </section>
          <section id="activity">
            <h2 className="mb-3 text-lg font-semibold">Historial de actividad</h2>
            {!lead.archivedAt && canPerform(member.roles, 'crm.activity.create') ? (
              <CrmActivityForm leadId={lead.id} />
            ) : null}
            <ol className="mt-3 space-y-3">
              {lead.activities.map((activity) => (
                <li key={activity.id} className="rounded-xl border border-line bg-surface-100 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      {activity.type === 'StageChanged' && activity.fromStage && activity.toStage
                        ? `${CRM_STAGE_LABELS[activity.fromStage]} → ${CRM_STAGE_LABELS[activity.toStage]}`
                        : activity.type === 'Call'
                          ? 'Llamada'
                          : activity.type === 'Email'
                            ? 'Correo'
                            : activity.type === 'Meeting'
                              ? 'Reunión'
                              : activity.type === 'FollowUp'
                                ? 'Seguimiento'
                                : 'Nota'}
                    </p>
                    <time className="text-xs text-ink-muted">
                      {dateLabel(activity.scheduledFor ?? activity.occurredAt)}
                    </time>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink-muted">
                    {activity.summary}
                  </p>
                  <p className="mt-2 text-xs text-ink-faint">{activity.actor.displayName}</p>
                </li>
              ))}
              {lead.activities.length === 0 ? (
                <li className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
                  Sin actividad registrada.
                </li>
              ) : null}
            </ol>
          </section>
        </div>
        <aside className="space-y-5">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Contacto y privacidad</h2>
            {contactReadLimited ? (
              <p className="rounded-xl border border-line bg-surface-100 p-5 text-sm text-ink-muted">
                Se alcanzó el límite de consultas de contacto. Vuelve a abrir esta ficha más tarde.
              </p>
            ) : !lead.archivedAt &&
              canPerform(member.roles, 'crm.contact.read') &&
              canPerform(member.roles, 'crm.contact.write') ? (
              <CrmContactForm leadId={lead.id} contact={contact} />
            ) : canPerform(member.roles, 'crm.contact.read') ? (
              <div className="rounded-xl border border-line bg-surface-100 p-5">
                <p className="font-medium">{contact?.fullName ?? 'Sin contacto'}</p>
                <p className="text-sm text-ink-muted">{contact?.email ?? ''}</p>
                <p className="text-sm text-ink-muted">{contact?.phone ?? ''}</p>
                {contact?.doNotContact ? (
                  <p className="mt-3 text-sm text-danger-text">No contactar</p>
                ) : null}
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-surface-100 p-5 text-sm text-ink-muted">
                Tu rol permite consultar el prospecto, no acceder a datos personales de contacto.
              </p>
            )}
          </section>
          <section className="rounded-xl border border-line bg-surface-100 p-5">
            <h2 className="font-semibold">Resumen</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Creado</dt>
                <dd>{dateLabel(lead.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Creado por</dt>
                <dd>{lead.createdBy.displayName}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Siguiente acción</dt>
                <dd>
                  {lead.nextAction
                    ? `${lead.nextAction} · ${lead.nextActionAt ? dateLabel(lead.nextActionAt) : ''}`
                    : 'No definida'}
                </dd>
              </div>
            </dl>
          </section>
          {lead.archivedAt && canPerform(member.roles, 'crm.restore') ? (
            <section className="rounded-xl border border-line bg-surface-100 p-4">
              <h2 className="mb-2 font-semibold">Administración</h2>
              <RestoreLeadForm leadId={lead.id} />
            </section>
          ) : !lead.archivedAt && canPerform(member.roles, 'crm.archive') ? (
            <section className="rounded-xl border border-line bg-surface-100 p-4">
              <h2 className="mb-2 font-semibold">Administración</h2>
              <ArchiveLeadForm leadId={lead.id} />
              <p className="mt-2 text-xs text-ink-muted">
                Archivar conserva el registro de auditoría y oculta el prospecto de las vistas
                activas.
              </p>
            </section>
          ) : null}
        </aside>
      </div>
    </TeamShell>
  );
}
