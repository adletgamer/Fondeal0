'use client';

import { useState } from 'react';
import { createSprintTask } from '@/lib/research/actions';

export function SprintTaskForm({ members }: { members: { id: string; name: string }[] }) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await createSprintTask(data);
    setMessage(result.ok ? 'Actividad registrada.' : result.error);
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
        Semana
        <input
          required
          name="week"
          defaultValue="Week 01"
          pattern="Week [0-9]{2}"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-3"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Actividad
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
          maxLength={600}
          className="mt-1 min-h-16 w-full rounded-lg border border-line bg-surface-100 p-2"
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
      <label className="text-sm">
        Evidencia requerida
        <input
          required
          name="requiredEvidence"
          maxLength={300}
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-100 px-3"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Criterio de completado
        <textarea
          required
          name="completionCriterion"
          maxLength={300}
          className="mt-1 min-h-16 w-full rounded-lg border border-line bg-surface-100 p-2"
        />
      </label>
      <button
        className="min-h-10 rounded-lg bg-brand-fill px-3 text-sm font-semibold text-on-brand"
        type="submit"
      >
        Agregar actividad
      </button>
      {message ? (
        <p aria-live="polite" className="self-center text-xs text-ink-muted">
          {message}
        </p>
      ) : null}
    </form>
  );
}
