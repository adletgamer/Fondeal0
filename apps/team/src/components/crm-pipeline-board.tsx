'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CrmLeadStage } from '@fondealo/research-db';
import { moveCrmLead } from '@/lib/crm/actions';
import { CRM_PIPELINE_STAGES, CRM_STAGE_LABELS } from '@/lib/research/workflow';

type PipelineLead = {
  id: string;
  displayName: string;
  segment: string;
  countryCode: string;
  stage: CrmLeadStage;
  businessStage: string | null;
  nextActionAt: Date | null;
  assignedTo: { displayName: string } | null;
};

const TERMINAL_STAGES: readonly CrmLeadStage[] = ['ClosedLost', 'Disqualified'];
const ALL_STAGES = [...CRM_PIPELINE_STAGES, ...TERMINAL_STAGES];

export function CrmPipelineBoard({ leads }: { leads: PipelineLead[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  async function move(leadId: string, stage: CrmLeadStage) {
    const formData = new FormData();
    formData.set('leadId', leadId);
    formData.set('stage', stage);
    setMovingId(leadId);
    setError(null);
    const result = await moveCrmLead(formData);
    setMovingId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <p className="mb-3 text-xs text-ink-muted">
        Arrastra tarjetas entre etapas o usa el selector de cada tarjeta. Los movimientos siguen la
        secuencia permitida y quedan auditados.
      </p>
      {error ? (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger-text/30 p-3 text-sm text-danger-text"
        >
          {error}
        </p>
      ) : null}
      <div className="team-scrollbar flex gap-3 overflow-x-auto pb-4">
        {ALL_STAGES.map((stage) => {
          const stageLeads = leads.filter((lead) => lead.stage === stage);
          return (
            <section
              key={stage}
              data-stage={stage}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const leadId = event.dataTransfer.getData('text/plain');
                if (leadId) void move(leadId, stage);
              }}
              className="min-h-64 w-[270px] shrink-0 rounded-xl border border-line bg-surface-100 p-3 sm:w-[300px]"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{CRM_STAGE_LABELS[stage]}</h2>
                <span className="rounded-full bg-surface-200 px-2 py-0.5 text-xs tabular-nums">
                  {stageLeads.length}
                </span>
              </div>
              <div className="space-y-2">
                {stageLeads.map((lead) => (
                  <article
                    key={lead.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', lead.id);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    className="rounded-lg border border-line bg-surface-0 p-3 shadow-sm"
                  >
                    <Link
                      href={`/crm/leads/${lead.id}`}
                      className="font-medium text-brand-text underline-offset-4 hover:underline"
                    >
                      {lead.displayName}
                    </Link>
                    <p className="mt-1 text-xs text-ink-muted">
                      {lead.segment} · {lead.countryCode}
                      {lead.businessStage ? ` · ${lead.businessStage}` : ''}
                    </p>
                    <p className="mt-2 text-xs text-ink-faint">
                      {lead.assignedTo?.displayName ?? 'Sin responsable'}
                    </p>
                    <label className="mt-3 block text-xs text-ink-muted">
                      Mover etapa
                      <select
                        disabled={movingId === lead.id}
                        value={stage}
                        onChange={(event) => void move(lead.id, event.target.value as CrmLeadStage)}
                        className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface-0 px-2"
                      >
                        {ALL_STAGES.map((option) => (
                          <option key={option} value={option}>
                            {CRM_STAGE_LABELS[option]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                ))}
                {stageLeads.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-ink-faint">
                    Sin prospectos
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-ink-faint">
        Los estados Registered, KYB en curso y Active son notas de seguimiento CRM; no representan
        por sí mismos el estado autoritativo del producto ni una aprobación de KYB.
      </p>
    </>
  );
}
