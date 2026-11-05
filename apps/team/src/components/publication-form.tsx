'use client';

import { useState } from 'react';
import { registerPublication } from '@/lib/research/actions';

export function PublicationForm() {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await registerPublication(data);
    setMessage(result.ok ? 'Enlace registrado.' : result.error);
  }
  return (
    <form action={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">
        Título
        <input
          required
          name="title"
          maxLength={160}
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <label className="text-sm">
        Plataforma
        <input
          required
          name="platform"
          maxLength={60}
          placeholder="LinkedIn, X, blog…"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <label className="text-sm">
        Semana
        <input
          name="week"
          defaultValue="Week 01"
          pattern="Week [0-9]{2}"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Enlace público HTTPS
        <input
          required
          name="url"
          type="url"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <label className="text-sm">
        Fecha publicada
        <input
          required
          name="publishedAt"
          type="date"
          max={new Date().toISOString().slice(0, 10)}
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <button className="mt-5 min-h-10 rounded-lg border border-line px-3 text-sm" type="submit">
        Registrar publicación
      </button>
      {message ? (
        <p aria-live="polite" className="text-xs text-ink-muted sm:col-span-2">
          {message}
        </p>
      ) : null}
    </form>
  );
}
