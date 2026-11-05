'use client';

import { useState } from 'react';
import { createTeamRisk } from '@/lib/research/actions';

export function RiskForm({ members }: { members: { id: string; name: string }[] }) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await createTeamRisk(data);
    setMessage(result.ok ? 'Riesgo registrado.' : result.error);
  }
  return (
    <form
      action={submit}
      className="grid gap-3 rounded-xl border border-line bg-surface-0 p-4 sm:grid-cols-2"
    >
      <label className="text-sm">
        Track
        <select
          name="track"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-2"
        >
          <option value="Instaward">Instaward</option>
          <option value="Engineering">Engineering</option>
        </select>
      </label>
      <label className="text-sm">
        Severidad
        <select
          name="severity"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-2"
        >
          <option>Low</option>
          <option>Medium</option>
          <option>High</option>
          <option>Critical</option>
        </select>
      </label>
      <label className="text-sm sm:col-span-2">
        Riesgo
        <input
          required
          name="title"
          maxLength={150}
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-3"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Descripción
        <textarea
          required
          name="description"
          maxLength={800}
          className="mt-1 min-h-16 w-full rounded-lg border border-line bg-surface-100 p-2"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Siguiente acción
        <textarea
          required
          name="nextAction"
          maxLength={300}
          className="mt-1 min-h-14 w-full rounded-lg border border-line bg-surface-100 p-2"
        />
      </label>
      <label className="text-sm">
        Owner
        <select
          name="ownerId"
          defaultValue=""
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-2"
        >
          <option value="">Sin asignar</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="mt-5 min-h-10 rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
        type="submit"
      >
        Registrar riesgo
      </button>
      {message ? (
        <p aria-live="polite" className="text-xs text-ink-muted sm:col-span-2">
          {message}
        </p>
      ) : null}
    </form>
  );
}
