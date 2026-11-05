'use client';

import { useState } from 'react';
import { cancelInterviewSession } from '@/lib/research/actions';

export function InterviewSessionControls({ sessionId }: { sessionId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await cancelInterviewSession(data);
    setMessage(result.ok ? 'Entrevista cancelada.' : result.error);
  }
  return (
    <form action={submit} className="mt-2">
      <input type="hidden" name="sessionId" value={sessionId} />
      <button className="min-h-8 rounded border border-line px-2 text-xs" type="submit">
        Cancelar sesión
      </button>
      {message ? (
        <span aria-live="polite" className="ml-2 text-xs text-ink-muted">
          {message}
        </span>
      ) : null}
    </form>
  );
}
