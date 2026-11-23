'use client';

import { useState } from 'react';
import { createTeamInvitation } from '@/lib/auth/actions';

export function InvitationForm() {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(data: FormData) {
    setBusy(true);
    setError(null);
    setUrl(null);
    const result = await createTeamInvitation(
      String(data.get('email') ?? ''),
      data.getAll('roles').map(String),
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setUrl(result.url);
  }
  return (
    <form action={submit} className="space-y-4 rounded-xl border border-line bg-surface-0 p-4">
      <label className="block text-sm font-medium">
        Correo del invitado
        <input
          required
          name="email"
          type="email"
          maxLength={254}
          className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-100 px-3"
        />
      </label>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-2 text-sm font-medium">Rol a asignar</legend>
        {['ResearchLead', 'Researcher', 'Viewer'].map((role) => (
          <label key={role} className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" name="roles" value={role} />
            {role === 'ResearchLead'
              ? 'Líder de investigación'
              : role === 'Researcher'
                ? 'Investigador/a'
                : 'Solo lectura'}
          </label>
        ))}
      </fieldset>
      <button
        disabled={busy}
        className="min-h-10 rounded-lg bg-brand-fill px-4 text-sm font-semibold text-on-brand disabled:opacity-60"
        type="submit"
      >
        {busy ? 'Creando…' : 'Crear invitación'}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      {url ? (
        <div role="status" className="rounded-lg border border-brand-line bg-brand-soft p-3">
          <p className="text-sm font-semibold text-brand-text">
            Invitación creada · vence en 48 horas
          </p>
          <p className="mt-1 break-all text-xs text-ink-muted">
            Cópiala y envíala por el canal aprobado. El enlace se muestra solo ahora.
          </p>
          <input
            aria-label="Enlace de invitación"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-2 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-2 text-xs"
          />
        </div>
      ) : null}
    </form>
  );
}
