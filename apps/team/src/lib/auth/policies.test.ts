import { describe, expect, it } from 'vitest';
import { canAccessCrmLead, canAccessParticipant, canPerform } from './permissions';
import { isActiveTeamMember, isInvitationUsable } from './policies';

describe('team workspace authorization', () => {
  it('denies anonymous roles and keeps Viewer read-only', () => {
    expect(canPerform([], 'participant.read')).toBe(false);
    expect(canPerform(['Viewer'], 'study.read')).toBe(true);
    expect(canPerform(['Viewer'], 'participant.create')).toBe(false);
    expect(canPerform(['Viewer'], 'contact.read')).toBe(false);
    expect(canPerform(['Researcher'], 'export.create')).toBe(false);
    expect(canPerform(['ResearchLead'], 'export.create')).toBe(true);
  });

  it('restricts Researchers to their assignments', () => {
    expect(canAccessParticipant(['Researcher'], 'member-a', 'member-a')).toBe(true);
    expect(canAccessParticipant(['Researcher'], 'member-b', 'member-a')).toBe(false);
    expect(canAccessParticipant(['ResearchLead'], 'member-b', 'member-a')).toBe(true);
  });

  it('scopes CRM records and contact access by role', () => {
    expect(canPerform([], 'crm.read')).toBe(false);
    expect(canPerform(['Viewer'], 'crm.read')).toBe(true);
    expect(canPerform(['Viewer'], 'crm.contact.read')).toBe(false);
    expect(canPerform(['Researcher'], 'crm.create')).toBe(true);
    expect(canPerform(['Researcher'], 'crm.assign')).toBe(false);
    expect(canPerform(['Viewer'], 'crm.update')).toBe(false);
    expect(canPerform(['Viewer'], 'crm.archive')).toBe(false);
    expect(canPerform(['ResearchLead'], 'crm.archive')).toBe(true);
    expect(canPerform(['Owner'], 'crm.restore')).toBe(true);
    expect(canPerform(['ResearchLead'], 'crm.assign')).toBe(true);
    expect(canAccessCrmLead(['Researcher'], 'member-a', 'member-a')).toBe(true);
    expect(canAccessCrmLead(['Researcher'], 'member-b', 'member-a')).toBe(false);
    expect(canAccessCrmLead(['ResearchLead'], 'member-b', 'member-a')).toBe(true);
    expect(canAccessCrmLead(['Viewer'], 'member-b', 'member-a')).toBe(true);
  });

  it('rejects suspended and revoked members', () => {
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
