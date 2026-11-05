import type { ParticipantStatus } from '@fondealo/research-db';
import type { CrmLeadStage } from '@fondealo/research-db';

export const CRM_LEAD_STAGES: readonly CrmLeadStage[] = [
  'Identified',
  'Contacted',
  'Discovery',
  'Qualified',
  'Onboarding',
  'Registered',
  'KybInProgress',
  'Active',
  'ClosedLost',
  'Disqualified',
];

export const CRM_LEAD_SEGMENTS = ['Business', 'Investor', 'Partner', 'Community'] as const;

export const CRM_STAGE_LABELS: Record<CrmLeadStage, string> = {
  Identified: 'Identificado',
  Contacted: 'Contactado',
  Discovery: 'Discovery',
  Qualified: 'Calificado',
  Onboarding: 'Onboarding',
  Registered: 'Registrado',
  KybInProgress: 'KYB en curso · seguimiento CRM',
  Active: 'Activo · seguimiento CRM',
  ClosedLost: 'Cerrado',
  Disqualified: 'No calificado',
};

export const CRM_PIPELINE_STAGES: readonly CrmLeadStage[] = [
  'Identified',
  'Contacted',
  'Discovery',
  'Qualified',
  'Onboarding',
  'Registered',
  'KybInProgress',
  'Active',
];

const CRM_TRANSITIONS: Record<CrmLeadStage, readonly CrmLeadStage[]> = {
  Identified: ['Contacted', 'Disqualified', 'ClosedLost'],
  Contacted: ['Discovery', 'Disqualified', 'ClosedLost'],
  Discovery: ['Qualified', 'Disqualified', 'ClosedLost'],
  Qualified: ['Onboarding', 'Disqualified', 'ClosedLost'],
  Onboarding: ['Registered', 'Disqualified', 'ClosedLost'],
  Registered: ['KybInProgress', 'Active', 'ClosedLost'],
  KybInProgress: ['Active', 'ClosedLost'],
  Active: ['ClosedLost'],
  ClosedLost: ['Identified'],
  Disqualified: [],
};

export function canTransitionCrmLead(from: CrmLeadStage, to: CrmLeadStage): boolean {
  return CRM_TRANSITIONS[from]?.includes(to) ?? false;
}

export function crmLeadReachedStage(
  stages: readonly CrmLeadStage[],
  target: CrmLeadStage,
): boolean {
  return stages.includes(target);
}

export function containsCrmSensitiveText(value: string): boolean {
  return /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?\d[\d\s().-]{8,}\d)|\b\d{8,12}\b/.test(value);
}

export function canRecordExternalCrmActivity(type: string, doNotContact: boolean): boolean {
  return !(doNotContact && ['Call', 'Email', 'Meeting'].includes(type));
}

const PARTICIPANT_TRANSITIONS: Record<ParticipantStatus, readonly ParticipantStatus[]> = {
  Identified: ['Qualified', 'Declined', 'Ineligible'],
  Qualified: ['Contacted', 'Declined', 'Ineligible'],
  Contacted: ['Responded', 'NoResponse', 'Declined'],
  Responded: ['Qualified', 'Scheduled', 'Declined'],
  Scheduled: ['Completed', 'Cancelled'],
  Completed: [],
  Declined: [],
  Ineligible: [],
  NoResponse: ['Contacted', 'Declined'],
  Cancelled: ['Scheduled'],
};

export function canTransitionParticipant(
  from: ParticipantStatus,
  to: ParticipantStatus,
  viaCompletedInterview = false,
): boolean {
  if (from === 'Scheduled' && to === 'Completed' && !viaCompletedInterview) return false;
  return PARTICIPANT_TRANSITIONS[from]?.includes(to) ?? false;
}

export type ConsentSnapshot = {
  status: string;
  notesConsent: boolean;
  recordingConsent: boolean;
  withdrawnAt: Date | null;
};

export function hasUsableConsent(
  consent: ConsentSnapshot | null | undefined,
  recordingUsed = false,
): boolean {
  return Boolean(
    consent &&
    consent.status === 'Granted' &&
    consent.notesConsent &&
    !consent.withdrawnAt &&
    (!recordingUsed || consent.recordingConsent),
  );
}

export function canUseInterviewSession(status: string | null | undefined): boolean {
  return status === 'Completed';
}

export function isSprintTaskComplete(task: {
  status: string;
  completedAt: Date | null;
  completionCriterion: string;
  evidenceApprovedAt: Date | null;
  evidenceUrl: string | null;
}): boolean {
  return (
    task.status === 'Completed' &&
    Boolean(
      task.completedAt &&
      task.completionCriterion.trim() &&
      task.evidenceApprovedAt &&
      task.evidenceUrl,
    )
  );
}

export function csvCell(value: string | number | null | undefined): string {
  let safe = String(value ?? '');
  if (/^[\s]*[=+@\-\t\r]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replaceAll('"', '""')}"`;
}
