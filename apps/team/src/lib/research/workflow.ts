import type { ParticipantStatus } from '@fondealo/research-db';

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
