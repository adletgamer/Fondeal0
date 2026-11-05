export function isActiveTeamMember(status: string | null | undefined): boolean {
  return status === 'Active';
}

export function isInvitationUsable(
  invitation: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date } | null | undefined,
  now = new Date(),
): boolean {
  return Boolean(
    invitation && !invitation.usedAt && !invitation.revokedAt && invitation.expiresAt > now,
  );
}
