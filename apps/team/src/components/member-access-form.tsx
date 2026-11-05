'use client';

import { useState } from 'react';
import { manageTeamMember } from '@/lib/auth/actions';

export function MemberAccessForm({
  memberId,
  roles,
  status,
}: {
  memberId: string;
  roles: readonly string[];
  status: string;
}) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await manageTeamMember(data);
    setMessage(result.ok ? 'Acceso actualizado.' : result.error);
  }
  return (
    <form action={submit} className="flex min-w-56 flex-col gap-2">
      <input type="hidden" name="memberId" value={memberId} />
      <div className="flex flex-wrap gap-x-3">
        {['Owner', 'ResearchLead', 'Researcher', 'Viewer'].map((role) => (
          <label key={role} className="flex items-center gap-1 text-[11px]">
            <input type="checkbox" name="role" value={role} defaultChecked={roles.includes(role)} />
            {role}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <select
          name="status"
          defaultValue={status}
          aria-label="Estado del miembro"
          className="min-h-8 rounded border border-line bg-surface-0 px-2 text-xs"
        >
          <option value="Active">Activo</option>
          <option value="Suspended">Suspendido</option>
          <option value="Revoked">Revocado</option>
        </select>
        <button className="min-h-8 rounded border border-line px-2 text-xs" type="submit">
          Guardar
        </button>
      </div>
      {message ? (
        <p aria-live="polite" className="text-xs text-ink-muted">
          {message}
        </p>
      ) : null}
    </form>
  );
}
