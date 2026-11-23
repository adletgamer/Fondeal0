'use client';

import { endTeamSession } from '@/lib/auth/actions';

export function SignOutButton() {
  return (
    <form action={endTeamSession}>
      <button
        className="min-h-10 rounded-lg px-3 text-sm text-ink-muted hover:bg-surface-200 hover:text-ink"
        type="submit"
      >
        Cerrar sesión
      </button>
    </form>
  );
}
