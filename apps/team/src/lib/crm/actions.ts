'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { researchContactDb, researchDb } from '@fondealo/research-db';
import type { CrmActivityType, CrmLeadSegment, CrmLeadStage } from '@fondealo/research-db';
import { assertSameOrigin } from '@/lib/auth/csrf';
import { getTeamSession } from '@/lib/auth/session';
import { canAccessCrmLead, canPerform } from '@/lib/auth/permissions';
import { allowTeamAction } from '@/lib/auth/rate-limit';
import {
  CRM_LEAD_SEGMENTS,
  CRM_LEAD_STAGES,
  canRecordExternalCrmActivity,
  canTransitionCrmLead,
  containsCrmSensitiveText,
} from '@/lib/research/workflow';

const ACTIVITY_TYPES: readonly CrmActivityType[] = ['Call', 'Email', 'Meeting', 'Note', 'FollowUp'];
const CONTACT_CHANNELS = ['Email', 'Phone', 'WhatsApp', 'LinkedIn'] as const;
const validEnum = <T extends string>(list: readonly T[], value: string): value is T =>
  list.includes(value as T);

function text(formData: FormData, key: string, max = 1000): string {
  return String(formData.get(key) ?? '')
    .trim()
    .slice(0, max);
}

function safeText(value: string, max: number, optional = false): string | null {
  const result = value.trim().slice(0, max);
  if (!result && optional) return null;
  if (!result || containsCrmSensitiveText(result)) return null;
  return result;
}

async function accessibleLead(id: string) {
  const member = await getTeamSession();
  if (!member || member.status !== 'Active') return null;
  const lead = await researchDb.crmLead.findUnique({ where: { id } });
  if (
    !lead ||
    lead.archivedAt ||
    !canPerform(member.roles, 'crm.read') ||
    !canAccessCrmLead(member.roles, lead.assignedToMemberId, member.id)
  )
    return null;
  return { member, lead };
}

function revalidateCrm(id?: string) {
  revalidatePath('/crm');
  revalidatePath('/crm/leads');
  revalidatePath('/crm/pipeline');
  revalidatePath('/crm/follow-ups');
  if (id) revalidatePath(`/crm/leads/${id}`);
}

export async function createCrmLead(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'crm.create'))
    return { ok: false as const, error: 'No tienes permiso para crear prospectos.' };
  if (!(await allowTeamAction(member.id, 'crm.create', 40)))
    return { ok: false as const, error: 'Límite temporal de registros alcanzado.' };

  const displayName = safeText(text(formData, 'displayName', 120), 120);
  const segment = text(formData, 'segment', 30);
  const countryCode = text(formData, 'countryCode', 2).toUpperCase();
  const businessStage = safeText(text(formData, 'businessStage', 100), 100, true);
  const source = safeText(text(formData, 'source', 150), 150, true);
  const website = text(formData, 'website', 300);
  const notes = safeText(text(formData, 'notes', 1200), 1200, true);
  const assignedToMemberId = text(formData, 'assignedToMemberId', 64) || member.id;
  const contactName = text(formData, 'contactName', 120);
  const contactRoleTitle = text(formData, 'contactRoleTitle', 120);
  const contactEmail = text(formData, 'contactEmail', 254).toLowerCase();
  const contactPhone = text(formData, 'contactPhone', 60);

  if (
    !displayName ||
    !validEnum(CRM_LEAD_SEGMENTS, segment) ||
    !/^[A-Z]{2}$/.test(countryCode) ||
    (website && !/^https:\/\//i.test(website)) ||
    (text(formData, 'businessStage', 100) && !businessStage) ||
    (text(formData, 'source', 150) && !source) ||
    (text(formData, 'notes', 1200) && !notes) ||
    (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail))
  )
    return {
      ok: false as const,
      error: 'Revisa nombre, segmento, país, URL y notas; no incluyas datos personales en notas.',
    };

  if (assignedToMemberId !== member.id && !canPerform(member.roles, 'crm.assign'))
    return { ok: false as const, error: 'No tienes permiso para asignar el prospecto.' };
  if (
    !(await researchDb.teamMember.findFirst({
      where: {
        id: assignedToMemberId,
        status: 'Active',
        roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] },
      },
      select: { id: true },
    }))
  )
    return { ok: false as const, error: 'Responsable no válido.' };

  const hasContact = Boolean(contactName || contactEmail || contactPhone);
  const contactRef = hasContact ? randomUUID() : null;
  const id = randomUUID();
  try {
    await researchDb.$transaction(async (tx) => {
      await tx.crmLead.create({
        data: {
          id,
          displayName,
          segment: segment as CrmLeadSegment,
          countryCode,
          businessStage,
          source,
          website: website || null,
          notes,
          contactRef,
          assignedToMemberId,
          createdByMemberId: member.id,
        },
      });
      await tx.crmLeadActivity.create({
        data: {
          leadId: id,
          actorMemberId: member.id,
          type: 'StageChanged',
          summary: 'Prospecto creado.',
          toStage: 'Identified',
        },
      });
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'crm.lead.created',
          entityType: 'CrmLead',
          entityId: id,
          metadata: { segment, countryCode, hasContact },
        },
      });
    });
  } catch {
    return { ok: false as const, error: 'No se pudo guardar el prospecto.' };
  }

  let warning: string | undefined;
  if (contactRef) {
    try {
      await researchContactDb.crmLeadContact.create({
        data: {
          contactRef,
          fullName: contactName || null,
          roleTitle: contactRoleTitle || null,
          email: contactEmail || null,
          phone: contactPhone || null,
        },
      });
    } catch {
      warning =
        'El prospecto se guardó; el contacto privado no pudo guardarse y requiere reintento.';
    }
  }
  revalidateCrm(id);
  return { ok: true as const, leadId: id, warning };
}

export async function updateCrmLead(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'leadId', 64);
  const access = await accessibleLead(id);
  if (!access || !canPerform(access.member.roles, 'crm.update'))
    return { ok: false as const, error: 'No autorizado para editar este prospecto.' };
  const { member, lead } = access;
  const displayName = safeText(text(formData, 'displayName', 120), 120);
  const segment = text(formData, 'segment', 30);
  const countryCode = text(formData, 'countryCode', 2).toUpperCase();
  const businessStage = safeText(text(formData, 'businessStage', 100), 100, true);
  const source = safeText(text(formData, 'source', 150), 150, true);
  const website = text(formData, 'website', 300);
  const notes = safeText(text(formData, 'notes', 1200), 1200, true);
  const assignedToMemberId =
    text(formData, 'assignedToMemberId', 64) || lead.assignedToMemberId || member.id;
  if (
    !displayName ||
    !validEnum(CRM_LEAD_SEGMENTS, segment) ||
    !/^[A-Z]{2}$/.test(countryCode) ||
    (website && !/^https:\/\//i.test(website)) ||
    (text(formData, 'businessStage', 100) && !businessStage) ||
    (text(formData, 'source', 150) && !source) ||
    (text(formData, 'notes', 1200) && !notes)
  )
    return {
      ok: false as const,
      error: 'Revisa los campos; no incluyas datos personales en notas.',
    };
  if (assignedToMemberId !== lead.assignedToMemberId && !canPerform(member.roles, 'crm.assign'))
    return { ok: false as const, error: 'No tienes permiso para reasignar este prospecto.' };
  if (
    !(await researchDb.teamMember.findFirst({
      where: {
        id: assignedToMemberId,
        status: 'Active',
        roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] },
      },
      select: { id: true },
    }))
  )
    return { ok: false as const, error: 'Responsable no válido.' };
  try {
    await researchDb.$transaction(async (tx) => {
      const changed = await tx.crmLead.updateMany({
        where: {
          id,
          updatedAt: lead.updatedAt,
          archivedAt: null,
          ...(member.roles.includes('Researcher') &&
          !member.roles.includes('Owner') &&
          !member.roles.includes('ResearchLead')
            ? { assignedToMemberId: member.id }
            : {}),
        },
        data: {
          displayName,
          segment: segment as CrmLeadSegment,
          countryCode,
          businessStage,
          source,
          website: website || null,
          notes,
          assignedToMemberId,
        },
      });
      if (changed.count !== 1) throw new Error('CRM_LEAD_ACCESS_CHANGED');
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'crm.lead.updated',
          entityType: 'CrmLead',
          entityId: id,
          metadata: {
            changedFields: [
              ...(lead.displayName !== displayName ? ['displayName'] : []),
              ...(lead.segment !== segment ? ['segment'] : []),
              ...(lead.countryCode !== countryCode ? ['countryCode'] : []),
              ...(lead.businessStage !== businessStage ? ['businessStage'] : []),
              ...(lead.source !== source ? ['source'] : []),
              ...(lead.website !== (website || null) ? ['website'] : []),
              ...(lead.notes !== notes ? ['notes'] : []),
              ...(lead.assignedToMemberId !== assignedToMemberId ? ['assignedToMemberId'] : []),
            ],
          },
        },
      });
    });
  } catch {
    return { ok: false as const, error: 'El prospecto cambió o ya no tienes acceso.' };
  }
  revalidateCrm(id);
  return { ok: true as const };
}

export async function moveCrmLead(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'leadId', 64);
  const access = await accessibleLead(id);
  if (!access || !canPerform(access.member.roles, 'crm.update'))
    return { ok: false as const, error: 'No autorizado para mover este prospecto.' };
  const { member, lead } = access;
  const toStageValue = text(formData, 'stage', 30);
  if (
    !validEnum(CRM_LEAD_STAGES, toStageValue) ||
    !canTransitionCrmLead(lead.stage, toStageValue as CrmLeadStage)
  )
    return { ok: false as const, error: 'Ese cambio de etapa no está permitido.' };
  const note = safeText(text(formData, 'summary', 300), 300, true);
  if (text(formData, 'summary', 300) && !note)
    return { ok: false as const, error: 'La nota no debe contener datos personales.' };
  try {
    await researchDb.$transaction(async (tx) => {
      const changed = await tx.crmLead.updateMany({
        where: {
          id,
          updatedAt: lead.updatedAt,
          stage: lead.stage,
          archivedAt: null,
          ...(member.roles.includes('Researcher') &&
          !member.roles.includes('Owner') &&
          !member.roles.includes('ResearchLead')
            ? { assignedToMemberId: member.id }
            : {}),
        },
        data: { stage: toStageValue as CrmLeadStage },
      });
      if (changed.count !== 1) throw new Error('CRM_STAGE_CONFLICT');
      await tx.crmLeadActivity.create({
        data: {
          leadId: id,
          actorMemberId: member.id,
          type: 'StageChanged',
          summary: note ?? `Etapa actualizada a ${toStageValue}.`,
          fromStage: lead.stage,
          toStage: toStageValue as CrmLeadStage,
        },
      });
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'crm.lead.stage_changed',
          entityType: 'CrmLead',
          entityId: id,
          metadata: { from: lead.stage, to: toStageValue },
        },
      });
    });
  } catch {
    return {
      ok: false as const,
      error: 'La etapa cambió en otra sesión; actualiza e inténtalo de nuevo.',
    };
  }
  revalidateCrm(id);
  return { ok: true as const };
}

export async function createCrmActivity(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'leadId', 64);
  const access = await accessibleLead(id);
  if (!access || !canPerform(access.member.roles, 'crm.activity.create'))
    return { ok: false as const, error: 'No autorizado para registrar actividad.' };
  const { member, lead } = access;
  const type = text(formData, 'type', 30);
  const summary = safeText(text(formData, 'summary', 500), 500);
  const nextAction = safeText(text(formData, 'nextAction', 300), 300, true);
  const nextActionRaw = text(formData, 'nextAction', 300);
  const nextActionAtRaw = text(formData, 'nextActionAt', 40);
  const nextActionAt = nextActionAtRaw ? new Date(nextActionAtRaw) : null;
  const clearNextAction = formData.get('clearNextAction') === 'on';
  const scheduledForRaw = text(formData, 'scheduledFor', 40);
  const scheduledFor = scheduledForRaw ? new Date(scheduledForRaw) : null;
  if (
    !validEnum(ACTIVITY_TYPES, type) ||
    !summary ||
    (nextActionRaw && !nextAction) ||
    (nextActionAtRaw && (!nextActionAt || Number.isNaN(nextActionAt.getTime()))) ||
    Boolean(nextActionRaw) !== Boolean(nextActionAtRaw) ||
    (nextActionRaw && !nextAction) ||
    (type === 'Meeting' && (!scheduledFor || Number.isNaN(scheduledFor.getTime())))
  )
    return {
      ok: false as const,
      error: 'Completa la actividad; las reuniones requieren fecha y hora.',
    };
  if (['Call', 'Email', 'Meeting'].includes(type) && lead.contactRef) {
    const contact = await researchContactDb.crmLeadContact.findUnique({
      where: { contactRef: lead.contactRef },
      select: { doNotContact: true },
    });
    if (!canRecordExternalCrmActivity(type, contact?.doNotContact ?? false))
      return { ok: false as const, error: 'Este contacto pidió no recibir comunicaciones.' };
  }
  const result = await researchDb
    .$transaction(async (tx) => {
      const created = await tx.crmLeadActivity.create({
        data: {
          leadId: id,
          actorMemberId: member.id,
          type: type as CrmActivityType,
          summary,
          scheduledFor,
        },
      });
      const changed = await tx.crmLead.updateMany({
        where: {
          id,
          updatedAt: lead.updatedAt,
          archivedAt: null,
          ...(member.roles.includes('Researcher') &&
          !member.roles.includes('Owner') &&
          !member.roles.includes('ResearchLead')
            ? { assignedToMemberId: member.id }
            : {}),
        },
        data: clearNextAction
          ? { nextAction: null, nextActionAt: null }
          : nextActionAtRaw
            ? { nextAction: nextAction || null, nextActionAt }
            : {},
      });
      if (changed.count !== 1) throw new Error('CRM_ACTIVITY_ACCESS_CHANGED');
      await tx.teamAuditEvent.create({
        data: {
          actorId: member.id,
          action: 'crm.activity.created',
          entityType: 'CrmLeadActivity',
          entityId: created.id,
          metadata: { leadId: id, type },
        },
      });
      return created;
    })
    .catch(() => null);
  if (!result) return { ok: false as const, error: 'No se pudo guardar la actividad.' };
  revalidateCrm(id);
  return { ok: true as const, activityId: result.id };
}

export async function saveCrmLeadContact(formData: FormData) {
  await assertSameOrigin();
  const id = text(formData, 'leadId', 64);
  const access = await accessibleLead(id);
  if (!access || !canPerform(access.member.roles, 'crm.contact.write'))
    return { ok: false as const, error: 'No autorizado para guardar contacto.' };
  const { member, lead } = access;
  if (!(await allowTeamAction(member.id, 'crm.contact.write', 40)))
    return { ok: false as const, error: 'Límite temporal de cambios de contacto alcanzado.' };
  const fullName = text(formData, 'fullName', 120);
  const email = text(formData, 'email', 254).toLowerCase();
  const phone = text(formData, 'phone', 60);
  const roleTitle = text(formData, 'roleTitle', 120);
  const preferredChannel = text(formData, 'preferredChannel', 30);
  const doNotContact = formData.get('doNotContact') === 'on';
  const retentionRaw = text(formData, 'retentionUntil', 40);
  const retentionUntil = retentionRaw ? new Date(retentionRaw) : null;
  if (
    (email && !/^\S+@\S+\.\S+$/.test(email)) ||
    (preferredChannel && !validEnum(CONTACT_CHANNELS, preferredChannel)) ||
    (retentionRaw && (!retentionUntil || Number.isNaN(retentionUntil.getTime())))
  )
    return { ok: false as const, error: 'Revisa el correo y la fecha de retención.' };
  if (doNotContact && !lead.contactRef)
    return {
      ok: false as const,
      error: 'Guarda primero el contacto para registrar la preferencia.',
    };
  let contactRef = lead.contactRef;
  if (!contactRef) {
    contactRef = randomUUID();
    const attached = await researchDb.crmLead.updateMany({
      where: {
        id,
        updatedAt: lead.updatedAt,
        contactRef: null,
        archivedAt: null,
        ...(member.roles.includes('Researcher') &&
        !member.roles.includes('Owner') &&
        !member.roles.includes('ResearchLead')
          ? { assignedToMemberId: member.id }
          : {}),
      },
      data: { contactRef },
    });
    if (attached.count !== 1) {
      const current = await researchDb.crmLead.findUnique({
        where: { id },
        select: { contactRef: true },
      });
      contactRef = current?.contactRef ?? null;
    }
  }
  if (!contactRef) return { ok: false as const, error: 'No se pudo vincular el contacto privado.' };
  try {
    await researchContactDb.crmLeadContact.upsert({
      where: { contactRef },
      create: {
        contactRef,
        fullName: fullName || null,
        email: email || null,
        phone: phone || null,
        roleTitle: roleTitle || null,
        preferredChannel: preferredChannel || null,
        doNotContact,
        retentionUntil,
      },
      update: {
        fullName: fullName || null,
        email: email || null,
        phone: phone || null,
        roleTitle: roleTitle || null,
        preferredChannel: preferredChannel || null,
        doNotContact,
        retentionUntil,
      },
    });
  } catch {
    return { ok: false as const, error: 'El contacto privado no pudo guardarse.' };
  }
  await researchDb.teamAuditEvent.create({
    data: {
      actorId: member.id,
      action: 'crm.contact.updated',
      entityType: 'CrmLead',
      entityId: id,
      metadata: {
        doNotContact,
        hasName: Boolean(fullName),
        hasEmail: Boolean(email),
        hasPhone: Boolean(phone),
      },
    },
  });
  revalidateCrm(id);
  return { ok: true as const };
}

export async function archiveCrmLead(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'crm.archive'))
    return { ok: false as const, error: 'Solo Owner o ResearchLead puede archivar prospectos.' };
  const id = text(formData, 'leadId', 64);
  const archived = await researchDb.$transaction(async (tx) => {
    const changed = await tx.crmLead.updateMany({
      where: { id, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (changed.count !== 1) return false;
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'crm.lead.archived',
        entityType: 'CrmLead',
        entityId: id,
        metadata: {},
      },
    });
    return true;
  });
  if (!archived) return { ok: false as const, error: 'Prospecto no encontrado o ya archivado.' };
  revalidateCrm(id);
  return { ok: true as const };
}

export async function restoreCrmLead(formData: FormData) {
  await assertSameOrigin();
  const member = await getTeamSession();
  if (!member || member.status !== 'Active' || !canPerform(member.roles, 'crm.restore'))
    return { ok: false as const, error: 'Solo Owner o ResearchLead puede restaurar prospectos.' };
  const id = text(formData, 'leadId', 64);
  const restored = await researchDb.$transaction(async (tx) => {
    const changed = await tx.crmLead.updateMany({
      where: { id, archivedAt: { not: null } },
      data: { archivedAt: null },
    });
    if (changed.count !== 1) return false;
    await tx.teamAuditEvent.create({
      data: {
        actorId: member.id,
        action: 'crm.lead.restored',
        entityType: 'CrmLead',
        entityId: id,
        metadata: {},
      },
    });
    return true;
  });
  if (!restored) return { ok: false as const, error: 'Prospecto no encontrado o ya restaurado.' };
  revalidateCrm(id);
  return { ok: true as const };
}

export async function readCrmContact(leadId: string) {
  const access = await accessibleLead(leadId);
  if (!access || !canPerform(access.member.roles, 'crm.contact.read') || !access.lead.contactRef)
    return null;
  if (!(await allowTeamAction(access.member.id, 'crm.contact.read', 120))) return null;
  const contact = await researchContactDb.crmLeadContact.findUnique({
    where: { contactRef: access.lead.contactRef },
  });
  await researchDb.teamAuditEvent.create({
    data: {
      actorId: access.member.id,
      action: 'crm.contact.read',
      entityType: 'CrmLead',
      entityId: leadId,
      metadata: { found: Boolean(contact) },
    },
  });
  return contact;
}
