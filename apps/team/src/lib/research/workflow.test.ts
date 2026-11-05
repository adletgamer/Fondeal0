import { describe, expect, it } from 'vitest';
import { canAccessParticipant, canPerform } from '../auth/permissions';
import { isActiveTeamMember, isInvitationUsable } from '../auth/policies';
import {
  canTransitionParticipant,
  canTransitionCrmLead,
  canRecordExternalCrmActivity,
  containsCrmSensitiveText,
  crmLeadReachedStage,
  CRM_PIPELINE_STAGES,
  canUseInterviewSession,
  csvCell,
  hasUsableConsent,
  isSprintTaskComplete,
} from './workflow';

describe('team workspace access', () => {
  it('keeps Viewer read-only and Researcher assignments scoped', () => {
    expect(canPerform(['Viewer'], 'study.read')).toBe(true);
    expect(canPerform(['Viewer'], 'participant.create')).toBe(false);
    expect(canAccessParticipant(['Researcher'], 'member-a', 'member-a')).toBe(true);
    expect(canAccessParticipant(['Researcher'], 'member-b', 'member-a')).toBe(false);
    expect(canAccessParticipant(['ResearchLead'], 'member-b', 'member-a')).toBe(true);
  });

  it('restricts contact access and exports to authorized roles', () => {
    expect(canPerform(['Viewer'], 'contact.read')).toBe(false);
    expect(canPerform(['Researcher'], 'export.create')).toBe(false);
    expect(canPerform(['ResearchLead'], 'export.create')).toBe(true);
    expect(canPerform(['Owner'], 'export.create')).toBe(true);
    expect(canPerform([], 'participant.read')).toBe(false);
  });

  it('rejects suspended and revoked team members', () => {
    expect(isActiveTeamMember('Active')).toBe(true);
    expect(isActiveTeamMember('Suspended')).toBe(false);
    expect(isActiveTeamMember('Revoked')).toBe(false);
  });

  it('rejects expired, used, and revoked invitations', () => {
    const now = new Date('2026-11-05T12:00:00.000Z');
    const invitation = {
      usedAt: null,
      revokedAt: null,
      expiresAt: new Date('2026-11-06T12:00:00.000Z'),
    };
    expect(isInvitationUsable(invitation, now)).toBe(true);
    expect(isInvitationUsable({ ...invitation, expiresAt: now }, now)).toBe(false);
    expect(isInvitationUsable({ ...invitation, usedAt: now }, now)).toBe(false);
    expect(isInvitationUsable({ ...invitation, revokedAt: now }, now)).toBe(false);
  });
});

describe('participant and consent workflow', () => {
  it('rejects direct completion of a scheduled participant', () => {
    expect(canTransitionParticipant('Scheduled', 'Completed')).toBe(false);
    expect(canTransitionParticipant('Responded', 'Scheduled')).toBe(true);
    expect(canTransitionParticipant('Completed', 'Contacted')).toBe(false);
  });

  it('requires granted notes consent and audio consent when recording was used', () => {
    const granted = {
      status: 'Granted',
      notesConsent: true,
      recordingConsent: false,
      withdrawnAt: null,
    };
    expect(hasUsableConsent(granted)).toBe(true);
    expect(hasUsableConsent(granted, true)).toBe(false);
    expect(hasUsableConsent({ ...granted, status: 'Withdrawn' })).toBe(false);
    expect(hasUsableConsent({ ...granted, notesConsent: false })).toBe(false);
  });

  it('accepts evidence links only to a completed interview', () => {
    expect(canUseInterviewSession('Completed')).toBe(true);
    expect(canUseInterviewSession('Scheduled')).toBe(false);
    expect(canUseInterviewSession(null)).toBe(false);
  });
});

describe('relationship CRM workflow', () => {
  it('allows the intended acquisition path and blocks invalid stage skips', () => {
    expect(CRM_PIPELINE_STAGES).toEqual([
      'Identified',
      'Contacted',
      'Discovery',
      'Qualified',
      'Onboarding',
      'Registered',
      'KybInProgress',
      'Active',
    ]);
    expect(canTransitionCrmLead('Identified', 'Contacted')).toBe(true);
    expect(canTransitionCrmLead('Contacted', 'Qualified')).toBe(false);
    expect(canTransitionCrmLead('Registered', 'KybInProgress')).toBe(true);
    expect(canTransitionCrmLead('Active', 'ClosedLost')).toBe(true);
    expect(canTransitionCrmLead('Disqualified', 'Identified')).toBe(false);
  });

  it('tracks funnel reach from recorded stage history and screens sensitive notes', () => {
    expect(crmLeadReachedStage(['Identified', 'Contacted', 'Qualified'], 'Qualified')).toBe(true);
    expect(crmLeadReachedStage(['Identified', 'Contacted'], 'Qualified')).toBe(false);
    expect(containsCrmSensitiveText('contacto@empresa.pe')).toBe(true);
    expect(containsCrmSensitiveText('+51 999 123 456')).toBe(true);
    expect(containsCrmSensitiveText('Empresa en etapa pre-seed')).toBe(false);
    expect(canRecordExternalCrmActivity('Call', true)).toBe(false);
    expect(canRecordExternalCrmActivity('Email', true)).toBe(false);
    expect(canRecordExternalCrmActivity('Note', true)).toBe(true);
  });
});

describe('sprint and export integrity', () => {
  const task = {
    status: 'Completed',
    completedAt: new Date(),
    completionCriterion: 'Evidence reviewed',
    evidenceApprovedAt: new Date(),
    evidenceUrl: 'https://example.test/evidence',
  };

  it('counts a completed sprint item only when criterion and approved evidence exist', () => {
    expect(isSprintTaskComplete(task)).toBe(true);
    expect(isSprintTaskComplete({ ...task, evidenceApprovedAt: null })).toBe(false);
    expect(isSprintTaskComplete({ ...task, completedAt: null })).toBe(false);
    expect(isSprintTaskComplete({ ...task, completionCriterion: '  ' })).toBe(false);
  });

  it('neutralizes spreadsheet formulas and quotes CSV cells', () => {
    expect(csvCell('=HYPERLINK("https://example.test")')).toBe(
      '"\'=HYPERLINK(""https://example.test"")"',
    );
    expect(csvCell('safe, text')).toBe('"safe, text"');
  });
});
