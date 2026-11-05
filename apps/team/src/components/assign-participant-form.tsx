'use client';

import { ActionForm } from './action-form';
import { assignParticipant } from '@/lib/research/actions';

export function AssignParticipantForm({
  participantId,
  assigneeId,
  members,
}: {
  participantId: string;
  assigneeId: string | null;
  members: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={assignParticipant} className="mt-4 flex flex-wrap items-end gap-2">
      <input type="hidden" name="participantId" value={participantId} />
      <label className="min-w-56 flex-1 text-xs font-medium">
        Responsable
        <select
          name="assignedToMemberId"
          defaultValue={assigneeId ?? ''}
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3 text-sm"
        >
          <option value="">Sin asignar</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
            </option>
          ))}
        </select>
      </label>
      <button className="min-h-10 rounded-lg border border-line px-3 text-sm" type="submit">
        Asignar
      </button>
    </ActionForm>
  );
}
