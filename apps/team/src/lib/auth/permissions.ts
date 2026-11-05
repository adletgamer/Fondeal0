import type { TeamRole } from '@fondealo/research-db';

export type TeamAction =
  | 'study.read'
  | 'participant.read'
  | 'participant.create'
  | 'participant.update'
  | 'participant.assign'
  | 'contact.read'
  | 'contact.write'
  | 'activity.create'
  | 'session.manage'
  | 'evidence.create'
  | 'finding.create'
  | 'finding.review'
  | 'member.invite'
  | 'member.manage'
  | 'export.create'
  | 'publication.create'
  | 'risk.manage';

const GRANTS: Record<TeamRole, readonly TeamAction[]> = {
  Owner: [
    'study.read',
    'participant.read',
    'participant.create',
    'participant.update',
    'participant.assign',
    'contact.read',
    'contact.write',
    'activity.create',
    'session.manage',
    'evidence.create',
    'finding.create',
    'finding.review',
    'member.invite',
    'member.manage',
    'export.create',
    'publication.create',
    'risk.manage',
  ],
  ResearchLead: [
    'study.read',
    'participant.read',
    'participant.create',
    'participant.update',
    'participant.assign',
    'contact.read',
    'contact.write',
    'activity.create',
    'session.manage',
    'evidence.create',
    'finding.create',
    'finding.review',
    'export.create',
    'publication.create',
    'risk.manage',
  ],
  Researcher: [
    'study.read',
    'participant.read',
    'participant.create',
    'participant.update',
    'contact.read',
    'contact.write',
    'activity.create',
    'session.manage',
    'evidence.create',
    'finding.create',
  ],
  Viewer: ['study.read', 'participant.read'],
};

export function canPerform(roles: readonly TeamRole[], action: TeamAction): boolean {
  return roles.some((role) => GRANTS[role]?.includes(action) ?? false);
}

export function canAccessParticipant(
  roles: readonly TeamRole[],
  assignedToMemberId: string | null,
  memberId: string,
): boolean {
  if (roles.includes('Owner') || roles.includes('ResearchLead')) return true;
  if (roles.includes('Researcher')) return assignedToMemberId === memberId;
  return roles.includes('Viewer');
}

export function isAllowedFindingTransition(from: string, to: string): boolean {
  const transitions: Record<string, readonly string[]> = {
    Draft: ['Submitted'],
    Submitted: ['InReview', 'NeedsMoreEvidence', 'Rejected'],
    InReview: ['Accepted', 'NeedsMoreEvidence', 'Rejected'],
    NeedsMoreEvidence: ['Submitted'],
    Accepted: [],
    Rejected: [],
  };
  return transitions[from]?.includes(to) ?? false;
}
