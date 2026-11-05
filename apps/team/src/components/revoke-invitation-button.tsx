'use client';

import { ActionForm } from './action-form';
import { revokeTeamInvitation } from '@/lib/auth/actions';

export function RevokeInvitationButton({ id }: { id: string }) {
  return (
    <ActionForm action={revokeTeamInvitation} className="mt-2">
      <input type="hidden" name="invitationId" value={id} />
      <button className="min-h-8 rounded border border-line px-2 text-xs" type="submit">
        Revocar invitación
      </button>
    </ActionForm>
  );
}
