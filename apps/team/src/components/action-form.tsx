'use client';

import { useState, type ReactNode } from 'react';

type ActionResult = { ok: boolean; error?: string };
type Action = (formData: FormData) => Promise<ActionResult>;

export function ActionForm({
  action,
  className,
  children,
}: {
  action: Action;
  className?: string;
  children: ReactNode;
}) {
  const [message, setMessage] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setMessage(null);
    try {
      const result = await action(formData);
      setMessage(
        result.ok ? 'Cambios guardados.' : (result.error ?? 'No se pudo completar la acción.'),
      );
    } catch {
      setMessage('No se pudo completar la acción. Revisa el estado antes de intentarlo otra vez.');
    }
  }

  return (
    <form action={submit} className={className}>
      {children}
      {message ? (
        <p role="status" aria-live="polite" className="mt-2 text-xs text-ink-muted">
          {message}
        </p>
      ) : null}
    </form>
  );
}
