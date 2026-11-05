'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@fondealo/research-db';
import {
  researchContactDb,
  researchDb,
  type EvidenceType,
  type FindingStatus,
  type ParticipantSegment,
  type ParticipantStatus,
  type RegistrationStatus,
  type RiskSeverity,
  type RiskStatus,
  type SprintTrack,
  type SprintTaskStatus,
} from '@fondealo/research-db';
import { assertSameOrigin } from '@/lib/auth/csrf';
import { getTeamSession } from '@/lib/auth/session';
import {
  canAccessParticipant,
  canPerform,
  isAllowedFindingTransition,
} from '@/lib/auth/permissions';
import { allowTeamAction } from '@/lib/auth/rate-limit';
import {
  canTransitionParticipant,
  canUseInterviewSession,
  hasUsableConsent,
} from '@/lib/research/workflow';

const MAX_TEXT = 4000;
const validEnum = <T extends string>(list: readonly T[], value: string): value is T =>
  list.includes(value as T);
const PARTICIPANT_STATUSES: readonly ParticipantStatus[] = [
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
];
const SEGMENTS: readonly ParticipantSegment[] = ['Startup', 'Business', 'Partner'];
const REGISTRATION: readonly RegistrationStatus[] = [
  'Incorporated',
  'PreIncorporation',
  'InTransition',
  'Unknown',
];
const EVIDENCE_TYPES: readonly EvidenceType[] = [
  'DirectQuote',
  'ReportedExperience',
  'ObservedBehavior',
  'MarketFact',
  'ResearcherInference',
  'Hypothesis',
  'ContradictoryEvidence',
];
const SPRINT_TRACKS: readonly SprintTrack[] = ['Instaward', 'Engineering'];
const SPRINT_STATUSES: readonly SprintTaskStatus[] = [
  'Planned',
  'InProgress',
  'Blocked',
  'Completed',
];
const RISK_SEVERITIES: readonly RiskSeverity[] = ['Critical', 'High', 'Medium', 'Low'];
const RISK_STATUSES: readonly RiskStatus[] = ['Open', 'Mitigating', 'Resolved'];

function text(formData: FormData, key: string, max = MAX_TEXT): string {
  return String(formData.get(key) ?? '')
    .trim()
    .slice(0, max);
}

function containsSensitivePattern(value: string): boolean {
  return /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?\d[\d\s().-]{8,}\d)|\b\d{11}\b/.test(value);
}

async function audit(
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Prisma.InputJsonObject = {},
) {
  return researchDb.teamAuditEvent.create({
    data: { actorId, action, entityType, entityId, metadata },
  });
}

async function assignedParticipant(id: string) {
  const member = await getTeamSession();
  if (!member || member.status !== 'Active') return null;
  const participant = await researchDb.researchParticipant.findUnique({ where: { id } });
  if (
    !participant ||
    !canAccessParticipant(member.roles, participant.assignedToMemberId, member.id)
  )
    return null;
  return { member, participant };
}

export async function createResearchStudy(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (
    !member ||
    !canPerform(member.roles, 'study.read') ||
    !(member.roles.includes('Owner') || member.roles.includes('ResearchLead'))
  )
    return;
  const title = text(formData, 'title', 120);
  const objective = text(formData, 'objective', 1000);
  if (title.length < 3 || objective.length < 10) return;
  const slugBase = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
  await researchDb.$transaction(async (tx) => {
    await tx.researchStudy.updateMany({ where: { status: 'Active' }, data: { status: 'Paused' } });
    const study = await tx.researchStudy.create({
      data: { slug, title, objective, status: 'Active' },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'study.created',
        entityType: 'ResearchStudy',
        entityId: study.id,
        metadata: {},
      },
    });
  });
  revalidatePath('/');
}

export async function createResearchParticipant(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'participant.create'))
    return { ok: false as const, error: 'No tienes permiso para registrar participantes.' };
  if (!(await allowTeamAction(member.id, 'participant.create', 40)))
    return { ok: false as const, error: 'Límite temporal de registros alcanzado.' };
  const studyId = text(formData, 'studyId', 64);
  const segment = text(formData, 'segment', 20);
  const registrationStatus = text(formData, 'registrationStatus', 30);
  const idempotencyKey = text(formData, 'idempotencyKey', 64);
  const companyLabel = text(formData, 'companyLabel', 120);
  const businessStage = text(formData, 'businessStage', 100);
  const researchTrigger = text(formData, 'researchTrigger', 500);
  const recruitmentSource = text(formData, 'recruitmentSource', 150);
  const contactName = text(formData, 'contactName', 120);
  const email = text(formData, 'email', 254).toLowerCase();
  const phone = text(formData, 'phone', 60);
  if (
    !validEnum(SEGMENTS, segment) ||
    !validEnum(REGISTRATION, registrationStatus) ||
    !/^[a-zA-Z0-9-]{16,64}$/.test(idempotencyKey)
  )
    return { ok: false as const, error: 'Revisa segmento, constitución y clave de solicitud.' };
  if (researchTrigger && containsSensitivePattern(researchTrigger))
    return {
      ok: false as const,
      error: 'El detonante parece contener datos personales o identificadores. Anonimízalo.',
    };
  if (email && !/^\S+@\S+\.\S+$/.test(email))
    return { ok: false as const, error: 'Correo de contacto no válido.' };

  const existing = await researchDb.researchParticipant.findUnique({ where: { idempotencyKey } });
  if (existing) return { ok: true as const, participantId: existing.id, duplicate: true };
  const study = await researchDb.researchStudy.findUnique({ where: { id: studyId } });
  if (!study || study.status !== 'Active')
    return { ok: false as const, error: 'El estudio no está activo.' };

  const id = randomUUID();
  const contactRef = contactName || email || phone ? randomUUID() : null;
  const codePrefix = segment === 'Startup' ? 'ST' : segment === 'Business' ? 'BU' : 'PA';
  const participantCode = `${codePrefix}-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
  try {
    await researchDb.$transaction(async (tx) => {
      const participant = await tx.researchParticipant.create({
        data: {
          id,
          participantCode,
          studyId,
          segment,
          companyLabel: companyLabel || null,
          businessStage: businessStage || null,
          registrationStatus,
          researchTrigger: researchTrigger || null,
          recruitmentSource: recruitmentSource || null,
          assignedToMemberId: member.id,
          createdByMemberId: member.id,
          idempotencyKey,
          contactRef,
        },
      });
      await tx.recruitmentActivity.create({
        data: {
          participantId: participant.id,
          actorMemberId: member.id,
          fromStatus: null,
          toStatus: 'Identified',
          note: 'Participante registrado manualmente.',
          idempotencyKey: `participant:${idempotencyKey}`,
        },
      });
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'participant.created',
          entityType: 'ResearchParticipant',
          entityId: id,
          metadata: { segment, studyId, contactRequested: Boolean(contactRef) },
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const duplicate = await researchDb.researchParticipant.findUnique({
        where: { idempotencyKey },
      });
      if (duplicate) return { ok: true as const, participantId: duplicate.id, duplicate: true };
    }
    return {
      ok: false as const,
      error: 'No se pudo guardar el registro. Verifica la conexión e inténtalo otra vez.',
    };
  }
  let warning: string | undefined;
  if (contactRef) {
    try {
      await researchContactDb.researchContact.create({
        data: {
          id: contactRef,
          participantRef: id,
          fullName: contactName || null,
          email: email || null,
          phone: phone || null,
        },
      });
      await audit(member.id, 'contact.created', 'ResearchParticipant', id, {}).catch(
        () => undefined,
      );
    } catch {
      await researchDb.researchParticipant
        .updateMany({ where: { id, contactRef }, data: { contactRef: null } })
        .catch(() => undefined);
      await audit(member.id, 'contact.creation_failed', 'ResearchParticipant', id, {}).catch(
        () => undefined,
      );
      warning =
        'El participante se guardó, pero el contacto privado no quedó almacenado. Puedes continuar sin contacto o volver a registrar su información.';
    }
  }
  revalidatePath('/research-crm');
  return { ok: true as const, participantId: id, duplicate: false, warning };
}

export async function transitionParticipant(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'participantId', 64);
  const to = text(formData, 'toStatus', 30);
  const record = await assignedParticipant(id);
  if (
    !record ||
    !canPerform(record.member.roles, 'participant.update') ||
    !validEnum(PARTICIPANT_STATUSES, to)
  )
    return { ok: false as const, error: 'No autorizado.' };
  const from = record.participant.status;
  if (!canTransitionParticipant(from, to))
    return { ok: false as const, error: 'Cambio de estado no permitido.' };
  if (from === 'Scheduled')
    return {
      ok: false as const,
      error: 'Cancela o marca la sesión desde Entrevistas para conservar su historial.',
    };
  if (to === 'Contacted' && record.participant.contactRef) {
    const contact = await researchContactDb.researchContact.findUnique({
      where: { id: record.participant.contactRef },
      select: { doNotContact: true },
    });
    if (contact?.doNotContact)
      return { ok: false as const, error: 'El contacto pidió no recibir comunicaciones.' };
  }
  await researchDb.$transaction(async (tx) => {
    const changed = await tx.researchParticipant.updateMany({
      where: { id, status: from, assignedToMemberId: record.participant.assignedToMemberId },
      data: { status: to },
    });
    if (changed.count !== 1) throw new Error('PARTICIPANT_STATE_CONFLICT');
    await tx.recruitmentActivity.create({
      data: {
        participantId: id,
        actorMemberId: record.member.id,
        fromStatus: from,
        toStatus: to,
        note: text(formData, 'note', 500) || null,
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: record.member.id,
        action: 'participant.status.changed',
        entityType: 'ResearchParticipant',
        entityId: id,
        metadata: { from, to },
      },
    });
  });
  revalidatePath('/research-crm');
  revalidatePath(`/research-crm/${id}`);
  return { ok: true as const };
}

export async function assignParticipant(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  const participantId = text(formData, 'participantId', 64);
  const assigneeId = text(formData, 'assignedToMemberId', 64) || null;
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'participant.assign'))
    return { ok: false as const, error: 'Solo Owner o ResearchLead puede asignar participantes.' };
  const participant = await researchDb.researchParticipant.findUnique({
    where: { id: participantId },
    select: { id: true, assignedToMemberId: true },
  });
  if (!participant) return { ok: false as const, error: 'Participante no encontrado.' };
  if (assigneeId) {
    const assignee = await researchDb.teamMember.findFirst({
      where: {
        id: assigneeId,
        status: 'Active',
        roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] },
      },
      select: { id: true },
    });
    if (!assignee)
      return {
        ok: false as const,
        error: 'Selecciona un miembro activo con capacidad de investigación.',
      };
  }
  await researchDb.$transaction(async (tx) => {
    const result = await tx.researchParticipant.updateMany({
      where: { id: participantId, assignedToMemberId: participant.assignedToMemberId },
      data: { assignedToMemberId: assigneeId },
    });
    if (result.count !== 1) throw new Error('PARTICIPANT_ASSIGNMENT_CONFLICT');
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'participant.assigned',
        entityType: 'ResearchParticipant',
        entityId: participantId,
        metadata: { from: participant.assignedToMemberId, to: assigneeId },
      },
    });
  });
  revalidatePath('/research-crm');
  revalidatePath(`/research-crm/${participantId}`);
  return { ok: true as const };
}

export async function recordConsent(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'participantId', 64);
  const record = await assignedParticipant(id);
  if (!record || !canPerform(record.member.roles, 'session.manage'))
    return { ok: false as const, error: 'No autorizado.' };
  if (!(await allowTeamAction(record.member.id, 'session.manage', 30)))
    return { ok: false as const, error: 'Límite temporal de entrevistas alcanzado.' };
  const status = text(formData, 'consent', 20);
  if (status !== 'Granted' && status !== 'Declined' && status !== 'Withdrawn')
    return { ok: false as const, error: 'Estado de consentimiento inválido.' };
  const notesConsent = status === 'Granted' && formData.get('notesConsent') === 'on';
  const recordingConsent = status === 'Granted' && formData.get('recordingConsent') === 'on';
  await researchDb.$transaction(async (tx) => {
    await tx.consentRecord.create({
      data: {
        participantId: id,
        status,
        notesConsent,
        recordingConsent,
        consentVersion: 'discovery-v1',
        obtainedAt: status === 'Granted' ? new Date() : null,
        withdrawnAt: status === 'Withdrawn' ? new Date() : null,
        obtainedByMemberId: record.member.id,
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: record.member.id,
        action: 'participant.consent.recorded',
        entityType: 'ResearchParticipant',
        entityId: id,
        metadata: { status, notesConsent, recordingConsent },
      },
    });
  });
  revalidatePath(`/research-crm/${id}`);
  return { ok: true as const };
}

export async function createInterviewSession(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'participantId', 64);
  const record = await assignedParticipant(id);
  if (!record || !canPerform(record.member.roles, 'session.manage'))
    return { ok: false as const, error: 'No autorizado.' };
  if (!(await allowTeamAction(record.member.id, 'session.manage', 30)))
    return { ok: false as const, error: 'Límite temporal de entrevistas alcanzado.' };
  const when = new Date(text(formData, 'scheduledAt', 40));
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 86400000)
    return { ok: false as const, error: 'Fecha de entrevista no válida.' };
  const consent = await researchDb.consentRecord.findFirst({
    where: { participantId: id },
    orderBy: { createdAt: 'desc' },
  });
  if (
    record.participant.status === 'Declined' ||
    record.participant.status === 'Ineligible' ||
    consent?.status === 'Withdrawn' ||
    consent?.status === 'Declined'
  )
    return { ok: false as const, error: 'No se puede programar con este estado o consentimiento.' };
  if (record.participant.status !== 'Responded' && record.participant.status !== 'Cancelled')
    return {
      ok: false as const,
      error: 'La entrevista se programa después de recibir respuesta del participante.',
    };
  await researchDb.$transaction(async (tx) => {
    await tx.interviewSession.create({
      data: {
        participantId: id,
        studyId: record.participant.studyId,
        status: 'Scheduled',
        activeSessionKey: id,
        scheduledAt: when,
        createdById: record.member.id,
      },
    });
    if (record.participant.status !== 'Scheduled') {
      const changed = await tx.researchParticipant.updateMany({
        where: { id, status: record.participant.status },
        data: { status: 'Scheduled' },
      });
      if (changed.count !== 1) throw new Error('PARTICIPANT_STATE_CONFLICT');
      await tx.recruitmentActivity.create({
        data: {
          participantId: id,
          actorMemberId: record.member.id,
          fromStatus: record.participant.status,
          toStatus: 'Scheduled',
          note: 'Entrevista programada.',
        },
      });
    }
    await tx.teamAuditEvent.create({
      data: {
        actorId: record.member.id,
        action: 'interview.scheduled',
        entityType: 'ResearchParticipant',
        entityId: id,
        metadata: { scheduledAt: when.toISOString() },
      },
    });
  });
  revalidatePath('/interviews');
  revalidatePath(`/research-crm/${id}`);
  return { ok: true as const };
}

export async function cancelInterviewSession(formData: FormData) {
  await assertSameOrigin();
  const sessionId = text(formData, 'sessionId', 64);
  const session = await researchDb.interviewSession.findUnique({
    where: { id: sessionId },
    include: { participant: true },
  });
  const member = await getTeamSession();
  if (
    !member ||
    member.status !== 'Active' ||
    !session ||
    session.status !== 'Scheduled' ||
    !canPerform(member.roles, 'session.manage') ||
    !canAccessParticipant(member.roles, session.participant.assignedToMemberId, member.id)
  )
    return { ok: false as const, error: 'No autorizado o la sesión ya cambió.' };
  if (!(await allowTeamAction(member.id, 'session.manage', 30)))
    return { ok: false as const, error: 'Límite temporal de entrevistas alcanzado.' };
  await researchDb.$transaction(async (tx) => {
    const changed = await tx.interviewSession.updateMany({
      where: { id: sessionId, status: 'Scheduled' },
      data: { status: 'Cancelled', activeSessionKey: null },
    });
    if (changed.count !== 1) throw new Error('INTERVIEW_STATE_CONFLICT');
    const participantChanged = await tx.researchParticipant.updateMany({
      where: { id: session.participantId, status: 'Scheduled' },
      data: { status: 'Cancelled' },
    });
    if (participantChanged.count !== 1) throw new Error('PARTICIPANT_STATE_CONFLICT');
    await tx.recruitmentActivity.create({
      data: {
        participantId: session.participantId,
        actorMemberId: member.id,
        fromStatus: 'Scheduled',
        toStatus: 'Cancelled',
        note: 'Entrevista cancelada.',
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'interview.cancelled',
        entityType: 'InterviewSession',
        entityId: sessionId,
        metadata: {},
      },
    });
  });
  revalidatePath('/interviews');
  revalidatePath(`/research-crm/${session.participantId}`);
  return { ok: true as const };
}

export async function setDoNotContact(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'participantId', 64);
  const value = formData.get('doNotContact') === 'on';
  const record = await assignedParticipant(id);
  if (
    !record ||
    !record.participant.contactRef ||
    !canPerform(record.member.roles, 'contact.write')
  )
    return { ok: false as const, error: 'No autorizado o no existe contacto.' };
  const result = await researchContactDb.researchContact.updateMany({
    where: { id: record.participant.contactRef },
    data: { doNotContact: value },
  });
  if (result.count !== 1)
    return { ok: false as const, error: 'No se pudo actualizar la preferencia.' };
  await audit(record.member.id, 'contact.do_not_contact.changed', 'ResearchParticipant', id, {
    value,
  });
  revalidatePath(`/research-crm/${id}`);
  return { ok: true as const };
}

export async function completeInterview(formData: FormData) {
  await assertSameOrigin();
  const sessionId = text(formData, 'sessionId', 64);
  const session = await researchDb.interviewSession.findUnique({
    where: { id: sessionId },
    include: { participant: true },
  });
  const member = await getTeamSession();
  if (
    !member ||
    member.status !== 'Active' ||
    !session ||
    !canPerform(member.roles, 'session.manage') ||
    !canAccessParticipant(member.roles, session.participant.assignedToMemberId, member.id)
  )
    return { ok: false as const, error: 'No autorizado.' };
  if (session.status !== 'Scheduled')
    return { ok: false as const, error: 'La sesión ya no está programada.' };
  if (!(await allowTeamAction(member.id, 'session.manage', 30)))
    return { ok: false as const, error: 'Límite temporal de entrevistas alcanzado.' };
  const consent = await researchDb.consentRecord.findFirst({
    where: { participantId: session.participantId },
    orderBy: { createdAt: 'desc' },
  });
  const recordingUsed = formData.get('recordingUsed') === 'on';
  if (!hasUsableConsent(consent, recordingUsed))
    return {
      ok: false as const,
      error: 'Se requiere consentimiento vigente para notas y, si aplica, grabación.',
    };
  const summary = text(formData, 'summary', 2000);
  if (!summary || containsSensitivePattern(summary))
    return { ok: false as const, error: 'Agrega un resumen anonimizado sin datos personales.' };
  const completedAt = new Date();
  await researchDb.$transaction(async (tx) => {
    const currentConsent = await tx.consentRecord.findFirst({
      where: { participantId: session.participantId },
      orderBy: { createdAt: 'desc' },
    });
    if (!hasUsableConsent(currentConsent, recordingUsed)) throw new Error('CONSENT_NOT_CURRENT');
    const changed = await tx.interviewSession.updateMany({
      where: { id: sessionId, status: 'Scheduled' },
      data: { status: 'Completed', activeSessionKey: null, completedAt, summary },
    });
    if (changed.count !== 1) throw new Error('INTERVIEW_STATE_CONFLICT');
    const participantChanged = await tx.researchParticipant.updateMany({
      where: { id: session.participantId, status: 'Scheduled' },
      data: { status: 'Completed' },
    });
    if (participantChanged.count !== 1) throw new Error('PARTICIPANT_STATE_CONFLICT');
    await tx.recruitmentActivity.create({
      data: {
        participantId: session.participantId,
        actorMemberId: member.id,
        fromStatus: 'Scheduled',
        toStatus: 'Completed',
        note: 'Entrevista completada con consentimiento.',
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'interview.completed',
        entityType: 'InterviewSession',
        entityId: sessionId,
        metadata: { recordingUsed },
      },
    });
  });
  revalidatePath('/interviews');
  revalidatePath(`/research-crm/${session.participantId}`);
  return { ok: true as const };
}

export async function createResearchEvidence(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'evidence.create'))
    return { ok: false as const, error: 'No autorizado.' };
  if (!(await allowTeamAction(member.id, 'evidence.create', 100)))
    return { ok: false as const, error: 'Límite temporal de evidencias alcanzado.' };
  const studyId = text(formData, 'studyId', 64);
  const participantId = text(formData, 'participantId', 64) || null;
  const sessionId = text(formData, 'sessionId', 64) || null;
  const type = text(formData, 'type', 40);
  const content = text(formData, 'content', 2000);
  const sourceReference = text(formData, 'sourceReference', 500);
  if (!validEnum(EVIDENCE_TYPES, type) || content.length < 5 || containsSensitivePattern(content))
    return {
      ok: false as const,
      error: 'Evidencia inválida o con datos sensibles; anonimiza antes de guardar.',
    };
  const interviewEvidence = ['DirectQuote', 'ReportedExperience', 'ObservedBehavior'].includes(
    type,
  );
  if (interviewEvidence && !sessionId)
    return {
      ok: false as const,
      error: 'La evidencia de entrevista debe vincularse a una sesión realizada.',
    };
  if (participantId) {
    const record = await assignedParticipant(participantId);
    if (!record || record.participant.studyId !== studyId)
      return { ok: false as const, error: 'No autorizado para esta evidencia.' };
    const consent = await researchDb.consentRecord.findFirst({
      where: { participantId },
      orderBy: { createdAt: 'desc' },
    });
    if (!consent || consent.status !== 'Granted' || !consent.notesConsent || consent.withdrawnAt)
      return {
        ok: false as const,
        error:
          'Se requiere consentimiento vigente para registrar evidencia vinculada a un participante.',
      };
  } else if (interviewEvidence)
    return {
      ok: false as const,
      error: 'La evidencia de entrevista debe asociarse a un participante autorizado.',
    };
  if (type === 'MarketFact' && !/^https:\/\//.test(sourceReference))
    return {
      ok: false as const,
      error: 'Un hecho de mercado debe incluir una fuente HTTPS verificable.',
    };
  if (sessionId) {
    const session = await researchDb.interviewSession.findUnique({
      where: { id: sessionId },
      include: { participant: true },
    });
    const consent = participantId
      ? await researchDb.consentRecord.findFirst({
          where: { participantId },
          orderBy: { createdAt: 'desc' },
        })
      : null;
    if (
      !session ||
      !canUseInterviewSession(session.status) ||
      session.studyId !== studyId ||
      session.participantId !== participantId ||
      !hasUsableConsent(consent) ||
      !canAccessParticipant(member.roles, session.participant.assignedToMemberId, member.id)
    )
      return {
        ok: false as const,
        error: 'Solo se pueden vincular sesiones realizadas y con consentimiento vigente.',
      };
  }
  const evidence = await researchDb.$transaction(
    async (tx) => {
      if (participantId) {
        const currentConsent = await tx.consentRecord.findFirst({
          where: { participantId },
          orderBy: { createdAt: 'desc' },
        });
        if (!hasUsableConsent(currentConsent)) throw new Error('CONSENT_NOT_CURRENT');
      }
      if (sessionId) {
        const currentSession = await tx.interviewSession.findUnique({
          where: { id: sessionId },
          select: { status: true, studyId: true, participantId: true },
        });
        if (
          !currentSession ||
          !canUseInterviewSession(currentSession.status) ||
          currentSession.studyId !== studyId ||
          currentSession.participantId !== participantId
        )
          throw new Error('SESSION_NOT_ELIGIBLE');
      }
      const created = await tx.researchEvidence.create({
        data: {
          studyId,
          participantId,
          sessionId,
          type,
          content,
          sourceReference: sourceReference || null,
          authorMemberId: member.id,
        },
      });
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'evidence.created',
          entityType: 'ResearchEvidence',
          entityId: created.id,
          metadata: { type, participantId },
        },
      });
      return created;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  revalidatePath('/research-insights');
  return { ok: true as const, id: evidence.id };
}

export async function createResearchFinding(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'finding.create'))
    return { ok: false as const, error: 'No autorizado.' };
  const studyId = text(formData, 'studyId', 64);
  const participantId = text(formData, 'participantId', 64) || null;
  const title = text(formData, 'title', 150);
  const statement = text(formData, 'statement', 1000);
  const hypothesis = text(formData, 'hypothesis', 1000);
  const evidenceIds = [
    ...new Set(
      formData
        .getAll('evidenceId')
        .map(String)
        .filter((id) => /^[a-zA-Z0-9-]{10,64}$/.test(id)),
    ),
  ].slice(0, 20);
  if (
    !title ||
    statement.length < 10 ||
    containsSensitivePattern(`${title} ${statement} ${hypothesis}`)
  )
    return { ok: false as const, error: 'Hallazgo incompleto o con información sensible.' };
  if (participantId) {
    const record = await assignedParticipant(participantId);
    if (!record || record.participant.studyId !== studyId)
      return { ok: false as const, error: 'No autorizado.' };
  }
  const assignedIds =
    !member.roles.includes('Owner') && !member.roles.includes('ResearchLead')
      ? (
          await researchDb.researchParticipant.findMany({
            where: { assignedToMemberId: member.id },
            select: { id: true },
          })
        ).map((item) => item.id)
      : undefined;
  const evidenceScope: Prisma.ResearchEvidenceWhereInput[] = [];
  evidenceScope.push(
    participantId ? { OR: [{ participantId }, { participantId: null }] } : { participantId: null },
  );
  if (assignedIds)
    evidenceScope.push({ OR: [{ participantId: { in: assignedIds } }, { participantId: null }] });
  const evidence = evidenceIds.length
    ? await researchDb.researchEvidence.findMany({
        where: { id: { in: evidenceIds }, studyId, AND: evidenceScope },
      })
    : [];
  if (evidence.length !== evidenceIds.length)
    return {
      ok: false as const,
      error: 'Hay evidencias que no pertenecen al estudio o participante permitido.',
    };
  const finding = await researchDb.$transaction(async (tx) => {
    const created = await tx.researchFinding.create({
      data: {
        studyId,
        participantId,
        title,
        statement,
        hypothesis: hypothesis || null,
        createdById: member.id,
      },
    });
    if (evidenceIds.length)
      await tx.researchFindingEvidence.createMany({
        data: evidenceIds.map((evidenceId) => ({ findingId: created.id, evidenceId })),
      });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'finding.created',
        entityType: 'ResearchFinding',
        entityId: created.id,
        metadata: { evidenceCount: evidenceIds.length },
      },
    });
    return created;
  });
  revalidatePath('/research-insights');
  return { ok: true as const, id: finding.id };
}

export async function submitFinding(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'findingId', 64);
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'finding.create'))
    return { ok: false as const, error: 'No autorizado.' };
  const finding = await researchDb.researchFinding.findUnique({ where: { id } });
  if (
    !finding ||
    finding.createdById !== member.id ||
    !isAllowedFindingTransition(finding.status, 'Submitted')
  )
    return { ok: false as const, error: 'No se puede enviar este hallazgo a revisión.' };
  await researchDb.$transaction(async (tx) => {
    const changed = await tx.researchFinding.updateMany({
      where: { id, status: finding.status },
      data: { status: 'Submitted' },
    });
    if (changed.count !== 1) throw new Error('FINDING_STATE_CONFLICT');
    await tx.findingReview.create({
      data: {
        findingId: id,
        reviewerId: member.id,
        fromStatus: finding.status,
        toStatus: 'Submitted',
        comment: text(formData, 'comment', 500) || null,
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'finding.submitted',
        entityType: 'ResearchFinding',
        entityId: id,
        metadata: {},
      },
    });
  });
  revalidatePath('/research-insights');
  return { ok: true as const };
}

export async function reviewFinding(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'findingId', 64);
  const to = text(formData, 'toStatus', 30);
  const member = await getTeamSession();
  if (
    !member ||
    member.status !== 'Active' ||
    !canPerform(member.roles, 'finding.review') ||
    !validEnum(['InReview', 'Accepted', 'NeedsMoreEvidence', 'Rejected'] as const, to)
  )
    return { ok: false as const, error: 'No autorizado.' };
  const finding = await researchDb.researchFinding.findUnique({ where: { id } });
  if (
    !finding ||
    finding.createdById === member.id ||
    !isAllowedFindingTransition(finding.status, to as FindingStatus)
  )
    return {
      ok: false as const,
      error: 'Revisión no permitida; el autor no puede aprobar su propio hallazgo.',
    };
  await researchDb.$transaction(async (tx) => {
    const changed = await tx.researchFinding.updateMany({
      where: { id, status: finding.status },
      data: { status: to as FindingStatus },
    });
    if (changed.count !== 1) throw new Error('FINDING_STATE_CONFLICT');
    await tx.findingReview.create({
      data: {
        findingId: id,
        reviewerId: member.id,
        fromStatus: finding.status,
        toStatus: to as FindingStatus,
        comment: text(formData, 'comment', 1000) || null,
      },
    });
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'finding.reviewed',
        entityType: 'ResearchFinding',
        entityId: id,
        metadata: { from: finding.status, to },
      },
    });
  });
  revalidatePath('/research-insights');
  return { ok: true as const };
}

export async function createSprintTask(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (
    !member ||
    member.status !== 'Active' ||
    !(member.roles.includes('Owner') || member.roles.includes('ResearchLead'))
  )
    return { ok: false as const, error: 'Solo Owner o ResearchLead puede crear actividades.' };
  const track = text(formData, 'track', 20);
  const week = text(formData, 'week', 20);
  const title = text(formData, 'title', 150);
  const description = text(formData, 'description', 600);
  const requiredEvidence = text(formData, 'requiredEvidence', 300);
  const completionCriterion = text(formData, 'completionCriterion', 300);
  const ownerId = text(formData, 'ownerId', 64) || null;
  if (
    !validEnum(SPRINT_TRACKS, track) ||
    !/^Week \d{2}$/.test(week) ||
    !title ||
    !description ||
    !requiredEvidence ||
    !completionCriterion
  )
    return { ok: false as const, error: 'Completa todos los campos de la actividad.' };
  if (
    ownerId &&
    !(await researchDb.teamMember.findFirst({
      where: { id: ownerId, status: 'Active' },
      select: { id: true },
    }))
  )
    return { ok: false as const, error: 'Owner de actividad no válido.' };
  const task = await researchDb.sprintTask.create({
    data: {
      taskKey: randomUUID(),
      track,
      week,
      title,
      description,
      requiredEvidence,
      completionCriterion,
      ownerId,
      createdById: member.id,
    },
  });
  await audit(member.id, 'sprint.task.created', 'SprintTask', task.id, { track, week });
  revalidatePath('/sprint-board');
  return { ok: true as const };
}

export async function updateSprintTask(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (
    !member ||
    member.status !== 'Active' ||
    !(member.roles.includes('Owner') || member.roles.includes('ResearchLead'))
  )
    return { ok: false as const, error: 'No autorizado.' };
  const id = text(formData, 'taskId', 64);
  const status = text(formData, 'status', 20);
  const evidenceUrl = text(formData, 'evidenceUrl', 1000);
  if (!validEnum(SPRINT_STATUSES, status))
    return { ok: false as const, error: 'Estado no válido.' };
  const task = await researchDb.sprintTask.findUnique({ where: { id } });
  if (!task) return { ok: false as const, error: 'Actividad no encontrada.' };
  if (
    status === 'Completed' &&
    (!task.completionCriterion.trim() ||
      !task.evidenceApprovedAt ||
      !task.evidenceUrl ||
      (evidenceUrl && evidenceUrl !== task.evidenceUrl))
  )
    return {
      ok: false as const,
      error:
        'Completar requiere criterio definido y una evidencia previamente aprobada que coincida.',
    };
  if (
    evidenceUrl &&
    !(evidenceUrl.startsWith('https://') || /^docs\/[A-Za-z0-9_./-]+$/.test(evidenceUrl))
  )
    return {
      ok: false as const,
      error: 'La referencia debe ser HTTPS o una ruta docs/ del repositorio.',
    };
  const urlChanged = Boolean(evidenceUrl && evidenceUrl !== task.evidenceUrl);
  await researchDb.$transaction(async (tx) => {
    const changed = await tx.sprintTask.updateMany({
      where: { id, status: task.status },
      data: {
        status: status as SprintTaskStatus,
        evidenceUrl: evidenceUrl || task.evidenceUrl,
        ...(urlChanged ? { evidenceApprovedAt: null, evidenceApprovedById: null } : {}),
        completedAt: status === 'Completed' ? new Date() : null,
      },
    });
    if (changed.count !== 1) throw new Error('SPRINT_TASK_STATE_CONFLICT');
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'sprint.task.updated',
        entityType: 'SprintTask',
        entityId: id,
        metadata: { from: task.status, to: status, evidenceChanged: urlChanged },
      },
    });
  });
  revalidatePath('/sprint-board');
  return { ok: true as const };
}

export async function approveSprintTaskEvidence(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'finding.review'))
    return { ok: false as const, error: 'Solo un revisor autorizado puede aprobar evidencia.' };
  const id = text(formData, 'taskId', 64);
  const task = await researchDb.sprintTask.findUnique({ where: { id } });
  if (
    !task ||
    task.createdById === member.id ||
    !task.evidenceUrl ||
    !(task.evidenceUrl.startsWith('https://') || /^docs\/[A-Za-z0-9_./-]+$/.test(task.evidenceUrl))
  )
    return {
      ok: false as const,
      error: 'No hay evidencia revisable o el autor no puede aprobar su propia actividad.',
    };
  const result = await researchDb.sprintTask.updateMany({
    where: { id, evidenceUrl: task.evidenceUrl, evidenceApprovedAt: null },
    data: { evidenceApprovedAt: new Date(), evidenceApprovedById: member.id },
  });
  if (result.count !== 1)
    return { ok: false as const, error: 'La evidencia fue cambiada o ya se aprobó.' };
  await audit(member.id, 'sprint.evidence.approved', 'SprintTask', id, { track: task.track });
  revalidatePath('/sprint-board');
  return { ok: true as const };
}

export async function registerPublication(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'publication.create'))
    return { ok: false as const, error: 'No autorizado.' };
  const url = text(formData, 'url', 1000);
  const platform = text(formData, 'platform', 60);
  const title = text(formData, 'title', 160);
  const week = text(formData, 'week', 20);
  const publishedAt = new Date(text(formData, 'publishedAt', 40));
  if (
    !/^https:\/\//.test(url) ||
    !title ||
    !platform ||
    !/^Week \d{2}$/.test(week) ||
    Number.isNaN(publishedAt.getTime()) ||
    publishedAt > new Date()
  )
    return {
      ok: false as const,
      error: 'Registra un enlace HTTPS y fecha de publicación válidos.',
    };
  try {
    const record = await researchDb.publicationRecord.create({
      data: { url, week, platform, title, publishedAt, registeredById: member.id },
    });
    await audit(member.id, 'publication.registered', 'PublicationRecord', record.id, {
      platform,
      publishedAt: publishedAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      return { ok: false as const, error: 'Esta URL ya está registrada.' };
    return { ok: false as const, error: 'No se pudo guardar la publicación.' };
  }
  revalidatePath('/sprint-board');
  return { ok: true as const };
}

export async function createTeamRisk(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'risk.manage'))
    return { ok: false as const, error: 'No autorizado.' };
  const track = text(formData, 'track', 20);
  const title = text(formData, 'title', 150);
  const description = text(formData, 'description', 800);
  const severity = text(formData, 'severity', 20);
  const nextAction = text(formData, 'nextAction', 300);
  const ownerId = text(formData, 'ownerId', 64) || null;
  if (
    !validEnum(SPRINT_TRACKS, track) ||
    !validEnum(RISK_SEVERITIES, severity) ||
    !title ||
    !description ||
    !nextAction
  )
    return { ok: false as const, error: 'Completa título, descripción y siguiente acción.' };
  if (`${title} ${description} ${nextAction}`.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b\d{11}\b/))
    return { ok: false as const, error: 'Quita datos personales o identificadores del riesgo.' };
  if (
    ownerId &&
    !(await researchDb.teamMember.findFirst({
      where: { id: ownerId, status: 'Active' },
      select: { id: true },
    }))
  )
    return { ok: false as const, error: 'Owner de riesgo no válido.' };
  const risk = await researchDb.teamRisk.create({
    data: { track, title, description, severity, nextAction, ownerId, createdById: member.id },
  });
  await audit(member.id, 'risk.created', 'TeamRisk', risk.id, { track, severity });
  revalidatePath('/sprint-board');
  return { ok: true as const };
}

export async function updateTeamRisk(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'risk.manage'))
    return { ok: false as const, error: 'No autorizado.' };
  const id = text(formData, 'riskId', 64);
  const status = text(formData, 'status', 20);
  if (!validEnum(RISK_STATUSES, status)) return { ok: false as const, error: 'Estado no válido.' };
  const risk = await researchDb.teamRisk.findUnique({ where: { id } });
  if (!risk) return { ok: false as const, error: 'Riesgo no encontrado.' };
  const changed = await researchDb.teamRisk.updateMany({
    where: { id, status: risk.status },
    data: { status },
  });
  if (changed.count !== 1) return { ok: false as const, error: 'El riesgo cambió en otra sesión.' };
  await audit(member.id, 'risk.status.changed', 'TeamRisk', id, { from: risk.status, to: status });
  revalidatePath('/sprint-board');
  return { ok: true as const };
}
