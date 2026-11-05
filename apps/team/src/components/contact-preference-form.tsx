'use client';

import { useState } from 'react';
import { setDoNotContact } from '@/lib/research/actions';

export function ContactPreferenceForm({
  participantId,
  doNotContact,
}: {
  participantId: string;
  doNotContact: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await setDoNotContact(data);
    setMessage(result.ok ? 'Preferencia guardada.' : result.error);
  }
  return (
    <form action={submit} className="mt-4 border-t border-line pt-3">
      <input type="hidden" name="participantId" value={participantId} />
      <label className="flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" name="doNotContact" defaultChecked={doNotContact} />
        No contactar
      </label>
      <button className="mt-2 min-h-9 rounded-lg border border-line px-3 text-xs" type="submit">
        Guardar preferencia
      </button>
      {message ? (
        <p aria-live="polite" className="mt-1 text-xs text-ink-muted">
          {message}
        </p>
      ) : null}
    </form>
  );
}
