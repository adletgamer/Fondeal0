'use client';

import { useState } from 'react';
import { approveSprintTaskEvidence, updateSprintTask } from '@/lib/research/actions';

export function SprintTaskControls({
  taskId,
  status,
  evidenceUrl,
  evidenceApproved,
  canReview,
  canManage,
}: {
  taskId: string;
  status: string;
  evidenceUrl: string | null;
  evidenceApproved: boolean;
  canReview: boolean;
  canManage: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  async function update(data: FormData) {
    const result = await updateSprintTask(data);
    setMessage(result.ok ? 'Estado actualizado.' : result.error);
  }
  async function approve(data: FormData) {
    const result = await approveSprintTaskEvidence(data);
    setMessage(result.ok ? 'Evidencia aprobada.' : result.error);
  }
  if (!canManage)
    return message ? (
      <p aria-live="polite" className="text-xs text-ink-muted">
        {message}
      </p>
    ) : null;
  return (
    <div className="mt-4 space-y-2">
      <form action={update} className="flex flex-wrap gap-2">
        <input type="hidden" name="taskId" value={taskId} />
        <select
          name="status"
          defaultValue={status}
          aria-label="Estado de actividad"
          className="min-h-9 rounded-lg border border-line bg-surface-0 px-2 text-xs"
        >
          <option value="Planned">Planificada</option>
          <option value="InProgress">En curso</option>
          <option value="Blocked">Bloqueada</option>
          <option value="Completed">Completada</option>
        </select>
        <input
          name="evidenceUrl"
          defaultValue={evidenceUrl ?? ''}
          placeholder="HTTPS / docs/ referencia de evidencia"
          className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-0 px-2 text-xs"
        />
        <button className="min-h-9 rounded-lg border border-line px-2 text-xs" type="submit">
          Guardar
        </button>
      </form>
      {canReview && evidenceUrl && !evidenceApproved ? (
        <form action={approve}>
          <input type="hidden" name="taskId" value={taskId} />
          <button
            className="min-h-9 rounded-lg border border-brand-line px-3 text-xs text-brand-text"
            type="submit"
          >
            Aprobar evidencia
          </button>
        </form>
      ) : null}
      {message ? (
        <p aria-live="polite" className="text-xs text-ink-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
