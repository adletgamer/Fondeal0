'use client';

import { useState } from 'react';
import { updateTeamRisk } from '@/lib/research/actions';

export function RiskStatusForm({ riskId, status }: { riskId: string; status: string }) {
  const [message, setMessage] = useState<string | null>(null);
  async function submit(data: FormData) {
    const result = await updateTeamRisk(data);
    setMessage(result.ok ? 'Estado actualizado.' : result.error);
  }
  return (
    <form action={submit} className="mt-3 flex gap-2">
      <input type="hidden" name="riskId" value={riskId} />
      <select
        name="status"
        defaultValue={status}
        aria-label="Estado del riesgo"
        className="min-h-8 rounded border border-line bg-surface-0 px-2 text-xs"
      >
        <option value="Open">Abierto</option>
        <option value="Mitigating">Mitigándose</option>
        <option value="Resolved">Resuelto</option>
      </select>
      <button className="min-h-8 rounded border border-line px-2 text-xs" type="submit">
        Guardar
      </button>
      {message ? (
        <span aria-live="polite" className="self-center text-xs text-ink-muted">
          {message}
        </span>
      ) : null}
    </form>
  );
}
